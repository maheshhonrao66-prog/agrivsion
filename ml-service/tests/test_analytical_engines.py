"""
AgriVision AI v3.0 — Comprehensive Analytical Engines Unit & Integration Tests
Validates all 7 analytical modules:
1. Crop Recommendation (Champion Calibrated Random Forest with OOD rejection)
2. STCR Fertilizer Advisor (Elemental Stoichiometry & Yield Plateau Safety)
3. Yield Prediction (Champion CatBoost with Conformal Heteroscedastic Intervals)
4. Harvest Prediction (Double-bounded GDD Phenology & Uncertainty Windows)
5. Disease Detection (PyTorch EfficientNet-B0 & Foliage Mask Gate)
6. Pest Detection (no trained model yet: must report MODEL_UNAVAILABLE, never invent detections)
7. Vegetation cover heuristic (Excess Green index; cannot identify weeds)
"""

import pytest
import os
import sys
import io
import datetime
import numpy as np
from PIL import Image

# Ensure ml-service root is on sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.services.crop_recommender import crop_recommender_service
from app.services.fertilizer_advisor import fertilizer_advisor_service
from app.services.yield_predictor import yield_predictor_service
from app.services.harvest_predictor import harvest_predictor_service
from app.services.disease_detector import disease_detector_service
from app.services.pest_detector import pest_detector_service
from app.services.weed_detector import weed_detector_service
from app.main import health_check

def test_health_reports_operational_status():
    health = health_check()
    assert health['status'] == 'healthy'
    assert health['service'] == 'AgriVision ML Service'
    assert 'models_status' in health

# --- Helpers for Vision Testing ---
def create_test_leaf_image(color=(34, 139, 34), size=(224, 224), with_lesion=True) -> bytes:
    """Generates an in-memory realistic test leaf image with green chlorophyll background and optional necrotic spot."""
    img = Image.new('RGB', size, color=color)
    pixels = np.array(img)
    # Add natural leaf texture noise
    noise = np.random.randint(-15, 15, pixels.shape)
    pixels = np.clip(pixels + noise, 0, 255).astype(np.uint8)
    
    if with_lesion:
        # Add brownish necrotic lesion
        cy, cx = size[1] // 2, size[0] // 2
        r = 30
        for y in range(cy - r, cy + r):
            for x in range(cx - r, cx + r):
                if (y - cy)**2 + (x - cx)**2 < r**2:
                    pixels[y, x] = [139, 69, 19] # Dark brown necrotic

    out_img = Image.fromarray(pixels)
    buf = io.BytesIO()
    out_img.save(buf, format='JPEG')
    return buf.getvalue()

def create_non_leaf_image(size=(224, 224)) -> bytes:
    """Generates a non-leaf gray/blue background to test OOD rejection."""
    img = Image.new('RGB', size, color=(128, 128, 160))
    buf = io.BytesIO()
    img.save(buf, format='JPEG')
    return buf.getvalue()

# --- Module 1: Crop Recommender Tests ---
class TestCropRecommender:
    def test_valid_crop_recommendation(self):
        res = crop_recommender_service.predict(
            nitrogen=85.0, phosphorus=45.0, potassium=40.0,
            temperature=24.0, humidity=82.0, ph=6.2, rainfall=220.0
        )
        assert res['status'] == 'ANALYSIS_COMPLETE'
        assert 'top_crop' in res
        assert res['topCropConfidence'] > 0.0
        assert len(res['recommendations']) >= 3
        top_crops = [r['crop'].lower() for r in res['recommendations'][:3]]
        assert any('rice' in c for c in top_crops) or any('jute' in c for c in top_crops)

    def test_ood_temperature_rejection(self):
        res = crop_recommender_service.predict(
            nitrogen=50.0, phosphorus=50.0, potassium=50.0,
            temperature=85.0, humidity=50.0, ph=6.5, rainfall=100.0
        )
        assert res['status'] == 'UNSUPPORTED_INPUT'
        assert 'outside plausible agricultural limits' in res['error']

    def test_ood_ph_rejection(self):
        res = crop_recommender_service.predict(
            nitrogen=50.0, phosphorus=50.0, potassium=50.0,
            temperature=25.0, humidity=50.0, ph=1.2, rainfall=100.0
        )
        assert res['status'] == 'UNSUPPORTED_INPUT'
        assert 'outside plausible agricultural limits' in res['error']

