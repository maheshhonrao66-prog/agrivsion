"""
AgriVision crop-yield regression (inference).

Loads the persisted CatBoost pipeline and predicts yield (kg/acre) for a crop season.
Inputs are validated against what the model was trained on: unseen crops / soil types /
irrigation types and numeric values outside the training range are rejected instead of
silently extrapolated. The interval is the crop's holdout residual margin (p90), which is
an empirical band, not a calibrated confidence interval.
"""

import json
import os
from typing import Any, Dict

import joblib
import pandas as pd

SOIL_ALIASES = [('black', 'Black'), ('alluvial', 'Alluvial'), ('red', 'Red'),
                ('sandy', 'Sandy loam'), ('loam', 'Sandy loam'), ('clay', 'Clay')]
IRRIGATION_ALIASES = [('drip', 'Drip'), ('sprinkler', 'Sprinkler'), ('canal', 'Canal / Flood'), ('flood', 'Canal / Flood'),
                      ('tube', 'Tube Well'), ('bore', 'Tube Well'), ('well', 'Tube Well'), ('rain', 'Rainfed')]
NUMERIC = ['rainfall_mm', 'temp_c', 'n_applied', 'p_applied', 'k_applied']


def _match(value: str, aliases, allowed):
    v = (value or '').strip()
    if v in allowed:
        return v
    low = v.lower()
    for needle, target in aliases:
        if needle in low and target in allowed:
            return target
    return None


