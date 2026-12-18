"""
Crop Recommender Inference Service - AgriVision AI v3.0
Loads persisted Calibrated Random Forest model artifact and generates ranking,
certainty scores, and agronomic explanations using 14 physical and engineered agro-climatic features.
Features Out-of-Distribution (OOD) input guarding and explicit production operational states.
"""

import os
import json
import numpy as np
import pandas as pd
import joblib
from typing import Dict, Any

FEATURE_COLUMNS = [
    'N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall',
    'N_to_P', 'N_to_K', 'P_to_K', 'NPK_total', 'VPD', 'ph_dev', 'moisture_index'
]

# Physical plausible bounds for agricultural field parameters
PLAUSIBLE_BOUNDS = {
    'nitrogen': {'min': 0.0, 'max': 300.0, 'unit': 'kg/ha'},
    'phosphorus': {'min': 0.0, 'max': 200.0, 'unit': 'kg/ha'},
    'potassium': {'min': 0.0, 'max': 300.0, 'unit': 'kg/ha'},
    'temperature': {'min': 0.0, 'max': 55.0, 'unit': '°C'},
    'humidity': {'min': 5.0, 'max': 100.0, 'unit': '%'},
    'ph': {'min': 3.5, 'max': 9.8, 'unit': 'pH scale'},
    'rainfall': {'min': 0.0, 'max': 3500.0, 'unit': 'mm'}
}

