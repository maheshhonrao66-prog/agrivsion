"""
AgriVision mandi price trend estimator.

Works only on real observed prices supplied by the caller (e.g. Agmarknet modal prices
stored by the backend). It fits an ordinary-least-squares linear trend to the daily median
modal price and projects it forward with a band of +/- 1.96 x residual standard deviation
(widening with the horizon). With fewer than MIN_DAYS distinct dates it refuses to forecast.

No prices are generated or simulated.
"""

import datetime
import math
from collections import defaultdict
from statistics import median
from typing import Any, Dict, List

MIN_DAYS = 8


class MarketForecasterService:
    def forecast(self, commodity: str, observations: List[Dict[str, Any]], forecast_days: int = 14) -> Dict[str, Any]:
        if not commodity or not commodity.strip():
            return {'status': 'UNSUPPORTED_INPUT', 'available': False, 'error': 'Commodity name is required.'}

        by_date = defaultdict(list)
        for o in observations or []:
            try:
                d = datetime.date.fromisoformat(str(o['date'])[:10])
                p = float(o['price'])
            except (KeyError, TypeError, ValueError):
                continue
            if p > 0:
                by_date[d].append(p)

        dates = sorted(by_date)
        if len(dates) < MIN_DAYS:
            return {
                'status': 'INSUFFICIENT_DATA',
                'available': False,
                'commodity': commodity.strip().title(),
                'observed_days': len(dates),
                'error': f'At least {MIN_DAYS} days of observed mandi prices are needed for a trend; only {len(dates)} available.',
            }

        series = [(d, median(by_date[d])) for d in dates]
        t0 = dates[0]
        xs = [(d - t0).days for d, _ in series]
        ys = [p for _, p in series]
        n = len(xs)
        mx, my = sum(xs) / n, sum(ys) / n
        sxx = sum((x - mx) ** 2 for x in xs) or 1.0
        slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx
        intercept = my - slope * mx
        residuals = [y - (intercept + slope * x) for x, y in zip(xs, ys)]
        resid_sd = math.sqrt(sum(r * r for r in residuals) / max(1, n - 2))

        last_date, last_price = series[-1]
        last_x = xs[-1]
        trajectory = []
        for step in range(1, forecast_days + 1):
            x = last_x + step
            proj = intercept + slope * x
            # Prediction band for a new observation at x.
            se = resid_sd * math.sqrt(1 + 1 / n + (x - mx) ** 2 / sxx)
            trajectory.append({
                'date': (last_date + datetime.timedelta(days=step)).isoformat(),
                'projected_price': round(max(0.0, proj), 1),
                'lower_bound': round(max(0.0, proj - 1.96 * se), 1),
                'upper_bound': round(proj + 1.96 * se, 1),
            })

        end_price = trajectory[-1]['projected_price']
        change_pct = round((end_price - last_price) / last_price * 100.0, 2) if last_price else 0.0
        band_pct = round(1.96 * resid_sd / last_price * 100.0, 1) if last_price else None
        if band_pct is not None and abs(change_pct) < band_pct:
            direction = 'No clear trend (change is within normal price variation)'
        elif change_pct > 0:
            direction = f'Rising (+{change_pct}%)'
        else:
            direction = f'Falling ({change_pct}%)'

        return {
            'status': 'ANALYSIS_COMPLETE',
            'available': True,
            'commodity': commodity.strip().title(),
            'current_price_inr_per_quintal': round(last_price, 1),
            'currentModalPrice': round(last_price, 1),
            'last_observation_date': last_date.isoformat(),
            'observed_days': n,
            'trend_direction': direction,
            'projected_change_pct': change_pct,
            'observed_history': [{'date': d.isoformat(), 'price': round(p, 1)} for d, p in series],
            'forecast_trajectory': trajectory,
            'model_metrics': {
                'algorithm': 'OLS linear trend on daily median modal price, 95% prediction band',
                'residual_sd_inr': round(resid_sd, 1),
            },
            'disclaimer': 'Simple statistical trend from recent observed prices; mandi prices can change sharply with arrivals and weather.',
        }


market_forecaster_service = MarketForecasterService()