class YieldPredictorService:
    def __init__(self):
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        self.model_path = os.path.join(base_dir, 'models', 'yield_prediction_gbr.joblib')
        self.meta_path = os.path.join(base_dir, 'models', 'yield_prediction_meta.json')
        self.data_path = os.path.join(base_dir, 'data', 'historical_yield_data.csv')
        self.pipeline = None
        self.meta: Dict[str, Any] = {}
        self.crop_residuals: Dict[str, Any] = {}
        self.ranges: Dict[str, Any] = {}
        self.categories: Dict[str, list] = {}
        self.load_error = None
        self.load_model()

    def load_model(self):
        try:
            if os.path.exists(self.model_path):
                self.pipeline = joblib.load(self.model_path)
                print(f"[YieldPredictor] Loaded regression pipeline from {self.model_path}")
            else:
                self.load_error = f'Model file not found at {self.model_path}'
                print(f"[YieldPredictor] {self.load_error}")
        except Exception as e:
            self.pipeline = None
            self.load_error = f'Failed to load yield model: {e}'
            print(f"[YieldPredictor] {self.load_error}")

        if os.path.exists(self.meta_path):
            with open(self.meta_path, 'r') as f:
                self.meta = json.load(f)
            self.crop_residuals = self.meta.get('crop_residuals', {})

        try:
            df = pd.read_csv(self.data_path)
            self.ranges = {c: (float(df[c].min()), float(df[c].max())) for c in NUMERIC + ['area_acres']}
            self.categories = {c: sorted(df[c].astype(str).unique().tolist()) for c in ['crop', 'soil_type', 'irrigation_type']}
        except Exception as e:
            print(f"[YieldPredictor] Could not read training data ranges: {e}")

    def predict(self, crop_name: str, area_acres: float, soil_type: str, irrigation_type: str,
                rainfall_mm: float, temp_c: float, n_applied: float, p_applied: float, k_applied: float) -> Dict[str, Any]:
        if self.pipeline is None:
            return {'status': 'MODEL_UNAVAILABLE', 'error': self.load_error or 'Yield model not loaded.'}

        if area_acres <= 0 or area_acres > 10000:
            return {'status': 'UNSUPPORTED_INPUT', 'error': f'Invalid area: {area_acres} acres.'}

        crop_clean = (crop_name or '').lower().strip()
        crops = self.categories.get('crop', [])
        if crops and crop_clean not in crops:
            return {'status': 'UNSUPPORTED_INPUT',
                    'error': f"The yield model has no training data for '{crop_name}'. Supported crops: {', '.join(crops)}."}

        soil = _match(soil_type, SOIL_ALIASES, self.categories.get('soil_type', []))
        irrigation = _match(irrigation_type, IRRIGATION_ALIASES, self.categories.get('irrigation_type', []))
        if self.categories and (soil is None or irrigation is None):
            problems = []
            if soil is None:
                problems.append(f"soil type '{soil_type}' (supported: {', '.join(self.categories['soil_type'])})")
            if irrigation is None:
                problems.append(f"irrigation type '{irrigation_type}' (supported: {', '.join(self.categories['irrigation_type'])})")
            return {'status': 'UNSUPPORTED_INPUT', 'error': 'The yield model was not trained on ' + ' and '.join(problems) + '.'}

        warnings = []
        # Dry-season irrigated crops (rabi wheat, winter vegetables) get almost no rain: the water
        # comes from irrigation. The training data has no rows below its minimum rainfall, and in it
        # yield falls as rainfall rises for every irrigation type, so the minimum is the cautious value.
        # Rainfed fields with that little rain stay refused: the model knows nothing about them.
        r_min = self.ranges.get('rainfall_mm', (None, None))[0]
        if r_min is not None and rainfall_mm < r_min and irrigation and irrigation != 'Rainfed':
            warnings.append(f'Rainfall {rainfall_mm:g} mm is below the lowest the model was trained on ({r_min:g} mm). '
                            f'Because the field is irrigated ({irrigation}), {r_min:g} mm was used: treat this as a rough, '
                            'conservative estimate.')
            rainfall_mm = r_min

        values = {'rainfall_mm': rainfall_mm, 'temp_c': temp_c, 'n_applied': n_applied, 'p_applied': p_applied, 'k_applied': k_applied}
        out = [f"{k} = {v} (trained on {self.ranges[k][0]:g}-{self.ranges[k][1]:g})"
               for k, v in values.items() if k in self.ranges and not (self.ranges[k][0] <= v <= self.ranges[k][1])]
        if out:
            return {'status': 'UNSUPPORTED_INPUT',
                    'error': 'Inputs outside the range the yield model was trained on: ' + '; '.join(out)
                             + '. Rainfall is seasonal rainfall for the crop period.'}

        if 'area_acres' in self.ranges and not (self.ranges['area_acres'][0] <= area_acres <= self.ranges['area_acres'][1]):
            warnings.append(f"Area {area_acres} acres is outside the training range "
                            f"({self.ranges['area_acres'][0]:g}-{self.ranges['area_acres'][1]:g}); per-acre yield may be less reliable.")

        input_df = pd.DataFrame([{
            'crop': crop_clean,
            'area_acres': float(area_acres),
            'rainfall_mm': float(rainfall_mm),
            'temp_c': float(temp_c),
            'n_applied': float(n_applied),
            'p_applied': float(p_applied),
            'k_applied': float(k_applied),
            'soil_type': soil,
            'irrigation_type': irrigation,
        }])

        predicted_yield = round(max(0.0, float(self.pipeline.predict(input_df)[0])), 1)

        crop_res = self.crop_residuals.get(crop_clean, {})
        if crop_res and 'p90_margin' in crop_res:
            margin = round(float(crop_res['p90_margin']), 1)
            lower_bound = max(0.0, round(predicted_yield - margin, 1))
            upper_bound = round(predicted_yield + margin, 1)
        else:
            lower_bound = upper_bound = None

        total_kg = round(predicted_yield * area_acres, 1)
        metrics = self.meta.get('evaluation_metrics', {})

        return {
            'status': 'ANALYSIS_COMPLETE',
            'crop': crop_name,
            'area_acres': area_acres,
            'soil_type_used': soil,
            'irrigation_type_used': irrigation,
            'rainfall_mm_used': float(rainfall_mm),
            'predicted_yield_kg_per_acre': predicted_yield,
            'lower_bound': lower_bound,
            'upper_bound': upper_bound,
            'interval_method': 'p90 holdout residual margin for this crop (empirical, not a calibrated interval)' if lower_bound is not None else None,
            'total_projected_production_kg': total_kg,
            'total_projected_production_quintals': round(total_kg / 100.0, 1),
            'r2_score': metrics.get('r2_score'),
            'mae': metrics.get('mae_kg_per_acre'),
            'rmse': metrics.get('rmse_kg_per_acre'),
            'wape': metrics.get('wape'),
            'warnings': warnings,
            'training_data_note': 'Trained on the repository dataset app/data/historical_yield_data.csv; metrics are holdout scores on that dataset.',
            'modelVersion': self.meta.get('version'),
            'algorithm': self.meta.get('algorithm'),
        }


yield_predictor_service = YieldPredictorService()
