const farmContextService = require('./farmContextService');
const weatherService = require('./weatherService');
const marketService = require('./marketService');
const db = require('../db');

/**
 * Daily farm copilot. Builds recommendations only from recorded farm data, live weather,
 * and stored model outputs. Every item names its source; no figure is invented.
 *
 * type: 'calculated_action' (deterministic rule on observed data), 'observation' (a reading),
 *       'prediction' (a stored model output).
 */
const SPRAY_WIND_LIMIT_KMH = 15;
const SPRAY_RAIN_PROB_LIMIT = 40;
// DB drivers may return Date objects or strings; always show YYYY-MM-DD.
const isoDay = (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? String(v).slice(0, 10) : d.toLocaleDateString('en-CA'); };

class DecisionEngine {
  async getDailyFarmCopilot(farmId, userId) {
    const context = await farmContextService.getFullFarmContext(farmId, userId);
    const weather = await weatherService.getWeatherForFarm(farmId);
    const weatherOk = weather.status === 'ANALYSIS_COMPLETE';
    const activeCrop = context.activeCrop;

    const q = (sql) => db.query(sql, [farmId]).then((r) => r.rows).catch(() => []);
    const [recentDiseases, recentYields, recentHarvests, pendingTasks, recentPests] = await Promise.all([
      q('SELECT * FROM disease_scans WHERE farm_id = $1 ORDER BY created_at DESC LIMIT 3'),
      q('SELECT * FROM yield_predictions WHERE farm_id = $1 ORDER BY created_at DESC LIMIT 1'),
      q('SELECT * FROM harvest_predictions WHERE farm_id = $1 ORDER BY created_at DESC LIMIT 1'),
      q("SELECT * FROM farming_tasks WHERE farm_id = $1 AND status = 'pending' ORDER BY due_date ASC LIMIT 5"),
      q("SELECT * FROM pest_scans WHERE farm_id = $1 AND created_at >= CURRENT_TIMESTAMP - INTERVAL '14 days' ORDER BY created_at DESC LIMIT 1"),
    ]);

    const recommendations = [];
    const today = weatherOk ? weather.dailyForecast[0] : null;

    // 1. Irrigation and spraying from live weather
    if (weatherOk && today) {
      const rainProb = today.rainProbPct ?? 0;
      const rainMm = today.rainfallMm ?? 0;
      const et0 = today.et0Mm;
      const wind = weather.current.windSpeedKmh;

      if (rainProb >= 60 || rainMm > 5) {
        recommendations.push({
          id: 'rec-irrigation-delay',
          type: 'calculated_action',
          priority: 'high',
          category: 'irrigation',
          title: 'Consider skipping irrigation today',
          action: `Forecast for today: ${rainProb}% chance of rain, ${rainMm} mm expected. Check soil moisture before irrigating to avoid waterlogging.`,
          actionLink: '/calendar',
          evidence: {
            source: weather.source,
            rule: 'Skip irrigation when rain probability >= 60% or forecast rain > 5 mm',
            freshness: weather.timestamp,
            factors: [`Rain probability: ${rainProb}%`, `Forecast rain: ${rainMm} mm`, `Soil type: ${context.soilType}`],
          },
        });
      } else if (et0 != null && et0 > 4.5 && context.irrigationType !== 'Rainfed') {
        recommendations.push({
          id: 'rec-irrigation-schedule',
          type: 'calculated_action',
          priority: 'medium',
          category: 'irrigation',
          title: `High evaporative demand today (ET0 ${et0} mm)`,
          action: `Reference evapotranspiration is ${et0} mm/day with little rain forecast. Irrigate early morning or evening with your ${context.irrigationType} system; actual crop need = ET0 x crop coefficient for its stage.`,
          actionLink: '/calendar',
          evidence: {
            source: weather.source,
            rule: 'FAO-56: crop water need = ET0 x Kc',
            freshness: weather.timestamp,
            factors: [`ET0: ${et0} mm/day`, `Temperature: ${weather.current.temperatureC}°C`, `Humidity: ${weather.current.humidityPct}%`],
          },
        });
      }

      if (wind > SPRAY_WIND_LIMIT_KMH || rainProb > SPRAY_RAIN_PROB_LIMIT) {
        recommendations.push({
          id: 'rec-spray-warning',
          type: 'observation',
          priority: 'high',
          category: 'pest_disease',
          title: 'Not a good time for spraying',
          action: `Wind ${wind} km/h (limit ${SPRAY_WIND_LIMIT_KMH} km/h) and ${rainProb}% rain chance (limit ${SPRAY_RAIN_PROB_LIMIT}%). Spraying now risks drift or wash-off.`,
          evidence: {
            source: weather.source,
            rule: `Spray only when wind < ${SPRAY_WIND_LIMIT_KMH} km/h and rain probability < ${SPRAY_RAIN_PROB_LIMIT}%`,
            freshness: weather.timestamp,
            factors: [`Wind: ${wind} km/h`, `Wind direction: ${weather.current.windDirectionDeg ?? 'n/a'}°`, `Rain probability: ${rainProb}%`],
          },
        });
      }

      const alert = weather.agronomicAdvisory?.thermalAlerts;
      if (alert && (alert.peakTempC >= 38 || alert.lowestTempC <= 8)) {
        recommendations.push({
          id: 'rec-thermal',
          type: 'observation',
          priority: 'high',
          category: 'weather',
          title: alert.peakTempC >= 38 ? `Heat stress risk (${alert.peakTempC}°C)` : `Cold risk (${alert.lowestTempC}°C)`,
          action: alert.advice,
          evidence: { source: weather.source, rule: '7-day max >= 38°C or min <= 8°C', freshness: weather.timestamp, factors: [`Peak: ${alert.peakTempC}°C`, `Low: ${alert.lowestTempC}°C`] },
        });
      }
    }

    // 2. Most recent disease scan
    const topDisease = recentDiseases[0];
    if (topDisease && topDisease.detected_disease && !topDisease.detected_disease.toLowerCase().includes('healthy')) {
      const name = topDisease.detected_disease.replace(/___/g, ' - ').replace(/_/g, ' ');
      recommendations.push({
        id: `rec-disease-${topDisease.id}`,
        type: 'prediction',
        priority: topDisease.severity_level === 'Severe' || topDisease.severity_level === 'Critical' ? 'urgent' : 'high',
        category: 'pest_disease',
        title: `Follow up on ${name}`,
        action: `A leaf scan on ${isoDay(topDisease.created_at)} was classified as ${name} (${Math.round(topDisease.confidence * 100)}% model confidence). Inspect nearby plants and confirm with your local KVK before treating.`,
        actionLink: '/crop-health/scan',
        evidence: {
          source: `Leaf disease classifier (${topDisease.model_version || 'version not recorded'})`,
          rule: 'Most recent non-healthy disease scan',
          freshness: topDisease.created_at,
          confidence: topDisease.confidence,
          factors: [`Severity: ${topDisease.severity_level ?? 'n/a'}`, `Estimated lesion area: ${topDisease.affected_area_pct ?? 'n/a'}%`],
        },
      });
    }

    // 2b. Insect identified from a photo in the last 14 days
    const topPest = recentPests[0];
    if (topPest && topPest.dominant_pest) {
      let etl = null;
      try { etl = JSON.parse(topPest.ipm_measures_json || '{}').etl_threshold || null; } catch { etl = null; }
      recommendations.push({
        id: `rec-pest-${topPest.id}`,
        type: 'prediction',
        priority: 'high',
        category: 'pest_disease',
        title: `Check field counts for ${topPest.dominant_pest}`,
        action: `A photo on ${isoDay(topPest.created_at)} was identified as ${topPest.dominant_pest}`
          + `${topPest.likely_species ? ` (likely ${topPest.likely_species})` : ''}`
          + `${topPest.confidence != null ? ` with ${Math.round(topPest.confidence * 100)}% model confidence` : ''}. `
          + 'Scout 10-20 plants and compare with the economic threshold before any spray.',
        actionLink: '/crop-health/pest',
        evidence: {
          source: `Insect pest classifier (${topPest.model_version || 'version not recorded'})`,
          rule: 'Pest identified from a photo in the last 14 days',
          freshness: topPest.created_at,
          confidence: topPest.confidence,
          factors: etl ? [`Economic threshold: ${etl}`] : [],
        },
      });
    }

    // 3. Stage-based reminders for the active crop
    if (activeCrop) {
      const stage = activeCrop.growthStage;
      const dss = activeCrop.daysSinceSowing;
      if (stage === 'Vegetative' && dss >= 20 && dss <= 35) {
        recommendations.push({
          id: 'rec-fert-split-veg',
          type: 'calculated_action',
          priority: 'medium',
          category: 'fertilizer',
          title: `Nitrogen top-dressing window: ${activeCrop.cropName}`,
          action: `Day ${dss} after sowing, vegetative stage. This is the usual window for the first nitrogen split. Use the Fertilizer Advisor for a dose based on your soil test.`,
          actionLink: '/crop-intelligence/fertilizer',
          evidence: {
            source: 'General split-application practice',
            rule: 'First N top-dressing around 20-35 days after sowing (crop-dependent)',
            freshness: new Date().toISOString(),
            factors: [`Crop: ${activeCrop.cropName}`, `Days since sowing: ${dss}`],
          },
        });
      } else if (stage === 'Maturity') {
        recommendations.push({
          id: 'rec-harvest-prep',
          type: 'observation',
          priority: 'high',
          category: 'harvest',
          title: `Prepare for harvest: ${activeCrop.cropName}`,
          action: 'Crop recorded at maturity stage. Plan labour and storage, and stop irrigation in time for your crop.',
          actionLink: '/production/harvest',
          evidence: { source: 'Your crop cycle record', rule: 'Growth stage = Maturity', freshness: new Date().toISOString(), factors: [`Days in field: ${dss}`] },
        });
      }
    }

    // 4. Stored harvest prediction
    const hp = recentHarvests[0];
    if (hp) {
      recommendations.push({
        id: `rec-harvest-model-${hp.id}`,
        type: 'prediction',
        priority: 'medium',
        category: 'harvest',
        title: `Estimated harvest around ${hp.estimated_harvest_date}`,
        action: `The growing-degree-day model estimated harvest around ${hp.estimated_harvest_date} (window ${hp.maturity_window_days} days). Re-run it as the season progresses.`,
        actionLink: '/production/harvest',
        evidence: {
          source: 'GDD phenology model',
          rule: 'Accumulated GDD vs crop target',
          freshness: hp.created_at,
          factors: [`Accumulated: ${hp.accumulated_gdd} GDD`, `Target: ${hp.target_gdd} GDD`],
        },
      });
    }

    // 5. Stored yield prediction
    const yp = recentYields[0];
    if (yp) {
      const v = Math.round(yp.predicted_yield_kg_per_acre);
      const range = yp.lower_bound != null && yp.upper_bound != null && yp.lower_bound !== yp.upper_bound
        ? ` (range ${Math.round(yp.lower_bound)}-${Math.round(yp.upper_bound)} kg/acre)` : '';
      recommendations.push({
        id: `rec-yield-model-${yp.id}`,
        type: 'prediction',
        priority: 'low',
        category: 'yield',
        title: `Last yield estimate: ${v} kg/acre`,
        action: `The yield model estimated ${v} kg/acre${range} on ${String(yp.created_at).slice(0, 10)}.`,
        actionLink: '/production/yield',
        evidence: {
          source: `Yield model ${yp.model_version || ''}`.trim(),
          rule: 'Most recent stored yield prediction',
          freshness: yp.created_at,
          factors: yp.r2_score != null ? [`Model holdout R²: ${yp.r2_score}`] : [],
        },
      });
    }

    // 6. Latest mandi price for the active crop (only real observations)
    if (activeCrop) {
      // Typical price (median of all reporting mandis), not one mandi's figure.
      const sum = await marketService.priceSummary(activeCrop.cropName, context.location?.state || null, 3).catch(() => null);
      if (sum) {
        const near = sum.local[0];
        recommendations.push({
          id: 'rec-market-rate',
          type: 'observation',
          priority: 'low',
          category: 'market',
          title: `${sum.commodity}: ₹${sum.median.toLocaleString('en-IN')}/quintal typical mandi price`,
          action: `Median of ${sum.mandis} mandis on ${sum.date}; most were between ₹${sum.p10} and ₹${sum.p90}.`
            + (near ? ` In ${context.location?.state}: ${near.market_mandi} (${near.district}) ₹${near.modal_price} on ${String(near.day).slice(0, 10)}.` : ''),
          actionLink: '/market/prices',
          evidence: {
            source: 'Agmarknet (data.gov.in)',
            rule: 'Median modal price across reporting mandis on the latest day',
            freshness: sum.date,
            factors: [`Median: ₹${sum.median}`, `10th-90th percentile: ₹${sum.p10}-₹${sum.p90}`, `Mandis: ${sum.mandis}`],
          },
        });
      }
    }

    // 7. Next pending task
    const topTask = pendingTasks[0];
    if (topTask) {
      recommendations.push({
        id: `rec-task-${topTask.id}`,
        type: 'calculated_action',
        priority: topTask.priority === 'urgent' ? 'urgent' : 'medium',
        category: topTask.category || 'general',
        title: `Next task: ${topTask.title}`,
        action: topTask.description || `Due ${topTask.due_date}.`,
        actionLink: '/calendar',
        evidence: {
          source: 'Your task calendar',
          rule: 'Earliest pending task',
          freshness: topTask.due_date,
          factors: [`Due: ${topTask.due_date}`, `Priority: ${topTask.priority}`],
        },
      });
    }

    // 8. Onboarding gaps
    if (!context.soil) {
      recommendations.push({
        id: 'rec-missing-soil',
        type: 'calculated_action',
        priority: 'high',
        category: 'soil',
        title: 'Add a soil test',
        action: 'No soil test is recorded. Add pH, N, P and K (from a Soil Health Card or lab report) to enable crop and fertilizer recommendations.',
        actionLink: '/farms',
        evidence: { source: 'Farm profile', rule: 'Soil test required', freshness: new Date().toISOString(), factors: ['Missing: pH, N, P, K'] },
      });
    }
    if (!activeCrop) {
      recommendations.push({
        id: 'rec-missing-crop',
        type: 'calculated_action',
        priority: 'high',
        category: 'crop',
        title: 'Add your current crop',
        action: 'No active crop cycle is recorded. Add the crop, sowing date and area to enable yield and harvest estimates.',
        actionLink: '/farms',
        evidence: { source: 'Farm profile', rule: 'Active crop cycle required', freshness: new Date().toISOString(), factors: ['Missing: active crop cycle'] },
      });
    }

    const weight = { urgent: 4, high: 3, medium: 2, low: 1 };
    recommendations.sort((a, b) => (weight[b.priority] || 0) - (weight[a.priority] || 0));

    return {
      farmId,
      farmName: context.farmName,
      generatedAt: new Date().toISOString(),
      weatherSummary: weatherOk ? {
        tempC: weather.current.temperatureC,
        condition: weather.current.condition,
        humidityPct: weather.current.humidityPct,
        windKmh: weather.current.windSpeedKmh,
      } : { available: false, message: weather.message || 'Live weather unavailable' },
      activeCropSummary: activeCrop ? {
        cropName: activeCrop.cropName,
        variety: activeCrop.cropVariety,
        growthStage: activeCrop.growthStage,
        daysSinceSowing: activeCrop.daysSinceSowing,
      } : null,
      contextCompleteness: context.contextCompleteness,
      recommendationsCount: recommendations.length,
      recommendations,
    };
  }
}

module.exports = new DecisionEngine();