# Authoritative ICAR / State Agricultural Universities agronomic profiles
CROP_AGRONOMIC_PROFILES = {
    'rice': {
        'water_requirement': '1100 - 1450 mm',
        'soil_reaction': 'pH 5.5 - 7.2',
        'growth_duration': '115 - 140 Days',
        'season': 'Kharif (Monsoon)',
        'konkan_suitability': 'Highly Recommended (Primary Staple of Panvel, Karjat & Khopoli)'
    },
    'maize': {
        'water_requirement': '500 - 750 mm',
        'soil_reaction': 'pH 5.8 - 7.5',
        'growth_duration': '90 - 110 Days',
        'season': 'Kharif / Rabi',
        'konkan_suitability': 'Moderate (Requires well-drained upland plots)'
    },
    'chickpea': {
        'water_requirement': '250 - 400 mm',
        'soil_reaction': 'pH 6.0 - 7.8',
        'growth_duration': '95 - 110 Days',
        'season': 'Rabi (Post-monsoon residual moisture)',
        'konkan_suitability': 'Suitable as second crop in paddy fallows'
    },
    'kidneybeans': {
        'water_requirement': '350 - 500 mm',
        'soil_reaction': 'pH 6.0 - 7.0',
        'growth_duration': '80 - 95 Days',
        'season': 'Kharif',
        'konkan_suitability': 'Moderate'
    },
    'pigeonpeas': {
        'water_requirement': '600 - 850 mm',
        'soil_reaction': 'pH 6.5 - 7.8',
        'growth_duration': '150 - 180 Days',
        'season': 'Kharif',
        'konkan_suitability': 'Suitable on field bunds and well-drained red soils'
    },
    'mothbeans': {
        'water_requirement': '200 - 350 mm',
        'soil_reaction': 'pH 6.5 - 8.2',
        'growth_duration': '75 - 90 Days',
        'season': 'Kharif (Arid & Semi-arid)',
        'konkan_suitability': 'Low (Excessive coastal rainfall)'
    },
    'mungbean': {
        'water_requirement': '300 - 450 mm',
        'soil_reaction': 'pH 6.2 - 7.5',
        'growth_duration': '65 - 75 Days',
        'season': 'Summer / Kharif',
        'konkan_suitability': 'High in summer following paddy'
    },
    'blackgram': {
        'water_requirement': '350 - 500 mm',
        'soil_reaction': 'pH 6.2 - 7.5',
        'growth_duration': '70 - 85 Days',
        'season': 'Kharif / Rabi',
        'konkan_suitability': 'Highly Recommended (Standard pulse of Karjat, Rasayani & Panvel)'
    },
    'lentil': {
        'water_requirement': '250 - 380 mm',
        'soil_reaction': 'pH 6.0 - 7.5',
        'growth_duration': '110 - 130 Days',
        'season': 'Rabi',
        'konkan_suitability': 'Moderate in cooler interior valleys'
    },
    'pomegranate': {
        'water_requirement': '500 - 700 mm',
        'soil_reaction': 'pH 6.5 - 8.0',
        'growth_duration': 'Perennial (140 Days flowering to harvest)',
        'season': 'Ambe / Mrig Bahar',
        'konkan_suitability': 'Low (High coastal humidity induces bacterial blight)'
    },
    'banana': {
        'water_requirement': '1500 - 2200 mm',
        'soil_reaction': 'pH 6.0 - 7.5',
        'growth_duration': '11 - 13 Months',
        'season': 'Perennial / All Year',
        'konkan_suitability': 'Highly Recommended (Thrives in humid coastal climate)'
    },
    'mango': {
        'water_requirement': '800 - 1200 mm',
        'soil_reaction': 'pH 5.5 - 7.5',
        'growth_duration': 'Perennial (Dec-Jan bloom, Apr-May harvest)',
        'season': 'Perennial',
        'konkan_suitability': 'World-Renowned Champion (Alphonso / Hapus zone of Raigad & Konkan)'
    },
    'grapes': {
        'water_requirement': '500 - 700 mm',
        'soil_reaction': 'pH 6.5 - 7.8',
        'growth_duration': 'Perennial',
        'season': 'Rabi (Oct Pruning to Mar Harvest)',
        'konkan_suitability': 'Low (Unfavorable coastal cloudiness; ideal in Nashik/Pune)'
    },
    'watermelon': {
        'water_requirement': '400 - 600 mm',
        'soil_reaction': 'pH 6.0 - 7.0',
        'growth_duration': '80 - 100 Days',
        'season': 'Zaid / Summer (Post-Paddy Riverbed & Coastal fields)',
        'konkan_suitability': 'Highly Recommended (Major commercial cash crop in Karjat & Panvel)'
    },
    'muskmelon': {
        'water_requirement': '400 - 600 mm',
        'soil_reaction': 'pH 6.0 - 7.2',
        'growth_duration': '85 - 105 Days',
        'season': 'Zaid / Summer',
        'konkan_suitability': 'Suitable in sandy loam riverbanks'
    },
    'apple': {
        'water_requirement': '800 - 1100 mm',
        'soil_reaction': 'pH 5.5 - 6.8',
        'growth_duration': 'Perennial (Chilling requirement: 800 - 1200 hrs < 7°C)',
        'season': 'Temperate Perennial',
        'konkan_suitability': 'Unsuitable (Subtropical climate without chilling units)'
    },
    'orange': {
        'water_requirement': '900 - 1200 mm',
        'soil_reaction': 'pH 6.0 - 7.5',
        'growth_duration': 'Perennial',
        'season': 'Mrig / Ambia Bahar',
        'konkan_suitability': 'Moderate; optimal in Vidarbha (Nagpur)'
    },
    'papaya': {
        'water_requirement': '1000 - 1400 mm',
        'soil_reaction': 'pH 6.0 - 7.2',
        'growth_duration': '9 - 12 Months',
        'season': 'Perennial',
        'konkan_suitability': 'Highly Recommended on raised beds with proper drainage'
    },
    'coconut': {
        'water_requirement': '1300 - 2100 mm',
        'soil_reaction': 'pH 5.2 - 8.0',
        'growth_duration': 'Perennial (Continuous flowering)',
        'season': 'Coastal Perennial',
        'konkan_suitability': 'Exceptional (Native coastal agro-forestry crop of Konkan)'
    },
    'cotton': {
        'water_requirement': '600 - 900 mm',
        'soil_reaction': 'pH 6.0 - 8.0',
        'growth_duration': '150 - 180 Days',
        'season': 'Kharif',
        'konkan_suitability': 'Low (Heavy rainfall causes boll rotting; ideal in Vidarbha)'
    },
    'jute': {
        'water_requirement': '1200 - 1800 mm',
        'soil_reaction': 'pH 6.0 - 7.5',
        'growth_duration': '120 - 140 Days',
        'season': 'Kharif (Warm & Humid)',
        'konkan_suitability': 'Suitable in waterlogged coastal alluvium'
    },
    'coffee': {
        'water_requirement': '1500 - 2500 mm',
        'soil_reaction': 'pH 5.0 - 6.5',
        'growth_duration': 'Perennial (High altitude shade-grown)',
        'season': 'Hilly Perennial',
        'konkan_suitability': 'Suitable only at Western Ghats crest elevations'
    }
}

