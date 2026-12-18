"""
AgriVision Harvest Time Phenological Prediction Service - AgriVision AI v3.0
Calculates crop maturity window, phenological growth stage, and harvest readiness based on double-bounded
Growing Degree Day (GDD) thermal unit accumulation and cultivar phenology curves.
Features uncertainty estimation and explicit operational states.
"""

import os
import json
from datetime import datetime, timedelta
from typing import Dict, Any

class HarvestPredictorService:
    def __init__(self):
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        self.targets_path = os.path.join(base_dir, 'data', 'phenology_gdd_targets.json')
        self.targets: Dict[str, Any] = {}
        self.load_targets()

    def load_targets(self):
        if os.path.exists(self.targets_path):
            with open(self.targets_path, 'r') as f:
                self.targets = json.load(f)
            print(f"[HarvestPredictor] Loaded phenology targets for {len(self.targets.get('crops', {}))} crops.")

    def validate_inputs(self, sowing_date_str: str, temp_c: float):
        if temp_c < -10.0 or temp_c > 55.0:
            return False, f"Invalid temperature: {temp_c}°C. Plausible range is -10°C to 55°C.", None

        try:
            sow_dt = datetime.strptime(sowing_date_str.split('T')[0], '%Y-%m-%d')
        except Exception:
            return False, f"Invalid sowing date format '{sowing_date_str}'. Expected YYYY-MM-DD.", None

        now = datetime.now()
        if sow_dt > now + timedelta(days=14):
            return False, f"Sowing date {sowing_date_str} is set more than 14 days in the future.", None
        if sow_dt < now - timedelta(days=365 * 3):
            return False, f"Sowing date {sowing_date_str} is more than 3 years in the past.", None

        return True, "Valid", sow_dt

    def predict(self, crop_name: str, crop_variety: str, sowing_date: str,
                current_temp_c: float, seven_day_gdd_rate: float,
                accumulated_gdd_to_date: float = None,
                observed_daily_temps=None, forecast_daily_temps=None) -> Dict[str, Any]:

        # 1. Input Sanity Checks
        is_valid, err_msg, sow_dt = self.validate_inputs(sowing_date, current_temp_c)
        if not is_valid:
            return {
                'status': 'UNSUPPORTED_INPUT',
                'error': err_msg
            }

        crop_clean = crop_name.lower().strip()
        crops_dict = self.targets.get('crops', {})
        crop_specific = crop_clean in crops_dict
        crop_config = crops_dict.get(crop_clean, self.targets.get('default_crop', {}))

        base_temp = crop_config.get('base_temp_c', 10.0)
        cutoff_temp = crop_config.get('cutoff_temp_c', 35.0)
        stages = crop_config.get('stages', {})
        base_target_gdd = stages.get(
            'physiological_maturity', 
            stages.get('harvest_commencement', stages.get('harvest_maturity', stages.get('berry_ripening', 1800)))
        )

        # Cultivar duration modifier
        variety_clean = (crop_variety or '').lower()
        if any(w in variety_clean for w in ['early', 'short', 'quick']):
            duration_mult = 0.90
        elif any(w in variety_clean for w in ['late', 'long']):
            duration_mult = 1.10
        elif any(w in variety_clean for w in ['hybrid', 'high-yield']):
            duration_mult = 0.95
        else:
            duration_mult = 1.0

        target_gdd = round(base_target_gdd * duration_mult, 1)

        now_dt = datetime.now()
        days_elapsed = max(0, (now_dt - sow_dt).days)

        def day_gdd(t):
            # Double-bounded averaging method with the crop's own base and cutoff temperatures.
            hi = min(cutoff_temp, max(base_temp, t['tmax']))
            lo = min(cutoff_temp, max(base_temp, t['tmin']))
            return max(0.0, (hi + lo) / 2.0 - base_temp)

        if observed_daily_temps:
            accumulated_gdd_to_date = sum(day_gdd(t) for t in observed_daily_temps)
        if forecast_daily_temps:
            seven_day_gdd_rate = sum(day_gdd(t) for t in forecast_daily_temps) / len(forecast_daily_temps) * 7.0

        # 2. Double-bounded GDD thermal accumulation:
        # Daily GDD = max(0, min(T_eff, T_cutoff) - T_base)
        t_effective = min(cutoff_temp, max(base_temp, current_temp_c))
        instant_daily_gdd = max(2.0, t_effective - base_temp)

        # Blend with 7-day weather trend
        weather_daily_gdd = max(3.0, seven_day_gdd_rate / 7.0)
        daily_gdd_rate = round(float(0.40 * instant_daily_gdd + 0.60 * weather_daily_gdd), 2)

        if accumulated_gdd_to_date is not None:
            # Observed thermal time since sowing (from daily weather history).
            accumulated_gdd = round(float(accumulated_gdd_to_date), 1)
            gdd_method = 'observed daily max/min temperatures since sowing'
            # Remaining days use the forecast rate only.
            daily_gdd_rate = round(float(weather_daily_gdd), 2)
        else:
            accumulated_gdd = round(days_elapsed * daily_gdd_rate, 1)
            gdd_method = 'approximated: days since sowing x current GDD rate (no weather history available)'
        remaining_gdd = max(0.0, target_gdd - accumulated_gdd)
        remaining_days = int(round(remaining_gdd / max(1.0, daily_gdd_rate)))

        estimated_harvest_dt = now_dt + timedelta(days=remaining_days)
        estimated_harvest_date_str = estimated_harvest_dt.strftime('%Y-%m-%d')

        # 3. Dynamic uncertainty window based on thermal fluctuation
        # If daily GDD rate differs from historical average by >20%, widen window
        variance_factor = abs(instant_daily_gdd - weather_daily_gdd) / max(1.0, daily_gdd_rate)
        window_half_days = max(3, min(8, int(round(4 + variance_factor * 4))))
        if accumulated_gdd_to_date is None:
            window_half_days += 7  # much less certain without observed thermal history
        if not crop_specific:
            window_half_days += 5

        window_start = (estimated_harvest_dt - timedelta(days=window_half_days)).strftime('%Y-%m-%d')
        window_end = (estimated_harvest_dt + timedelta(days=window_half_days)).strftime('%Y-%m-%d')

        # Thermal bias indicator
        if instant_daily_gdd > weather_daily_gdd * 1.15:
            thermal_bias = "Accelerating (Warmer than seasonal baseline; early maturity likely)"
        elif instant_daily_gdd < weather_daily_gdd * 0.85:
            thermal_bias = "Decelerating (Cooler than seasonal baseline; delayed dry-down likely)"
        else:
            thermal_bias = "Nominal (Within normal seasonal thermal variance)"

        # 4. Phenological stage determination
        current_stage = "Emergence / Seedling"
        for stage_name, gdd_threshold in sorted(stages.items(), key=lambda x: x[1]):
            adjusted_thresh = gdd_threshold * duration_mult
            if accumulated_gdd >= adjusted_thresh:
                current_stage = stage_name.replace('_', ' ').capitalize()

        maturity_pct = min(100.0, round((accumulated_gdd / target_gdd) * 100, 1))

        # Agronomic field recommendations
        field_notes = []
        if maturity_pct < 30.0:
            field_notes.append("Active vegetative development: maintain optimum root-zone moisture and suppress inter-row weeds.")
        elif maturity_pct < 65.0:
            field_notes.append("Reproductive & flowering transition: prevent moisture stress; halt insecticide sprays during peak morning pollination.")
        elif maturity_pct < 88.0:
            field_notes.append("Grain/Fruit bulking: apply targeted potassium to enhance specific gravity, fruit size, and shelf life.")
        elif maturity_pct < 100.0:
            field_notes.append("Physiological maturity near: taper irrigation 7-10 days before harvest to facilitate dry-down.")
        else:
            field_notes.append("Physiological maturity achieved: mobilize harvest labor and equipment immediately.")

        return {
            'status': 'ANALYSIS_COMPLETE',
            'crop': crop_name,
            'crop_variety': crop_variety or 'Standard Regional Cultivar',
            'sowing_date': sowing_date,
            'days_in_field': days_elapsed,
            'current_stage': current_stage,
            'maturity_percentage': maturity_pct,
            'base_temp_c': base_temp,
            'cutoff_temp_c': cutoff_temp,
            'accumulated_gdd': accumulated_gdd,
            'target_gdd': target_gdd,
            'daily_gdd_rate': daily_gdd_rate,
            'remaining_days': remaining_days,
            'estimated_harvest_date': estimated_harvest_date_str,
            'maturity_window': {
                'start_date': window_start,
                'end_date': window_end,
                'window_days': window_half_days * 2
            },
            'maturity_window_days': window_half_days * 2,
            'thermal_trend_bias': thermal_bias,
            'prediction_uncertainty_days': window_half_days,
            'field_recommendations': field_notes,
            'methodology': 'Growing Degree Day (GDD) thermal-time model',
            'gdd_method': gdd_method,
            'phenology_source': 'crop-specific GDD targets' if crop_specific else f"generic default targets ('{crop_name}' not in phenology table)"
        }

harvest_predictor_service = HarvestPredictorService()
