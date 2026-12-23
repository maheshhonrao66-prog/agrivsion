/**
 * Forward-looking profit & loss for a farmer, built on the live 14-day mandi price outlook.
 *
 * Method: Monte Carlo simulation. For each possible selling day (today .. +14 days) it draws
 * SIMULATIONS futures. In each, the price comes from that day's forecast and its 95% prediction
 * band (converted to a standard deviation), and the yield from the farmer's expected yield with
 * the uncertainty they choose. Profit = price x yield - total cost. From these futures it
 * reports the expected profit, the chance of a loss and the 10th-90th percentile range.
 *
 * Deterministic: a seeded generator gives the same answer for the same inputs.
 * Nothing is invented: without a live price outlook for the crop it returns available=false.
 */
const db = require('../db');
const marketService = require('./marketService');

const SIMULATIONS = 4000;
const Z95 = 1.959964;

/** Small seeded PRNG (mulberry32) so results are reproducible. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal via Box-Muller. */
function normal(rand) {
  let u = 0;
  while (u === 0) u = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

function hashSeed(parts) {
  let h = 2166136261;
  for (const ch of parts.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))];
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

class ProfitOutlookService {
  /** The farm's state, to prefer state-level mandi prices. */
  async farmState(farmId) {
    if (!farmId) return null;
    const r = await db.query('SELECT state FROM farm_locations WHERE farm_id = $1', [farmId]);
    return r.rows[0]?.state || null;
  }