class CropRecommenderService:
    def __init__(self):
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        self.model_path = os.path.join(base_dir, 'models', 'crop_recommendation_rf.joblib')
        self.meta_path = os.path.join(base_dir, 'models', 'crop_recommendation_meta.json')
        self.encoder_path = os.path.join(base_dir, 'models', 'crop_label_encoder.joblib')
        self.model = None
        self.meta: Dict[str, Any] = {}
        self.label_encoder = None
        self.load_model()

    def load_model(self):
        if os.path.exists(self.model_path):
            self.model = joblib.load(self.model_path)
            print(f"[CropRecommender] Loaded champion model from {self.model_path}")
        else:
            print(f"[CropRecommender] Warning: Model file not found at {self.model_path}")

        if os.path.exists(self.meta_path):
            with open(self.meta_path, 'r') as f:
                self.meta = json.load(f)

        if os.path.exists(self.encoder_path):
            self.label_encoder = joblib.load(self.encoder_path)

        self.training_ranges = self.load_training_ranges()

    def load_training_ranges(self):
        """Feature ranges actually covered by the training data (inputs outside them are extrapolation)."""
        data_path = os.path.join(os.path.dirname(self.model_path), '..', 'data', 'crop_recommendation.csv')
        col_map = {'nitrogen': 'N', 'phosphorus': 'P', 'potassium': 'K', 'temperature': 'temperature',
                   'humidity': 'humidity', 'ph': 'ph', 'rainfall': 'rainfall'}
        ranges = {}
        try:
            df = pd.read_csv(data_path)
            for name, col in col_map.items():
                lo, hi = float(df[col].min()), float(df[col].max())
                pad = 0.05 * (hi - lo)
                ranges[name] = {'min': round(max(0.0, lo - pad), 2), 'max': round(hi + pad, 2),
                                'unit': PLAUSIBLE_BOUNDS[name]['unit']}
        except Exception as e:
            print(f"[CropRecommender] Could not read training ranges ({e}); using plausibility bounds.")
            ranges = dict(PLAUSIBLE_BOUNDS)
        return ranges

    def validate_inputs(self, n: float, p: float, k: float, temp: float, hum: float, ph: float, rain: float):
        """Rejects physically impossible inputs and inputs outside the training distribution."""
        values = {
            'nitrogen': n, 'phosphorus': p, 'potassium': k,
            'temperature': temp, 'humidity': hum, 'ph': ph, 'rainfall': rain
        }
        for name, val in values.items():
            bounds = PLAUSIBLE_BOUNDS[name]
            if val < bounds['min'] or val > bounds['max']:
                return False, f"Input '{name}' value {val} {bounds['unit']} is outside plausible agricultural limits [{bounds['min']} - {bounds['max']} {bounds['unit']}].", [name]
        out_of_range = [name for name, val in values.items()
                        if val < self.training_ranges[name]['min'] or val > self.training_ranges[name]['max']]
        if out_of_range:
            details = '; '.join(
                f"{name} = {values[name]} (model trained on {self.training_ranges[name]['min']}-{self.training_ranges[name]['max']} {self.training_ranges[name]['unit']})"
                for name in out_of_range)
            return False, ("These inputs are outside the range the crop model was trained on, so its ranking would be "
                           f"an unreliable extrapolation: {details}. Note: rainfall here is the seasonal rainfall of the "
                           "growing period as used in the training data, not annual rainfall."), out_of_range
        return True, "Valid", []

    def engineer_single_sample(self, n: float, p: float, k: float, temp: float, hum: float, ph: float, rain: float) -> pd.DataFrame:
        n_p = round(n / (p + 1e-4), 4)
        n_k = round(n / (k + 1e-4), 4)
        p_k = round(p / (k + 1e-4), 4)
        npk_tot = round(n + p + k, 2)
        
        # Saturated vapor pressure & VPD (kPa)
        sat_vp = 0.61078 * np.exp((17.27 * temp) / (temp + 237.3))
        vpd = round(float(max(0.0, sat_vp * (1.0 - hum / 100.0))), 4)
        ph_dev = round(float(abs(ph - 6.8)), 4)
        moisture_idx = round(float(rain / (temp + 10.0)), 4)

        return pd.DataFrame([{
            'N': float(n),
            'P': float(p),
            'K': float(k),
            'temperature': float(temp),
            'humidity': float(hum),
            'ph': float(ph),
            'rainfall': float(rain),
            'N_to_P': n_p,
            'N_to_K': n_k,
            'P_to_K': p_k,
            'NPK_total': npk_tot,
            'VPD': vpd,
            'ph_dev': ph_dev,
            'moisture_index': moisture_idx
        }])[FEATURE_COLUMNS]

    def predict(self, nitrogen: float, phosphorus: float, potassium: float, 
                temperature: float, humidity: float, ph: float, rainfall: float) -> Dict[str, Any]:
        if self.model is None:
            return {
                'status': 'MODEL_UNAVAILABLE',
                'error': 'Crop Recommendation model artifact is not loaded on server.'
            }

        # 1. Out-of-Distribution validation check
        is_valid, err_msg, bad_fields = self.validate_inputs(nitrogen, phosphorus, potassium, temperature, humidity, ph, rainfall)
        if not is_valid:
            return {
                'status': 'UNSUPPORTED_INPUT',
                'error': err_msg,
                'out_of_range_fields': bad_fields,
                'training_ranges': self.training_ranges,
            }

        input_df = self.engineer_single_sample(
            nitrogen, phosphorus, potassium, temperature, humidity, ph, rainfall
        )

        # 2. Calibrated probability distribution
        probabilities = self.model.predict_proba(input_df)[0]
        
        if self.label_encoder is not None:
            classes = self.label_encoder.classes_
        elif hasattr(self.model, 'classes_'):
            classes = self.model.classes_
        else:
            classes = self.meta.get('supported_crops', [])

        # Rank all crops by probability
        ranked_indices = np.argsort(probabilities)[::-1]
        
        recommendations = []
        for idx in ranked_indices[:5]:
            prob = float(probabilities[idx])
            crop = str(classes[idx]) if idx < len(classes) else f"Crop_{idx}"
            crop_key = crop.lower().strip()
            profile = CROP_AGRONOMIC_PROFILES.get(crop_key, {
                'water_requirement': None,
                'soil_reaction': None,
                'growth_duration': None,
                'season': None,
                'konkan_suitability': None
            })
            recommendations.append({
                'crop': crop.capitalize(),
                'crop_name': crop.capitalize(),
                'suitability_score': round(prob * 100, 2),
                'probability': round(prob, 4),
                'confidence': round(prob, 4),
                'water_requirement': profile['water_requirement'],
                'soil_reaction': profile['soil_reaction'],
                'growth_duration': profile['growth_duration'],
                'season': profile['season'],
                'konkan_suitability': profile['konkan_suitability'],
                'reasoning': f"Model probability {prob:.0%} for the supplied soil and climate inputs."
            })

        top_crop = recommendations[0]
        
        # Shannon entropy to quantify uncertainty: -sum(p * log(p))
        valid_probs = probabilities[probabilities > 1e-6]
        entropy = float(-np.sum(valid_probs * np.log2(valid_probs)))
        num_classes = max(2, len(classes))
        normalized_certainty = max(0.0, min(1.0, 1.0 - (entropy / np.log2(num_classes))))

        # High entropy / uncertainty guard
        if normalized_certainty < 0.25 and top_crop['probability'] < 0.25:
            # Diffuse probability distribution indicating ambiguity
            recommendations[0]['warning'] = "Moderate ambiguity: Soil and climatic conditions match multiple alternative crops equally."

        # Key decision factors derived from soil-climate thresholds
        decision_factors = []
        if rainfall > 150:
            decision_factors.append(f"High moisture availability ({rainfall:.1f} mm) strongly favors water-intensive crops like Rice, Banana, or Jute.")
        elif rainfall < 65:
            decision_factors.append(f"Low rainfall ({rainfall:.1f} mm) indicates drought-tolerant pulses (Chickpea, Mothbeans) or semi-arid fruits.")
        
        if ph < 5.8:
            decision_factors.append(f"Acidic soil (pH {ph:.1f}) restricts acid-sensitive legumes, favors acid-tolerant crops.")
        elif ph > 7.6:
            decision_factors.append(f"Alkaline soil (pH {ph:.1f}) requires alkaline-tolerant crops with adequate potassium buffer.")
        else:
            decision_factors.append(f"Optimal neutral pH {ph:.1f} ensures full macronutrient and micronutrient availability.")

        if nitrogen > 90:
            decision_factors.append(f"High soil Nitrogen ({nitrogen:.1f} kg/ha) supports leafy vegetative growth and heavy feeder crops like Cotton or Maize.")
        elif nitrogen < 35:
            decision_factors.append(f"Low soil Nitrogen ({nitrogen:.1f} kg/ha) favors nitrogen-fixing legumes (Lentil, Pigeonpea, Chickpea).")

        if potassium > 150:
            decision_factors.append(f"High Potassium ({potassium:.1f} kg/ha) is exceptionally suitable for high-sugar fruit crops like Grapes or Apple.")

        return {
            'status': 'ANALYSIS_COMPLETE',
            'top_crop': top_crop['crop'],
            'topCropConfidence': top_crop['probability'],
            'certainty_score': round(normalized_certainty, 4),
            'entropyScore': round(entropy, 4),
            'recommendations': recommendations,
            'decisionFactors': decision_factors,
            'modelVersion': self.meta.get('version', 'v3.0.0'),
            'algorithm': self.meta.get('algorithm', 'Calibrated Random Forest Ensemble (v3.0)')
        }

crop_recommender_service = CropRecommenderService()