# --- Module 2: STCR Fertilizer Advisor Tests ---
class TestFertilizerAdvisor:
    def test_stcr_mass_balance_rice(self):
        res = fertilizer_advisor_service.advise(
            crop_name="rice",
            growth_stage="sowing",
            target_yield_q_per_acre=22.0,
            farm_area_acres=5.0,
            soil_n=220.0,
            soil_p=20.0,
            soil_k=200.0,
            soil_ph=6.5
        )
        assert res['status'] == 'ANALYSIS_COMPLETE'
        rec = res['fertilizer_recommendation']
        assert rec['urea_bags_50kg'] > 0
        assert rec['dap_bags_50kg'] > 0
        assert rec['mop_bags_50kg'] > 0
        stage = rec['stage_application']
        assert stage['current_dose_dap_kg'] == rec['dap_kg']
        assert stage['current_dose_urea_kg'] > 0

    def test_stcr_kg_per_acre_normalization(self):
        res = fertilizer_advisor_service.advise(
            crop_name="tomato",
            growth_stage="vegetative",
            target_yield_q_per_acre=150.0,
            farm_area_acres=2.0,
            soil_n=240.0,
            soil_p=25.0,
            soil_k=220.0,
            soil_ph=6.6
        )
        assert res['status'] == 'ANALYSIS_COMPLETE'
        assert res['target_yield_q_per_acre'] == 150.0
        assert res['target_yield_kg_per_acre'] == 15000.0

    def test_dose_is_capped_to_agronomic_ceiling(self):
        res = fertilizer_advisor_service.advise(
            crop_name="tomato", growth_stage="sowing", target_yield_q_per_acre=150.0,
            farm_area_acres=1.0, soil_n=100.0, soil_p=5.0, soil_k=80.0, soil_ph=6.5
        )
        assert res['status'] == 'ANALYSIS_COMPLETE'
        demand = res['elemental_nutrient_demand']
        # Tomato ceiling is 250/150/200 kg/ha -> per acre (1 ha = 2.471 acre)
        assert demand['pure_nitrogen_n_kg'] <= 250 / 2.471 + 0.5
        assert demand['pure_phosphorus_p2o5_kg'] <= 150 / 2.471 + 0.5
        assert demand['pure_potassium_k2o_kg'] <= 200 / 2.471 + 0.5
        if res['dose_capped']:
            assert res['warnings']

    def test_invalid_area_rejection(self):
        res = fertilizer_advisor_service.advise(
            crop_name="wheat",
            growth_stage="sowing",
            target_yield_q_per_acre=20.0,
            farm_area_acres=-2.0
        )
        assert res['status'] == 'UNSUPPORTED_INPUT'
        assert 'Invalid farm area' in res['error']

    def test_missing_soil_test_values_are_not_defaulted(self):
        res = fertilizer_advisor_service.advise(
            crop_name="wheat", growth_stage="sowing", target_yield_q_per_acre=20.0,
            farm_area_acres=2.0
        )
        assert res['status'] == 'INSUFFICIENT_DATA'
        assert 'soil_n' in res['error'] and 'soil_ph' in res['error']

    def test_extreme_acidic_ph_amendment(self):
        res = fertilizer_advisor_service.advise(
            crop_name="maize",
            growth_stage="sowing",
            target_yield_q_per_acre=25.0,
            farm_area_acres=3.0,
            soil_n=220.0,
            soil_p=20.0,
            soil_k=200.0,
            soil_ph=4.8
        )
        assert res['status'] == 'ANALYSIS_COMPLETE'
        micros = res['fertilizer_recommendation']['micronutrients']
        assert any('Lime' in m for m in micros)

# --- Module 3: Yield Predictor Tests ---
class TestYieldPredictor:
    def test_valid_yield_prediction(self):
        res = yield_predictor_service.predict(
            crop_name="wheat",
            area_acres=5.0,
            soil_type="Alluvial",
            irrigation_type="Drip",
            rainfall_mm=280.0,
            temp_c=22.0,
            n_applied=110.0,
            p_applied=55.0,
            k_applied=40.0
        )
        assert res['status'] == 'ANALYSIS_COMPLETE'
        assert res['predicted_yield_kg_per_acre'] > 500.0
        assert res['lower_bound'] < res['predicted_yield_kg_per_acre']
        assert res['upper_bound'] > res['predicted_yield_kg_per_acre']
        assert res['total_projected_production_kg'] == round(res['predicted_yield_kg_per_acre'] * 5.0, 1)

    def test_yield_invalid_input_rejection(self):
        res = yield_predictor_service.predict(
            crop_name="wheat",
            area_acres=-5.0,
            soil_type="Alluvial",
            irrigation_type="Drip",
            rainfall_mm=280.0,
            temp_c=22.0,
            n_applied=110.0,
            p_applied=55.0,
            k_applied=40.0
        )
        assert res['status'] == 'UNSUPPORTED_INPUT'
        assert 'Invalid area' in res['error']