  /**
   * @param {object} p
   * @param {string} p.cropName
   * @param {number} p.totalCost       INR
   * @param {number} p.yieldKg         expected total yield
   * @param {number} [p.yieldUncertaintyPct=15]  +/- % (one standard deviation) the farmer chooses
   * @param {string} [p.farmId]        to prefer the farm's state prices
   */
  async outlook({ cropName, totalCost, yieldKg, yieldUncertaintyPct = 15, farmId = null }) {
    if (!cropName) {
      return { available: false, reason: 'Choose the crop you will sell to see the price outlook.' };
    }
    const cost = Number(totalCost) || 0;
    const yKg = Number(yieldKg);
    const yieldSdPct = Math.min(60, Math.max(0, Number(yieldUncertaintyPct) || 0));

    // Prefer the farm's state when its prices are already stored for 8+ days; otherwise all-India
    // (state history is not downloaded here, to keep the answer quick).
    const state = await this.farmState(farmId);
    let forecast = null;
    if (state) {
      const resolved = await marketService.resolveCommodity(cropName);
      const stateDays = (await marketService.dailySeries(resolved, state)).length;
      if (stateDays >= 8) forecast = await marketService.getCommodityForecast(cropName, state);
    }
    if (!forecast?.available) forecast = await marketService.getCommodityForecast(cropName);
    if (!forecast?.available) {
      return {
        available: false,
        status: forecast?.status || 'DATA_UNAVAILABLE',
        preparing: Boolean(forecast?.preparing),
        reason: forecast?.error || `No live price outlook is available for ${cropName}.`,
      };
    }

    // Price path in INR/kg: today = latest daily median, then the 14-day projection.
    // Today's spread: one day's typical price move (older ML versions sent residual_sd_inr).
    const residSd = Number(forecast.model_metrics?.price_sd_1day_inr ?? forecast.model_metrics?.residual_sd_inr) || 0;
    const days = [{
      day: 0,
      date: forecast.last_observation_date,
      mean: forecast.current_price_inr_per_quintal / 100,
      sd: residSd / 100,
    }];
    for (const [i, t] of (forecast.forecast_trajectory || []).entries()) {
      days.push({
        day: i + 1,
        date: t.date,
        mean: t.projected_price / 100,
        sd: Math.max(0, (t.upper_bound - t.lower_bound) / (2 * Z95)) / 100,
      });
    }

    const rand = rng(hashSeed([forecast.commodity, forecast.last_observation_date, cost, yKg, yieldSdPct]));
    const breakEvenPrice = yKg > 0 ? cost / yKg : null;

    const byDay = days.map((d) => {
      const profits = new Float64Array(SIMULATIONS);
      let losses = 0;
      let belowBreakEven = 0;
      let sum = 0;
      for (let i = 0; i < SIMULATIONS; i++) {
        const price = Math.max(0.01, d.mean + d.sd * normal(rand));
        const y = Math.max(0, yKg * (1 + (yieldSdPct / 100) * normal(rand)));
        const p = price * y - cost;
        profits[i] = p;
        sum += p;
        if (p < 0) losses++;
        if (breakEvenPrice != null && price < breakEvenPrice) belowBreakEven++;
      }
      const sorted = Array.from(profits).sort((a, b) => a - b);
      return {
        day: d.day,
        date: d.date,
        market_price_per_kg: round(d.mean, 2),
        price_range_per_kg: [round(Math.max(0, d.mean - Z95 * d.sd), 2), round(d.mean + Z95 * d.sd, 2)],
        expected_profit: round(sum / SIMULATIONS),
        profit_p10: round(quantile(sorted, 0.1)),
        profit_p50: round(quantile(sorted, 0.5)),
        profit_p90: round(quantile(sorted, 0.9)),
        loss_probability_pct: round((losses / SIMULATIONS) * 100, 1),
        price_below_break_even_pct: breakEvenPrice != null ? round((belowBreakEven / SIMULATIONS) * 100, 1) : null,
        _sorted: sorted,
      };
    });

    const today = byDay[0];
    const last = byDay[byDay.length - 1];
    const best = byDay.reduce((a, b) => (b.expected_profit > a.expected_profit ? b : a), today);
    const gain = best.expected_profit - today.expected_profit;
    const drop = today.expected_profit - last.expected_profit;
    // A change counts only when it is larger than a tenth of the outlook's own spread.
    const noise = (today.profit_p90 - today.profit_p10) / 2;
    const inr = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`;
    let advice;
    if (best.day === 0 && drop > 0.1 * noise) {
      advice = `Prices are projected to fall: selling sooner is better. Waiting until ${last.date} would lower expected profit by about ${inr(drop)}.`;
    } else if (best.day === 0 || gain < 0.1 * noise) {
      advice = `Selling now is about as good as waiting: the outlook shows no reliable gain over the next ${days.length - 1} days.`;
    } else {
      advice = `Prices are projected to be higher around ${best.date} (day ${best.day}): expected profit about ${inr(gain)} more than selling today, `
        + `if you can store the produce safely. Storage losses and costs are not included.`;
    }
    if (today.expected_profit < 0 && best.expected_profit < 0) {
      advice = 'At current costs and yield, every selling day in the outlook shows an expected loss. Check costs, yield and the price you can get locally.';
    }

    // Profit distribution for the best day (20 bins) for a histogram.
    const s = best._sorted;
    const lo = s[0];
    const hi = s[s.length - 1];
    const bins = 20;
    const width = (hi - lo) / bins || 1;
    const histogram = Array.from({ length: bins }, (_, i) => ({ from: round(lo + i * width), to: round(lo + (i + 1) * width), count: 0 }));
    for (const v of s) histogram[Math.min(bins - 1, Math.floor((v - lo) / width))].count++;

    for (const d of byDay) delete d._sorted;

    return {
      available: true,
      commodity: forecast.commodity,
      price_scope: forecast.scope || 'All India',
      price_basis: 'Daily median modal price across reporting APMC mandis (Agmarknet, live)',
      price_data_days: forecast.observed_days || forecast.distinct_days,
      market_trend: forecast.trend_direction,
      break_even_price_per_kg: breakEvenPrice != null ? round(breakEvenPrice, 2) : null,
      sell_today: today,
      best_day: best,
      by_day: byDay,
      advice,
      profit_histogram_best_day: histogram,
      assumptions: {
        simulations_per_day: SIMULATIONS,
        yield_uncertainty_pct: yieldSdPct,
        total_cost: cost,
        expected_yield_kg: yKg,
      },
      method: 'Monte Carlo simulation: price from the 14-day trend forecast and its 95% band, yield from your estimate ± your chosen uncertainty; profit = price × yield − cost.',
      limits: [
        'Mandi modal prices; the price you get at the farm gate may be lower after transport and commission.',
        'The outlook is a short-term statistical trend (14 days); it cannot foresee sudden shocks such as weather or policy changes.',
        'Storage costs and losses while waiting to sell are not included.',
      ],
    };
  }
}

module.exports = new ProfitOutlookService();
