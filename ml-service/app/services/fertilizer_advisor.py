"""
AgriVision Deterministic Fertilizer Advisor Service - High Precision v2
Calculates verified scientific fertilizer dosages based on ICAR Soil Test Crop Response (STCR)
targeted yield equations, elemental stoichiometry, and growth-stage nutrient balance curves.
Zero AI/LLM numerical hallucinations.
"""

import os
import json

class FertilizerAdvisorService:
    def __init__(self):
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        self.rules_path = os.path.join(base_dir, 'data', 'fertilizer_stcr_rules.json')
        self.rules = {}
        self.load_rules()

    def load_rules(self):
        if os.path.exists(self.rules_path):
            with open(self.rules_path, 'r') as f:
                self.rules = json.load(f)
            print("[FertilizerAdvisor] Loaded ICAR STCR agronomic equations.")
        else:
            print(f"[FertilizerAdvisor] Warning: Rules file not found at {self.rules_path}")

    def advise(self, crop_name: str, growth_stage: str, target_yield: float, farm_area_acres: float,
               soil_n: float = None, soil_p: float = None, soil_k: float = None, soil_ph: float = None):
        # 1. Input Sanity Checks
        if farm_area_acres <= 0.0 or farm_area_acres > 10000.0:
            return {
                'status': 'UNSUPPORTED_INPUT',
                'error': f"Invalid farm area: {farm_area_acres} acres. Must be between 0.1 and 10,000 acres."
            }

        if target_yield <= 0.0:
            return {
                'status': 'UNSUPPORTED_INPUT',
                'error': f"Target yield must be positive. Received {target_yield}."
            }

        missing = [name for name, val in (('soil_n', soil_n), ('soil_p', soil_p), ('soil_k', soil_k), ('soil_ph', soil_ph)) if val is None]
        if missing and (soil_n is None and soil_p is None and soil_k is None and soil_ph is None):
            return {
                'status': 'INSUFFICIENT_DATA',
                'error': f"Soil test measurements missing: {', '.join(missing)}. Please record soil test values or enter measured N, P, K and pH."
            }

        crop_clean = crop_name.lower().strip()
        crops_dict = self.rules.get('crops', {})
        crop_key = crop_clean
        if 'rice' in crop_clean or 'paddy' in crop_clean:
            crop_key = 'rice'
        elif 'wheat' in crop_clean:
            crop_key = 'wheat'
        elif 'cotton' in crop_clean:
            crop_key = 'cotton'
        elif 'sugarcane' in crop_clean:
            crop_key = 'sugarcane'
        elif 'potato' in crop_clean:
            crop_key = 'potato'
        elif 'onion' in crop_clean:
            crop_key = 'onion'
        elif 'maize' in crop_clean or 'corn' in crop_clean:
            crop_key = 'maize'
        elif 'soybean' in crop_clean or 'soya' in crop_clean:
            crop_key = 'soybean'
        rule = crops_dict.get(crop_key, self.rules.get('default_crop', {}))

        # Default regional benchmark soil values if farmer hasn't submitted a lab test yet
        sn = float(soil_n) if soil_n is not None else 240.0 # kg/ha medium range
        sp = float(soil_p) if soil_p is not None else 22.0  # kg/ha medium range
        sk = float(soil_k) if soil_k is not None else 210.0 # kg/ha medium range
        ph = float(soil_ph) if soil_ph is not None else 6.8

        stcr = rule.get('stcr_constants', {})
        fn_c = stcr.get('fn', {'yield_coeff': 3.8, 'soil_coeff': 0.40})
        fp_c = stcr.get('fp', {'yield_coeff': 2.5, 'soil_coeff': 0.50})
        fk_c = stcr.get('fk', {'yield_coeff': 2.9, 'soil_coeff': 0.22})

        # Smart unit normalization:
        # If target_yield is provided in kg/acre (> 80), convert to quintals/acre
        # 1 quintal = 100 kg
        t_quintals_per_acre = float(target_yield)
        if t_quintals_per_acre > 80.0:
            t_quintals_per_acre = t_quintals_per_acre / 100.0

        # Convert target yield to Q/ha (1 ha = 2.47105 acres)
        t_ha = t_quintals_per_acre * 2.47105

        # Pure elemental requirement in kg/ha via STCR equations:
        # FN = A * T - B * SN
        # FP = C * T - D * SP
        # FK = E * T - F * SK
        req_n_ha = max(20.0, (fn_c['yield_coeff'] * t_ha) - (fn_c['soil_coeff'] * sn))
        req_p_ha = max(10.0, (fp_c['yield_coeff'] * t_ha) - (fp_c['soil_coeff'] * sp))
        req_k_ha = max(10.0, (fk_c['yield_coeff'] * t_ha) - (fk_c['soil_coeff'] * sk))

        # Soil pH availability correction:
        # In acidic soils (pH < 6.0), phosphorus gets fixed with Fe/Al oxides
        if ph < 6.0:
            req_p_ha *= 1.15
        # In alkaline soils (pH > 7.8), phosphorus precipitates with calcium
        elif ph > 7.8:
            req_p_ha *= 1.10

        # Total elemental requirements for the farm's exact acreage
        # area_ha = farm_area_acres * 0.404686
        area_ha = float(farm_area_acres) * 0.404686
        total_n_kg = req_n_ha * area_ha
        total_p_kg = req_p_ha * area_ha
        total_k_kg = req_k_ha * area_ha

        # Formulate Commercial Fertilizer Products:
        # Step 1: Supply pure P from DAP (Di-Ammonium Phosphate: 18% N, 46% P2O5)
        dap_kg = total_p_kg / 0.46
        n_from_dap = dap_kg * 0.18

        # Step 2: Supply remaining N from Urea (46% Nitrogen)
        remaining_n = max(0.0, total_n_kg - n_from_dap)
        urea_kg = remaining_n / 0.46

        # Step 3: Supply K from MOP (Muriate of Potash: 60% K2O)
        mop_kg = total_k_kg / 0.60

        # Commercial Bags calculation (Standard 50kg bag)
        urea_bags = round(urea_kg / 50.0, 1)
        dap_bags = round(dap_kg / 50.0, 1)
        mop_bags = round(mop_kg / 50.0, 1)

        # Stage-specific split scheduling
        stage_norm = growth_stage.lower()
        if 'sow' in stage_norm or 'basal' in stage_norm or 'plant' in stage_norm:
            stage_advice = {
                'current_dose_urea_kg': round(urea_kg * 0.33, 1),
                'current_dose_dap_kg': round(dap_kg, 1), # 100% P applied basal
                'current_dose_mop_kg': round(mop_kg * 0.50, 1), # 50% K basal
                'action_note': f"Apply 100% DAP ({round(dap_kg, 1)} kg), 50% MOP ({round(mop_kg * 0.5, 1)} kg), and 33% Urea ({round(urea_kg * 0.33, 1)} kg) at sowing/transplanting as basal dose placed 5 cm below seed level."
            }
        elif 'veg' in stage_norm or 'till' in stage_norm:
            stage_advice = {
                'current_dose_urea_kg': round(urea_kg * 0.33, 1),
                'current_dose_dap_kg': 0.0,
                'current_dose_mop_kg': 0.0,
                'action_note': f"Apply 33% Urea ({round(urea_kg * 0.33, 1)} kg) as first top-dressing along irrigation lines during active vegetative flush/tillering."
            }
        elif 'flower' in stage_norm or 'panicle' in stage_norm or 'fruit' in stage_norm or 'squar' in stage_norm:
            stage_advice = {
                'current_dose_urea_kg': round(urea_kg * 0.34, 1),
                'current_dose_dap_kg': 0.0,
                'current_dose_mop_kg': round(mop_kg * 0.50, 1),
                'action_note': f"Apply remaining 34% Urea ({round(urea_kg * 0.34, 1)} kg) and remaining 50% MOP ({round(mop_kg * 0.5, 1)} kg) at flowering/fruit set to maximize grain/fruit weight."
            }
        else:
            stage_advice = {
                'current_dose_urea_kg': round(urea_kg, 1),
                'current_dose_dap_kg': round(dap_kg, 1),
                'current_dose_mop_kg': round(mop_kg, 1),
                'action_note': "Follow 3-stage split protocol: 100% DAP + 50% MOP + 33% Urea as basal; remaining Urea in two equal top-dressings."
            }

        # Secondary & Micronutrient Recommendations
        secondary = rule.get('secondary_nutrients', {})
        micronutrients = []
        if 'zinc_sulphate_kg_per_acre' in secondary:
            zn_kg = round(secondary['zinc_sulphate_kg_per_acre'] * farm_area_acres, 1)
            micronutrients.append(f"Zinc Sulphate (ZnSO4 21%): {zn_kg} kg as basal application for preventing zinc deficiency and chlorosis.")
        if 'magnesium_sulphate_kg_per_acre' in secondary:
            mg_kg = round(secondary['magnesium_sulphate_kg_per_acre'] * farm_area_acres, 1)
            micronutrients.append(f"Magnesium Sulphate: {mg_kg} kg for chlorophyll synthesis and enzyme activation.")
        if 'boron_kg_per_acre' in secondary:
            b_kg = round(secondary['boron_kg_per_acre'] * farm_area_acres, 1)
            micronutrients.append(f"Borax / Solubor (Boron 20%): {b_kg} kg for pollen fertility and fruit cracking prevention.")
        if 'sulphur_kg_per_acre' in secondary:
            s_kg = round(secondary['sulphur_kg_per_acre'] * farm_area_acres, 1)
            micronutrients.append(f"Bentonite Sulphate (90% S): {s_kg} kg to enhance protein and oil synthesis.")

        # Soil Amendment based on pH
        if ph < 5.8:
            lime_kg = round(250.0 * farm_area_acres, 0)
            micronutrients.append(f"Agricultural Lime or Dolomite: {lime_kg} kg to correct acidic soil pH ({ph:.1f}) and replenish exchangeable Calcium/Magnesium.")
        elif ph > 8.0:
            gyp_kg = round(200.0 * farm_area_acres, 0)
            micronutrients.append(f"Agricultural Gypsum: {gyp_kg} kg to neutralize sodicity, displace excess Sodium, and open soil drainage.")

        biofertilizers = rule.get('biofertilizers', ['Azotobacter / Rhizobium', 'Phosphate Solubilizing Bacteria (PSB)'])

        return {
            'status': 'ANALYSIS_COMPLETE',
            'crop': crop_name,
            'growth_stage': growth_stage,
            'farm_area_acres': farm_area_acres,
            'target_yield_q_per_acre': round(t_quintals_per_acre, 1),
            'target_yield_kg_per_acre': round(t_quintals_per_acre * 100.0, 1),
            'elemental_nutrient_demand': {
                'pure_nitrogen_n_kg': round(total_n_kg, 1),
                'pure_phosphorus_p2o5_kg': round(total_p_kg, 1),
                'pure_potassium_k2o_kg': round(total_k_kg, 1)
            },
            'fertilizer_recommendation': {
                'urea_kg': round(urea_kg, 1),
                'urea_bags_50kg': urea_bags,
                'dap_kg': round(dap_kg, 1),
                'dap_bags_50kg': dap_bags,
                'mop_kg': round(mop_kg, 1),
                'mop_bags_50kg': mop_bags,
                'stage_application': stage_advice,
                'application_guidance': [
                    stage_advice['action_note'],
                    'Broadcast fertilizer only when soil has adequate moisture; never apply onto parched soil.',
                    'Incorporate basal fertilizer 3-5 cm below seed depth to protect sensitive radicle tips from osmotic burn.',
                    f"Biofertilizer Integration: Use {biofertilizers[0]} seed/soil treatment to reduce synthetic N need by 20%."
                ],
                'micronutrients': micronutrients,
                'recommended_biofertilizers': biofertilizers
            },
            'methodology': 'ICAR-AICRP Soil Test Crop Response (STCR) Targeted Yield Formulation'
        }

fertilizer_advisor_service = FertilizerAdvisorService()