# --- Module 4: Harvest Predictor Tests ---
class TestHarvestPredictor:
    def test_valid_harvest_prediction(self):
        res = harvest_predictor_service.predict(
            crop_name="wheat",
            crop_variety="Standard",
            sowing_date=(datetime.date.today() - datetime.timedelta(days=30)).isoformat(),
            current_temp_c=25.0,
            seven_day_gdd_rate=80.0
        )
        assert res['status'] == 'ANALYSIS_COMPLETE'
        assert res['target_gdd'] > 1000
        assert res['accumulated_gdd'] >= 0
        assert res['remaining_days'] > 0
        assert 'start_date' in res['maturity_window']
        assert 'end_date' in res['maturity_window']

    def test_future_sowing_date_rejection(self):
        res = harvest_predictor_service.predict(
            crop_name="wheat",
            crop_variety="Standard",
            sowing_date=(datetime.date.today() + datetime.timedelta(days=60)).isoformat(),
            current_temp_c=25.0,
            seven_day_gdd_rate=80.0
        )
        assert res['status'] == 'UNSUPPORTED_INPUT'
        assert 'in the future' in res['error']

# --- Module 5: Disease Detector Tests ---
class TestDiseaseDetector:
    def test_model_loaded_and_ready(self):
        assert hasattr(disease_detector_service, 'model')
        assert os.path.exists(disease_detector_service.meta_path)

    @pytest.mark.parametrize('fixture, expected', [
        ('plantvillage_tomato_early_blight.jpg', 'Tomato___Early_blight'),  # PlantVillage test split, CC BY-SA 4.0
        ('leafscanai_rice_blast.jpg', 'Rice___Blast'),  # LeafScanAI held-out photo, CC BY 4.0
    ])
    def test_leaf_disease_detection(self, fixture, expected):
        # A real leaf photo: a drawn green square with a brown dot is not a leaf, and the
        # fine-tuned model rightly declines to diagnose it (v4 called it apple scab at 84%).
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', fixture)
        # One photo is not an accuracy test (that is the held-out evaluation in the model
        # metadata); here the service must rank the true disease among its candidates and,
        # whenever it does give a confident answer, that answer must be the right one.
        with open(path, 'rb') as f:
            res = disease_detector_service.detect(f.read())
        assert res['is_valid_leaf'] is True
        assert res['status'] in ('ANALYSIS_COMPLETE', 'LOW_CONFIDENCE')
        assert expected in [c['class_name'] for c in res['top_candidates'][:3]]
        if res['status'] == 'ANALYSIS_COMPLETE':
            assert res['detected_disease'] == expected

    def test_crop_hint_restricts_answer_to_that_crop(self):
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'plantvillage_tomato_early_blight.jpg')
        with open(path, 'rb') as f:
            data = f.read()
        res = disease_detector_service.detect(data, crop='Tomato')
        assert 'Tomato___Early_blight' in [c['class_name'] for c in res['top_candidates'][:3]]
        assert res['crop_hint']['applied'] is True and res['crop_hint']['crop'] == 'Tomato'
        assert all(c['class_name'].startswith('Tomato___') for c in res['top_candidates'])
        # Wrong crop chosen: answer stays within potato, and the farmer is told it looks like tomato.
        wrong = disease_detector_service.detect(data, crop='aloo')
        assert all(c['class_name'].startswith('Potato___') for c in wrong['top_candidates'])
        assert wrong['crop_hint'].get('looks_like') == 'Tomato'
        # A crop the model does not cover: all crops are considered and the reason is given.
        other = disease_detector_service.detect(data, crop='Onion')
        assert other['crop_hint']['applied'] is False
        assert other['top_candidates'][0]['class_name'].startswith('Tomato___')

    def test_resolve_crop_names(self):
        from app.services.disease_classes import resolve_crop
        assert resolve_crop('Paddy (Kharif)') == 'Rice'
        assert resolve_crop('Bell pepper') == 'Pepper,_bell'
        assert resolve_crop('Desi cotton') == 'Cotton'
        assert resolve_crop('maize') == 'Corn'
        assert resolve_crop('Sweet potato') is None
        assert resolve_crop('Black pepper') is None
        assert resolve_crop('Onion') is None
        assert resolve_crop('') is None

    def test_synthetic_drawing_not_confidently_diagnosed(self):
        res = disease_detector_service.detect(create_test_leaf_image(color=(34, 139, 34), with_lesion=True))
        assert res['status'] in ('LOW_CONFIDENCE', 'UNSUPPORTED_INPUT')

    def test_non_leaf_image_rejection(self):
        non_leaf_bytes = create_non_leaf_image()
        res = disease_detector_service.detect(non_leaf_bytes)
        assert res['status'] == 'UNSUPPORTED_INPUT'
        assert res['is_valid_leaf'] is False

