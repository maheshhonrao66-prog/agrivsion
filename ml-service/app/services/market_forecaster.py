"""
AgriVision mandi price outlook.

Works only on real observed prices supplied by the caller (Agmarknet modal prices stored by
the backend). The expected price for the next 14 days is the latest daily median modal
price, with a likely range that widens with the horizon:

    range = price x exp(+/- K x sd1 x h ** A)

where sd1 is the standard deviation of day-to-day log changes in the recent history and h is
days ahead. K and A were tuned on Agmarknet prices (May-Sep 2026, 9 commodities) so the range
holds about 95% of later prices, and checked on Sep-Dec 2026 prices it never saw.

Why not a trend line: a backtest of the earlier OLS straight-line trend on ~1,750 real cases
per horizon (8 commodities, Apr-Dec 2026) found it less accurate than "price stays where it
is" at every horizon and for every commodity (14-day error 7.6% vs 5.5%), with rising/falling
calls right only ~53-56% of the time. Short-run mandi prices behave like a random walk, so this
outlook does not claim a direction.

With fewer than MIN_DAYS distinct dates it refuses to forecast. No prices are generated.
"""

import datetime
import math
from collections import defaultdict
from statistics import median, pstdev
from typing import Any, Dict, List

MIN_DAYS = 8
WINDOW_DAYS = 30   # recent history used for the day-to-day variation
K = 2.2            # band multiplier (tuned for ~95% coverage)
A = 0.25           # band growth with horizon: h ** A (prices partly revert, so slower than sqrt)
MIN_SD1 = 0.005    # floor so a run of identical medians does not give a zero-width range

BACKTEST = {
    'method': 'Rolling-origin backtest on Agmarknet daily median modal prices, 8-9 commodities, Apr-Dec 2026',
    'mape_pct': {'1d': 2.9, '7d': 4.0, '14d': 5.5},
    'range_coverage_pct_out_of_sample': {'1d': 96.1, '7d': 94.7, '14d': 92.9},
    'previous_trend_line_mape_pct': {'1d': 3.8, '7d': 5.5, '14d': 7.6},
}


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
                'error': f'At least {MIN_DAYS} days of observed mandi prices are needed for an outlook; only {len(dates)} available.',
            }

        series = [(d, median(by_date[d])) for d in dates]
        last_date, last_price = series[-1]

        recent = [p for d, p in series if (last_date - d).days < WINDOW_DAYS]
        if len(recent) < MIN_DAYS:
            recent = [p for _, p in series[-MIN_DAYS:]]
        changes = [math.log(b / a) for a, b in zip(recent, recent[1:])]
        sd1 = max(MIN_SD1, pstdev(changes)) if len(changes) > 1 else MIN_SD1

        trajectory = []
        for step in range(1, forecast_days + 1):
            half = K * sd1 * step ** A
            trajectory.append({
                'date': (last_date + datetime.timedelta(days=step)).isoformat(),
                'projected_price': round(last_price, 1),
                'lower_bound': round(last_price * math.exp(-half), 1),
                'upper_bound': round(last_price * math.exp(half), 1),
            })

        end = trajectory[-1]
        # What prices actually did over the last two weeks (observed, not a prediction).
        past = [p for d, p in series if (last_date - d).days >= 14]
        recent_change_pct = round((last_price - past[-1]) / past[-1] * 100.0, 1) if past else None

        return {
            'status': 'ANALYSIS_COMPLETE',
            'available': True,
            'commodity': commodity.strip().title(),
            'current_price_inr_per_quintal': round(last_price, 1),
            'currentModalPrice': round(last_price, 1),
            'last_observation_date': last_date.isoformat(),
            'observed_days': len(series),
            'trend_direction': 'Steady (no reliable trend)',
            'projected_change_pct': 0.0,
            'likely_range_inr_per_quintal': [end['lower_bound'], end['upper_bound']],
            'likely_range_date': end['date'],
            'recent_14d_change_pct': recent_change_pct,
            'observed_history': [{'date': d.isoformat(), 'price': round(p, 1)} for d, p in series],
            'forecast_trajectory': trajectory,
            'model_metrics': {
                'algorithm': 'Latest daily median price with an empirical ~95% range (random-walk outlook)',
                'daily_change_sd_pct': round(sd1 * 100, 2),
                'price_sd_1day_inr': round(last_price * sd1, 1),
                'backtest': BACKTEST,
            },
            'disclaimer': ('Mandi prices do not follow reliable short-term trends: the best estimate is today\'s price, '
                           'and about 19 times in 20 the price stays inside the range shown. Sudden changes in arrivals '
                           'or weather can still move prices outside it.'),
        }


market_forecaster_service = MarketForecasterService()