# --- Module 6: Pest Detector Tests ---
class TestPestDetector:
    def test_status_contract(self):
        leaf_bytes = create_test_leaf_image(color=(40, 140, 40), with_lesion=True)
        res = pest_detector_service.detect(leaf_bytes)
        if not pest_detector_service.is_ready:
            assert res['status'] == 'MODEL_UNAVAILABLE'
            return
        # Synthetic drawings may be declined as unfamiliar images (out-of-domain gate).
        assert res['status'] in ('ANALYSIS_COMPLETE', 'LOW_CONFIDENCE', 'UNSUPPORTED_INPUT')
        if res['status'] == 'UNSUPPORTED_INPUT':
            return
        # The classifier identifies; it never claims to count insects.
        assert 'pest_count' not in res and 'detections' not in res
        assert res['can_count_insects'] is False
        if res['status'] == 'LOW_CONFIDENCE':
            assert 'guidance' not in res
        elif res.get('pest_detected'):
            assert res['group_confidence'] >= res['answer_threshold']
            assert res['guidance']['etl_threshold']

    def test_guidance_lookup_for_known_classes(self):
        name = pest_detector_service.classes[0]
        res = pest_detector_service.guidance(name)
        assert res is not None and res['pest'] == name
        assert pest_detector_service.guidance('not-a-real-pest') is None

    def test_every_species_group_has_guidance(self):
        from app.services.pest_classes import PEST_GROUPS
        from app.services.pest_detector import PEST_TAXONOMY
        assert set(PEST_GROUPS) <= set(PEST_TAXONOMY)
# --- Module 7: Weed Detector Tests ---
class TestWeedDetector:
    def test_vegetation_cover_heuristic(self):
        leaf_bytes = create_test_leaf_image(color=(45, 145, 45), with_lesion=False)
        res = weed_detector_service.detect(leaf_bytes)
        assert res['status'] == 'ANALYSIS_COMPLETE'
        assert res['mode'] == 'HEURISTIC_ESTIMATE'
        assert res['can_identify_weeds'] is False
        assert 0.0 <= res['vegetation_cover_pct'] <= 100.0
        assert abs(res['vegetation_cover_pct'] + res['bare_soil_pct'] - 100.0) < 0.2
        # It must not pretend to measure weeds or prescribe herbicide doses.
        assert 'weed_coverage_pct' not in res and 'herbicide_prescription' not in res

if __name__ == '__main__':
    pytest.main(['-v', __file__])



# ---------------------------------------------------------------------------
# Market price outlook (backtested random-walk range)
# ---------------------------------------------------------------------------
from app.services.market_forecaster import market_forecaster_service


def _obs(prices, start=datetime.date(2026, 11, 1)):
    return [{'date': (start + datetime.timedelta(days=i)).isoformat(), 'price': p} for i, p in enumerate(prices)]


def test_market_outlook_refuses_short_history():
    res = market_forecaster_service.forecast('Onion', _obs([2000] * 5))
    assert res['available'] is False and res['status'] == 'INSUFFICIENT_DATA'


def test_market_outlook_centres_on_latest_price_with_widening_range():
    prices = [2000, 2050, 1980, 2100, 2040, 2120, 2080, 2150, 2110, 2200]
    res = market_forecaster_service.forecast('onion', _obs(prices))
    assert res['available'] is True
    traj = res['forecast_trajectory']
    assert len(traj) == 14
    assert all(t['projected_price'] == 2200 for t in traj)
    widths = [t['upper_bound'] - t['lower_bound'] for t in traj]
    assert all(b > a for a, b in zip(widths, widths[1:]))
    assert traj[0]['lower_bound'] < 2200 < traj[0]['upper_bound']
    # no direction claim, even after a steady rise
    assert 'rising' not in res['trend_direction'].lower() and 'falling' not in res['trend_direction'].lower()
    assert res['recent_14d_change_pct'] is None  # history shorter than 14 days
    assert res['model_metrics']['price_sd_1day_inr'] > 0


def test_market_outlook_flat_prices_still_have_a_range():
    res = market_forecaster_service.forecast('Wheat', _obs([2425] * 20))
    t = res['forecast_trajectory'][-1]
    assert t['lower_bound'] < 2425 < t['upper_bound']
    assert res['recent_14d_change_pct'] == 0.0


def test_yield_irrigated_dry_season_uses_model_minimum_rainfall():
    """Rabi wheat on an irrigated field gets ~0 mm rain: estimated at the model minimum, with a warning."""
    res = yield_predictor_service.predict('wheat', 2.0, 'Black', 'Drip', 0.0, 20.0, 50.0, 25.0, 15.0)
    assert res['status'] == 'ANALYSIS_COMPLETE'
    assert res['rainfall_mm_used'] == yield_predictor_service.ranges['rainfall_mm'][0]
    assert any('irrigated' in w for w in res['warnings'])


def test_yield_rainfed_dry_season_is_refused():
    res = yield_predictor_service.predict('wheat', 2.0, 'Black', 'Rainfed', 5.0, 20.0, 50.0, 25.0, 15.0)
    assert res['status'] == 'UNSUPPORTED_INPUT'
