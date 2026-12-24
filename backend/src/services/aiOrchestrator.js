const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const ml = require('./mlClient');
const farmContextService = require('./farmContextService');
const weatherService = require('./weatherService');
const ragKnowledgeService = require('./ragKnowledgeService');

/**
 * AI Orchestrator: the only layer that talks to the ML service.
 *
 * Rules:
 *  - Inputs come from the request or from recorded farm data / live weather. Nothing is defaulted.
 *    Missing inputs produce status 'insufficient_data' with the list of missing fields.
 *  - The ML operational status is passed through (success / unsupported_input / insufficient_data /
 *    low_confidence / service_unavailable). Results are persisted only on success.
 *  - Every result carries an `evidence` object describing which inputs were used and where they came from.
 */

const present = (v) => v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && Number.isNaN(v));
const num = (v) => (present(v) ? Number(v) : undefined);

function missingOf(obj) {
  return Object.entries(obj).filter(([, v]) => !present(v)).map(([k]) => k);
}

function failure(mlResult, fallbackMessage) {
  const status = ml.mapStatus(mlResult?.status);
  return {
    status,
    operationalState: mlResult?.status || 'MODEL_UNAVAILABLE',
    message: mlResult?.error || fallbackMessage,
    ...(mlResult?.missing_fields ? { missing_fields: mlResult.missing_fields } : {}),
    ...(mlResult?.out_of_range_fields ? { out_of_range_fields: mlResult.out_of_range_fields } : {}),
    ...(mlResult?.training_ranges ? { training_ranges: mlResult.training_ranges } : {}),
    ...(mlResult?.fields ? { fields: mlResult.fields } : {}),
    ...(mlResult?.top_candidates ? { top_candidates: mlResult.top_candidates } : {}),
  };
}

// Nutrient content (fraction of product mass) used to convert recorded fertilizer
// applications into applied N, P2O5 and K2O.
const FERTILIZER_GRADES = [
  { match: /urea/i, n: 0.46, p: 0, k: 0 },
  { match: /\bdap\b|di-?ammonium/i, n: 0.18, p: 0.46, k: 0 },
  { match: /\bmop\b|muriate|potash|potassium chloride/i, n: 0, p: 0, k: 0.60 },
  { match: /\bssp\b|single super/i, n: 0, p: 0.16, k: 0 },
  { match: /\bcan\b|calcium ammonium nitrate/i, n: 0.26, p: 0, k: 0 },
  { match: /ammonium sulphate|ammonium sulfate/i, n: 0.21, p: 0, k: 0 },
  { match: /\bsop\b|sulphate of potash|potassium sulphate/i, n: 0, p: 0, k: 0.50 },
];

function nutrientFractions(fertilizerType) {
  const ratio = String(fertilizerType).match(/(\d{1,2})\s*[:\-]\s*(\d{1,2})\s*[:\-]\s*(\d{1,2})/);
  if (ratio) return { n: ratio[1] / 100, p: ratio[2] / 100, k: ratio[3] / 100 };
  return FERTILIZER_GRADES.find((g) => g.match.test(fertilizerType)) || null;
}

class AiOrchestrator {
  async logPrediction(userId, farmId, moduleType, inputSnapshot, output, confidence, evidence, modelVersionId) {
    if (!userId) return null;
    const requestId = `req-${uuidv4()}`;
    try {
      await db.transaction(async (tx) => {
        await tx.query(
          `INSERT INTO prediction_requests (id, user_id, farm_id, module_type, input_snapshot_json, status, model_version_id)
           VALUES ($1, $2, $3, $4, $5, 'completed', $6)`,
          [requestId, userId, farmId || null, moduleType, JSON.stringify(inputSnapshot), modelVersionId || null]
        );
        await tx.query(
          `INSERT INTO prediction_results (id, request_id, module_type, prediction_output_json, confidence_score, evidence_json, is_reliable)
           VALUES ($1, $2, $3, $4, $5, $6, true)`,
          [`res-${uuidv4()}`, requestId, moduleType, JSON.stringify(output), present(confidence) ? confidence : null, JSON.stringify(evidence)]
        );
      });
    } catch (err) {
      console.warn('[AiOrchestrator] Could not write prediction audit record:', err.message);
    }
    return requestId;
  }

  async context(farmId, userId) {
    if (!farmId) return null;
    return farmContextService.getFullFarmContext(farmId, userId);
  }

  // ---------------------------------------------------------------- crop recommendation
  async recommendCrops({ farmId, userId, explicitInputs = {} }) {
    const ctx = await this.context(farmId, userId);
    const sources = {};
    const pick = (key, value, fallback, source) => {
      if (present(value)) { sources[key] = 'provided'; return Number(value); }
      if (present(fallback)) { sources[key] = source; return Number(fallback); }
      return undefined;
    };

    let weather = null;
    if (ctx && (!present(explicitInputs.temperature) || !present(explicitInputs.humidity))) {
      weather = await weatherService.getWeatherForFarm(farmId);
    }
    const soilSrc = ctx?.soil ? `soil test ${ctx.soil.sampleDate}` : null;
    const inputs = {
      nitrogen: pick('nitrogen', explicitInputs.nitrogen, ctx?.soil?.n, soilSrc),
      phosphorus: pick('phosphorus', explicitInputs.phosphorus, ctx?.soil?.p, soilSrc),
      potassium: pick('potassium', explicitInputs.potassium, ctx?.soil?.k, soilSrc),
      ph: pick('ph', explicitInputs.ph, ctx?.soil?.ph, soilSrc),
      temperature: pick('temperature', explicitInputs.temperature, weather?.current?.temperatureC, 'live weather (current reading, proxy for seasonal mean)'),
      humidity: pick('humidity', explicitInputs.humidity, weather?.current?.humidityPct, 'live weather (current reading, proxy for seasonal mean)'),
      rainfall: pick('rainfall', explicitInputs.rainfall, undefined, null),
    };

    const missing = missingOf(inputs);
    if (missing.length) {
      return {
        status: 'insufficient_data',
        operationalState: 'INSUFFICIENT_DATA',
        message: `Crop recommendation needs: ${missing.join(', ')}. Soil values come from your latest soil test; `
          + 'rainfall is the expected seasonal rainfall (mm) for the growing season and must be entered.',
        missing_fields: missing,
      };
    }

    const mlResult = await ml.postJson('/api/v1/crop/recommend', inputs);
    if (mlResult.status !== 'ANALYSIS_COMPLETE') {
      return failure(mlResult, 'Crop recommendation could not be produced for these inputs.');
    }

    const evidence = {
      module: 'crop_recommendation',
      modelVersion: mlResult.modelVersion,
      algorithm: mlResult.algorithm,
      inputsUsed: inputs,
      inputSources: sources,
      freshnessTimestamp: new Date().toISOString(),
      confidenceMetrics: { topCropConfidence: mlResult.topCropConfidence, entropyScore: mlResult.entropyScore },
    };
    await this.logPrediction(userId, farmId, 'crop_recommendation', inputs, mlResult, mlResult.topCropConfidence, evidence, 'mv-crop-v1');
    return { ...mlResult, status: 'success', operationalState: 'ANALYSIS_COMPLETE', evidence };
  }

  // ---------------------------------------------------------------- fertilizer
  async adviseFertilizer({ farmId, userId, cropName, growthStage, targetYieldQPerAcre, farmAreaAcres, explicitSoil = {} }) {
    const ctx = await this.context(farmId, userId);
    const soilFromCtx = ctx?.soil;
    const soil = {
      soil_n: num(explicitSoil.soil_n) ?? num(soilFromCtx?.n),
      soil_p: num(explicitSoil.soil_p) ?? num(soilFromCtx?.p),
      soil_k: num(explicitSoil.soil_k) ?? num(soilFromCtx?.k),
      soil_ph: num(explicitSoil.soil_ph) ?? num(soilFromCtx?.ph),
    };
    const crop = cropName || ctx?.activeCrop?.cropName;
    const stage = growthStage || ctx?.activeCrop?.growthStage;
    const area = num(farmAreaAcres) ?? num(ctx?.activeCrop?.areaAcres) ?? num(ctx?.farmSizeAcres);
    // crop_cycles.target_yield is stored in kg/acre.
    const target = num(targetYieldQPerAcre)
      ?? (present(ctx?.activeCrop?.targetYield) ? Number(ctx.activeCrop.targetYield) / 100 : undefined);

    const required = { crop_name: crop, growth_stage: stage, farm_area_acres: area, target_yield_q_per_acre: target, ...soil };
    const missing = missingOf(required);
    if (missing.length) {
      return {
        status: 'insufficient_data',
        operationalState: 'INSUFFICIENT_DATA',
        message: `Fertilizer advice needs: ${missing.join(', ')}. Add a soil test (N, P, K in kg/ha and pH) and a target yield, `
          + 'or enter them in the form.',
        missing_fields: missing,
      };
    }

    const mlResult = await ml.postJson('/api/v1/fertilizer/advise', required);
    if (mlResult.status !== 'ANALYSIS_COMPLETE') {
      return failure(mlResult, 'Fertilizer advice could not be computed for these inputs.');
    }

    const evidence = {
      module: 'fertilizer_advisor',
      methodology: mlResult.methodology,
      ruleSource: mlResult.rule_source,
      ruleNote: mlResult.rule_note,
      inputsUsed: required,
      soilSource: present(explicitSoil.soil_n) ? 'provided' : (soilFromCtx ? `soil test ${soilFromCtx.sampleDate}` : null),
      freshnessTimestamp: new Date().toISOString(),
    };
    await this.logPrediction(userId, farmId, 'fertilizer', required, mlResult, null, evidence, 'mv-fert-v1');
    return { ...mlResult, status: 'success', operationalState: 'ANALYSIS_COMPLETE', evidence };
  }

  // ---------------------------------------------------------------- disease
  async detectDisease({ farmId, userId, cropCycleId, imageFile, cropName, cycleCropName, persist = true }) {
    if (!imageFile) {
      return { status: 'insufficient_data', operationalState: 'INSUFFICIENT_DATA', message: 'A clear leaf image is required.' };
    }
    // The crop the farmer chose for this photo (or the crop of the cycle the scan is filed under).
    // Restricting the answer to that crop's diseases removes most field-photo mistakes.
    // 'any' means the farmer is not sure of the crop: let the model consider every crop.
    const chosen = typeof cropName === 'string' ? cropName.trim() : '';
    const crop = chosen ? (chosen.toLowerCase() === 'any' ? undefined : chosen) : (cycleCropName || undefined);
    const mlResult = await ml.postImage('/api/v1/disease/detect', imageFile, { crop });
    if (mlResult.status !== 'ANALYSIS_COMPLETE') {
      const out = failure(mlResult, 'Disease analysis is not available for this image.');
      if (mlResult.status === 'LOW_CONFIDENCE') {
        out.confidence = mlResult.confidence;
        out.top_candidates = mlResult.top_candidates;
        out.is_valid_leaf = true;
        out.crop_hint = mlResult.crop_hint || null;
      } else if (mlResult.status === 'UNSUPPORTED_INPUT') {
        out.is_valid_leaf = false;
        out.imageValidation = mlResult.imageValidation;
      }
      return out;
    }

    const kb = mlResult.is_healthy ? null : ragKnowledgeService.getDiseaseKnowledge(mlResult.detected_disease);
    const result = {
      detected_disease: mlResult.detected_disease,
      common_name: mlResult.common_name,
      is_healthy: mlResult.is_healthy,
      confidence: mlResult.confidence,
      top_candidates: mlResult.top_candidates,
      severity_level: mlResult.severity_level,
      affected_area_pct: mlResult.affected_area_pct,
      lesion_area_method: mlResult.lesion_area_method,
      pathogen: kb?.pathogen || null,
      symptoms: kb?.symptoms || mlResult.symptoms_observed || null,
      cultural_controls: kb?.cultural_controls || mlResult.cultural_controls || [],
      biological_controls: kb?.biological_controls || mlResult.biological_controls || [],
      chemical_treatments: kb?.chemical_treatments || mlResult.chemical_treatments || [],
      prevention: kb?.prevention || null,
      treatment_source: kb ? (kb.source || 'curated knowledge base') : (mlResult.is_healthy ? null : 'ML service pathology reference'),
      crop_hint: mlResult.crop_hint || null,
    };
    const evidence = {
      module: 'disease_detection',
      modelVersion: mlResult.modelVersion,
      modelArchitecture: mlResult.modelArchitecture,
      modelTestAccuracy: mlResult.model_test_accuracy,
      fieldTestAccuracy: mlResult.model_field_accuracy ?? null,
      fieldTestAccuracyCropKnown: mlResult.model_field_accuracy_crop_known ?? null,
      cropHint: mlResult.crop_hint || null,
      limitations: mlResult.model_limitations,
      confidenceScore: mlResult.confidence,
      severityEstimationMethod: mlResult.lesion_area_method,
      freshnessTimestamp: new Date().toISOString(),
    };

    let scanId = null;
    if (persist && farmId) {
      scanId = `dscan-${uuidv4()}`;
      await db.query(
        `INSERT INTO disease_scans (id, farm_id, crop_cycle_id, image_url, file_size_bytes, mime_type, detected_disease,
           confidence, severity_level, affected_area_pct, treatments_json, prevention_json, is_valid_leaf, model_version, scan_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,$13,'ANALYSIS_COMPLETE')`,
        [scanId, farmId, cropCycleId || null, imageFile.url || '', imageFile.size, imageFile.mimetype, result.detected_disease,
          result.confidence, result.severity_level, result.affected_area_pct,
          JSON.stringify({ cultural: result.cultural_controls, biological: result.biological_controls, chemical: result.chemical_treatments }),
          JSON.stringify(result.prevention), mlResult.modelVersion || null]
      ).catch((e) => { scanId = null; console.warn('[AiOrchestrator] Could not record disease scan:', e.message); });
      await this.logPrediction(userId, farmId, 'disease', { filename: imageFile.originalname, image_url: imageFile.url }, result, result.confidence, evidence, 'mv-disease-v1');
    }

    return { status: 'success', operationalState: 'ANALYSIS_COMPLETE', scanId, image_url: imageFile.url, ...result, evidence };
  }

  // ---------------------------------------------------------------- pest
  async detectPest({ farmId, userId, cropCycleId, imageFile, persist = true }) {
    if (!imageFile) {
      return { status: 'insufficient_data', operationalState: 'INSUFFICIENT_DATA', message: 'An image is required.' };
    }
    const mlResult = await ml.postImage('/api/v1/pest/detect', imageFile);
    const scouting = [
      'Scout 10-20 plants across the field in a W pattern, checking leaf undersides and growing tips.',
      'Contact your local Krishi Vigyan Kendra (KVK) or the Kisan Call Centre (1800-180-1551) with the photo.',
    ];
    if (mlResult.status !== 'ANALYSIS_COMPLETE') {
      return {
        ...failure(mlResult, 'Pest identification is not available.'),
        ...(mlResult.group_candidates ? { group_candidates: mlResult.group_candidates } : {}),
        ...(mlResult.model_metrics ? { model_metrics: mlResult.model_metrics } : {}),
        guidance: mlResult.status === 'LOW_CONFIDENCE'
          ? ['Take a sharp close-up of a single insect in daylight, filling most of the frame.', ...scouting]
          : scouting,
      };
    }

    const evidence = {
      module: 'pest_identification',
      modelVersion: mlResult.modelVersion,
      modelArchitecture: mlResult.modelArchitecture,
      metrics: mlResult.model_metrics,
      limitations: mlResult.model_limitations,
      confidenceScore: mlResult.group_confidence ?? null,
      freshnessTimestamp: new Date().toISOString(),
    };
    const result = {
      pest_detected: mlResult.pest_detected,
      pest_group: mlResult.pest_group || null,
      group_confidence: mlResult.group_confidence ?? null,
      likely_species: mlResult.likely_species || null,
      top_candidates: mlResult.top_candidates,
      group_candidates: mlResult.group_candidates,
      no_insect_probability: mlResult.no_insect_probability,
      guidance: mlResult.guidance || null,
      chemical_note: mlResult.chemical_note || null,
      next_steps: mlResult.next_steps || null,
      message: mlResult.message || null,
      can_count_insects: false,
      model_metrics: mlResult.model_metrics,
      model_limitations: mlResult.model_limitations,
    };

    let scanId = null;
    if (persist && farmId && result.pest_detected) {
      scanId = `pscan-${uuidv4()}`;
      await db.query(
        `INSERT INTO pest_scans (id, farm_id, crop_cycle_id, image_url, detected_pests_json, pest_count, dominant_pest,
           severity, ipm_measures_json, model_version, confidence, likely_species)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [scanId, farmId, cropCycleId || null, imageFile.url || '', JSON.stringify(result.top_candidates || []), 0,
          result.pest_group, null, JSON.stringify(result.guidance || {}), mlResult.modelVersion || null,
          result.group_confidence, result.likely_species]
      ).catch((e) => { scanId = null; console.warn('[AiOrchestrator] Could not record pest scan:', e.message); });
    }
    if (persist && farmId) {
      await this.logPrediction(userId, farmId, 'pest', { filename: imageFile.originalname, image_url: imageFile.url },
        { pest_detected: result.pest_detected, pest_group: result.pest_group, likely_species: result.likely_species, top_candidates: result.top_candidates },
        result.group_confidence, evidence, 'mv-pest-v1');
    }
    return { status: 'success', operationalState: 'ANALYSIS_COMPLETE', scanId, image_url: imageFile.url, ...result, evidence };
  }
  // ---------------------------------------------------------------- vegetation cover (weed page)
  async detectWeed({ farmId, userId, cropCycleId, imageFile, persist = true }) {
    if (!imageFile) {
      return { status: 'insufficient_data', operationalState: 'INSUFFICIENT_DATA', message: 'A field image is required.' };
    }
    const mlResult = await ml.postImage('/api/v1/weed/detect', imageFile);
    if (mlResult.status !== 'ANALYSIS_COMPLETE') {
      return failure(mlResult, 'Vegetation cover analysis is not available for this image.');
    }
    const evidence = {
      module: 'vegetation_cover',
      method: mlResult.method,
      mode: mlResult.mode,
      modelVersion: mlResult.modelVersion,
      limitations: mlResult.limitations,
      freshnessTimestamp: new Date().toISOString(),
    };
    let scanId = null;
    if (persist && farmId) {
      scanId = `wscan-${uuidv4()}`;
      await db.query(
        `INSERT INTO weed_scans (id, farm_id, crop_cycle_id, image_url, detected_weeds_json, weed_coverage_pct, density_level,
           herbicide_recommendations_json, model_version)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [scanId, farmId, cropCycleId || null, imageFile.url || '', JSON.stringify(mlResult.grid_cells || []),
          mlResult.vegetation_cover_pct, 'vegetation-cover estimate', JSON.stringify(mlResult.general_guidance || []),
          mlResult.modelVersion || null]
      ).catch((e) => { scanId = null; console.warn('[AiOrchestrator] Could not record vegetation scan:', e.message); });
      await this.logPrediction(userId, farmId, 'weed', { filename: imageFile.originalname, image_url: imageFile.url },
        { vegetation_cover_pct: mlResult.vegetation_cover_pct, cover_uniformity: mlResult.cover_uniformity }, null, evidence, 'mv-weed-v1');
    }
    return { ...mlResult, status: 'success', operationalState: 'ANALYSIS_COMPLETE', scanId, image_url: imageFile.url, evidence };
  }

  // ---------------------------------------------------------------- applied nutrients from records
  async appliedNutrientsPerAcre(cropCycleId, areaAcres) {
    if (!cropCycleId || !present(areaAcres) || Number(areaAcres) <= 0) return null;
    const res = await db.query('SELECT fertilizer_type, quantity_kg FROM fertilizer_applications WHERE crop_cycle_id = $1', [cropCycleId]);
    if (!res.rows.length) return null;
    const totals = { n: 0, p: 0, k: 0 };
    const unrecognised = [];
    for (const row of res.rows) {
      const f = nutrientFractions(row.fertilizer_type);
      if (!f) { unrecognised.push(row.fertilizer_type); continue; }
      totals.n += f.n * Number(row.quantity_kg);
      totals.p += f.p * Number(row.quantity_kg);
      totals.k += f.k * Number(row.quantity_kg);
    }
    if (unrecognised.length) return { unrecognised };
    const a = Number(areaAcres);
    return {
      n: Math.round((totals.n / a) * 10) / 10,
      p: Math.round((totals.p / a) * 10) / 10,
      k: Math.round((totals.k / a) * 10) / 10,
      records: res.rows.length,
    };
  }

  // ---------------------------------------------------------------- yield
  async predictYield({ farmId, userId, cropCycleId, explicitData = {} }) {
    const ctx = await this.context(farmId, userId);
    let cycle = null;
    if (cropCycleId && farmId) {
      cycle = (await db.query('SELECT * FROM crop_cycles WHERE id = $1 AND farm_id = $2', [cropCycleId, farmId])).rows[0] || null;
    }
    const cropName = explicitData.crop_name || cycle?.crop_name || ctx?.activeCrop?.cropName;
    const sowingDate = cycle?.sowing_date || ctx?.activeCrop?.sowingDate;
    const cycleId = cycle?.id || ctx?.activeCrop?.id || null;
    const areaAcres = num(explicitData.area_acres) ?? num(cycle?.area_acres) ?? num(ctx?.activeCrop?.areaAcres);
    const sources = {};
    const warnings = [];

    let rainfall = num(explicitData.rainfall_mm);
    let temp = num(explicitData.temp_c);
    if (present(rainfall)) sources.rainfall_mm = 'provided';
    if (present(temp)) sources.temp_c = 'provided';

    if ((!present(rainfall) || !present(temp)) && ctx?.coordinates?.latitude != null && sowingDate) {
      const history = await weatherService.getDailyHistory(ctx.coordinates.latitude, ctx.coordinates.longitude, sowingDate);
      const summary = weatherService.summarise(history);
      if (summary && summary.coverage >= 0.8) {
        if (!present(rainfall)) {
          rainfall = summary.totalRainMm;
          sources.rainfall_mm = `observed rainfall since sowing (${summary.days} days, ${history.source})`;
          if (summary.days < 60) warnings.push(`Rainfall covers only ${summary.days} days since sowing, not the full season.`);
        }
        if (!present(temp)) {
          temp = summary.meanTempC;
          sources.temp_c = `observed mean temperature since sowing (${summary.days} days)`;
        }
      }
    }

    let n = num(explicitData.n_applied);
    let p = num(explicitData.p_applied);
    let k = num(explicitData.k_applied);
    if (present(n) && present(p) && present(k)) {
      sources.nutrients = 'provided';
    } else if (cycleId) {
      const applied = await this.appliedNutrientsPerAcre(cycleId, areaAcres);
      if (applied?.unrecognised) {
        warnings.push(`Unrecognised fertilizer types in records (${applied.unrecognised.join(', ')}); enter applied N/P/K manually.`);
      } else if (applied) {
        n = n ?? applied.n; p = p ?? applied.p; k = k ?? applied.k;
        sources.nutrients = `computed from ${applied.records} recorded fertilizer application(s) (kg nutrient per acre)`;
      }
    }

    const soilType = explicitData.soil_type || ctx?.soilType;
    const irrigationType = explicitData.irrigation_type || ctx?.irrigationType;
    const payload = {
      crop_name: cropName, area_acres: areaAcres, rainfall_mm: rainfall, temp_c: temp,
      n_applied: n, p_applied: p, k_applied: k, soil_type: soilType, irrigation_type: irrigationType,
    };
    const missing = missingOf(payload);
    if (missing.length) {
      return {
        status: 'insufficient_data',
        operationalState: 'INSUFFICIENT_DATA',
        message: `Yield estimate needs: ${missing.join(', ')}. Rainfall/temperature are taken from weather history when the farm has `
          + 'coordinates and an active crop; applied N/P/K from recorded fertilizer applications.',
        missing_fields: missing,
        warnings,
      };
    }

    const mlResult = await ml.postJson('/api/v1/yield/predict', payload);
    if (mlResult.status !== 'ANALYSIS_COMPLETE') {
      return { ...failure(mlResult, 'Yield could not be estimated for these inputs.'), warnings };
    }

    const evidence = {
      module: 'yield_prediction',
      modelVersion: mlResult.modelVersion,
      algorithm: mlResult.algorithm,
      evaluationMetrics: { r2_score: mlResult.r2_score, mae_kg_per_acre: mlResult.mae, rmse_kg_per_acre: mlResult.rmse },
      trainingDataNote: mlResult.training_data_note,
      inputsUsed: payload,
      inputSources: sources,
      freshnessTimestamp: new Date().toISOString(),
    };
    const allWarnings = [...warnings, ...(mlResult.warnings || [])];

    let predictionId = null;
    if (farmId) {
      predictionId = `ypred-${uuidv4()}`;
      await db.query(
        `INSERT INTO yield_predictions (id, farm_id, crop_cycle_id, predicted_yield_kg_per_acre, lower_bound, upper_bound, r2_score, model_version)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [predictionId, farmId, cycleId, mlResult.predicted_yield_kg_per_acre, mlResult.lower_bound ?? mlResult.predicted_yield_kg_per_acre,
          mlResult.upper_bound ?? mlResult.predicted_yield_kg_per_acre, mlResult.r2_score, mlResult.modelVersion || null]
      ).catch((e) => { predictionId = null; console.warn('[AiOrchestrator] Could not record yield prediction:', e.message); });
    }
    await this.logPrediction(userId, farmId, 'yield', payload, mlResult, null, evidence, 'mv-yield-v1');
    return { ...mlResult, status: 'success', operationalState: 'ANALYSIS_COMPLETE', predictionId, warnings: allWarnings, evidence };
  }

  // ---------------------------------------------------------------- harvest
  async predictHarvest({ farmId, userId, cropCycleId, explicitData = {} }) {
    const ctx = await this.context(farmId, userId);
    let cycle = null;
    if (cropCycleId && farmId) {
      cycle = (await db.query('SELECT * FROM crop_cycles WHERE id = $1 AND farm_id = $2', [cropCycleId, farmId])).rows[0] || null;
    }
    const sowingDate = explicitData.sowing_date || cycle?.sowing_date || ctx?.activeCrop?.sowingDate;
    const cropName = explicitData.crop_name || cycle?.crop_name || ctx?.activeCrop?.cropName;
    const variety = explicitData.crop_variety || cycle?.crop_variety || ctx?.activeCrop?.cropVariety || 'Standard';
    const cycleId = cycle?.id || ctx?.activeCrop?.id || null;

    let currentTemp = num(explicitData.current_temp_c);
    let gddRate = num(explicitData.seven_day_gdd_rate);
    let observed = null;
    let forecast = null;
    const sources = {};

    if (ctx?.coordinates?.latitude != null) {
      const weather = await weatherService.getWeatherForFarm(farmId);
      if (weather.status === 'ANALYSIS_COMPLETE') {
        if (!present(currentTemp)) { currentTemp = weather.current.temperatureC; sources.current_temp_c = 'live weather'; }
        if (!present(gddRate) && weather.gddSummary) { gddRate = weather.gddSummary.sevenDayAccumulation; }
        forecast = weather.dailyForecast.map((d) => ({ tmax: d.tempMaxC, tmin: d.tempMinC }));
        sources.forecast = '7-day Open-Meteo forecast';
      }
      if (sowingDate) {
        const history = await weatherService.getDailyHistory(ctx.coordinates.latitude, ctx.coordinates.longitude, sowingDate);
        if (history && history.days.length && history.coverage >= 0.9) {
          observed = history.days.map((d) => ({ tmax: d.tmax, tmin: d.tmin }));
          sources.accumulated_gdd = `observed daily temperatures since sowing (${history.days.length} days, ${history.source})`;
        }
      }
    }

    const required = { crop_name: cropName, sowing_date: sowingDate, current_temp_c: currentTemp, seven_day_gdd_rate: gddRate };
    const missing = missingOf(required);
    if (missing.length) {
      return {
        status: 'insufficient_data',
        operationalState: 'INSUFFICIENT_DATA',
        message: `Harvest estimate needs: ${missing.join(', ')}. Temperatures come from live weather when the farm has coordinates.`,
        missing_fields: missing,
      };
    }

    const payload = {
      ...required,
      crop_variety: variety,
      ...(observed ? { observed_daily_temps: observed.slice(-1200) } : {}),
      ...(forecast && forecast.length ? { forecast_daily_temps: forecast } : {}),
    };
    const mlResult = await ml.postJson('/api/v1/harvest/predict', payload);
    if (mlResult.status !== 'ANALYSIS_COMPLETE') {
      return failure(mlResult, 'Harvest date could not be estimated.');
    }

    const evidence = {
      module: 'harvest_prediction',
      methodology: mlResult.methodology,
      gddMethod: mlResult.gdd_method,
      phenologySource: mlResult.phenology_source,
      baseTemperatureC: mlResult.base_temp_c,
      targetGdd: mlResult.target_gdd,
      accumulatedGdd: mlResult.accumulated_gdd,
      dailyRateGdd: mlResult.daily_gdd_rate,
      inputSources: sources,
      freshnessTimestamp: new Date().toISOString(),
    };

    let predictionId = null;
    if (farmId) {
      predictionId = `hpred-${uuidv4()}`;
      await db.query(
        `INSERT INTO harvest_predictions (id, farm_id, crop_cycle_id, estimated_harvest_date, maturity_window_days, accumulated_gdd, target_gdd, model_version)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [predictionId, farmId, cycleId, mlResult.estimated_harvest_date, mlResult.maturity_window_days,
          mlResult.accumulated_gdd, mlResult.target_gdd, 'gdd-v4']
      ).catch((e) => { predictionId = null; console.warn('[AiOrchestrator] Could not record harvest prediction:', e.message); });
    }
    await this.logPrediction(userId, farmId, 'harvest', { crop_name: cropName, sowing_date: sowingDate, variety }, mlResult, null, evidence, 'mv-harvest-v1');
    return { ...mlResult, status: 'success', operationalState: 'ANALYSIS_COMPLETE', predictionId, evidence };
  }

  // ---------------------------------------------------------------- universal scan
  /**
   * One image -> leaf disease classification + vegetation cover estimate.
   * Pest identification runs on the same image when the pest model is installed.
   * The image is analysed once per model and persisted once.
   */
  async universalCropScan({ farmId, userId, cropCycleId, imageFile, cropName, cycleCropName }) {
    const timestamp = new Date().toISOString();
    const [disease, cover, pest] = await Promise.all([
      this.detectDisease({ farmId, userId, cropCycleId, imageFile, cropName, cycleCropName, persist: true }),
      this.detectWeed({ farmId, userId, cropCycleId, imageFile, persist: false }),
      this.detectPest({ farmId, userId, cropCycleId, imageFile, persist: false }),
    ]);
    const pestFound = pest.status === 'success' && pest.pest_detected === true;

    const subAnalyses = {
      disease: {
        name: 'Leaf disease classifier',
        status: disease.status,
        operationalState: disease.operationalState,
        timestamp,
        data: disease.status === 'success' ? disease : null,
        message: disease.status === 'success'
          ? (disease.is_healthy ? `Healthy leaf (${disease.common_name})` : `Identified ${disease.common_name}`)
          : disease.message,
      },
      pest: {
        name: 'Insect pest identification',
        status: pest.status,
        operationalState: pest.operationalState,
        timestamp,
        data: pest.status === 'success' ? pest : null,
        message: pest.status === 'success'
          ? (pestFound
            ? `Likely ${pest.pest_group}${pest.likely_species ? ` (${pest.likely_species})` : ''}, ${Math.round(pest.group_confidence * 100)}% confidence`
            : 'No insect recognised in the photo')
          : pest.message,
      },
      weed: {
        name: 'Vegetation cover estimate (heuristic)',
        status: cover.status,
        operationalState: cover.operationalState,
        timestamp,
        data: cover.status === 'success' ? cover : null,
        message: cover.status === 'success'
          ? `${cover.vegetation_cover_pct}% green vegetation cover (cannot tell weeds from crop)`
          : cover.message,
      },
    };

    if (disease.status === 'service_unavailable' && cover.status === 'service_unavailable') {
      return {
        status: 'service_unavailable', operationalState: 'MODEL_UNAVAILABLE', timestamp,
        message: disease.message || 'The ML service is unavailable.', subAnalyses,
      };
    }

    // The leaf-disease model is trained on leaf photos only; when the pest model confidently
    // sees an insect and is more confident than the disease model, the photo is an insect photo.
    const pestIsPrimary = pestFound && (disease.status !== 'success' || pest.group_confidence >= disease.confidence);

    if (disease.status === 'success' && !pestIsPrimary) {
      const healthy = disease.is_healthy;
      const severity = disease.severity_level;
      return {
        status: 'success',
        operationalState: 'ANALYSIS_COMPLETE',
        timestamp,
        scanType: healthy ? 'healthy' : 'disease',
        statusBadge: healthy ? 'healthy' : (severity === 'Severe' || severity === 'Critical' ? 'attention' : 'monitor'),
        title: disease.common_name,
        severity,
        confidencePct: Math.round(disease.confidence * 100),
        plainExplanation: healthy
          ? `The leaf looks healthy (${Math.round(disease.confidence * 100)}% model confidence).`
          : `${disease.common_name} detected with ${Math.round(disease.confidence * 100)}% model confidence. `
            + `Estimated lesion area ${disease.affected_area_pct}% (colour-based estimate).`,
        importantFactors: Object.values(subAnalyses).map((s) => `${s.name}: ${s.message}`),
        detections: [],
        subAnalyses,
        partialSuccess: true,
        partialNotes: pest.status === 'success' ? [] : [`Pest identification: ${pest.message}`],
        hasDisease: !healthy,
        hasPests: pestFound,
        pest: pestFound ? { group: pest.pest_group, likely_species: pest.likely_species, confidence: pest.group_confidence, guidance: pest.guidance } : null,
        hasWeeds: false,
        recommendedAction: {
          cultural: disease.cultural_controls,
          biological: disease.biological_controls,
          chemical: disease.chemical_treatments,
          safetyNote: healthy ? null : 'Follow the product label for dose and pre-harvest interval; consult your local KVK before spraying.',
        },
        topCandidates: disease.top_candidates,
        evidence: disease.evidence,
        scanId: disease.scanId,
        imageUrl: imageFile.url,
      };
    }

    // The photo shows an identified insect: report the pest as the main result.
    if (pestFound) {
      const g = pest.guidance || {};
      return {
        status: 'success',
        operationalState: 'ANALYSIS_COMPLETE',
        timestamp,
        scanType: 'pest',
        statusBadge: 'monitor',
        title: pest.likely_species ? `Insect pest: ${pest.pest_group} (${pest.likely_species})` : `Insect pest: ${pest.pest_group}`,
        severity: null,
        confidencePct: Math.round(pest.group_confidence * 100),
        plainExplanation: `Identified as ${pest.pest_group} with ${Math.round(pest.group_confidence * 100)}% model confidence. `
          + 'The model cannot count insects: check 10-20 plants and compare with the economic threshold before any spray.',
        importantFactors: Object.values(subAnalyses).map((s) => `${s.name}: ${s.message}`),
        detections: [],
        subAnalyses,
        partialSuccess: true,
        partialNotes: disease.status === 'success'
          ? [`The leaf-disease model also ran (${disease.common_name}, ${Math.round(disease.confidence * 100)}%), but it is less reliable on insect photos.`]
          : [],
        hasDisease: false,
        hasPests: true,
        hasWeeds: false,
        pest: { group: pest.pest_group, likely_species: pest.likely_species, confidence: pest.group_confidence, guidance: pest.guidance },
        recommendedAction: {
          cultural: g.organic_treatment ? [g.organic_treatment] : [],
          biological: [],
          chemical: g.chemical_treatment ? [g.chemical_treatment] : [],
          safetyNote: pest.chemical_note,
        },
        topCandidates: pest.top_candidates,
        evidence: pest.evidence,
        imageUrl: imageFile.url,
      };
    }

    // No disease classification. Report why, plus the vegetation estimate if available.
    const status = disease.status === 'low_confidence' ? 'low_confidence' : (disease.status === 'service_unavailable' ? 'service_unavailable' : 'unsupported_input');
    return {
      status,
      operationalState: disease.operationalState,
      timestamp,
      title: status === 'low_confidence' ? 'Not confident enough to diagnose' : 'Could not analyse this image as a leaf',
      message: disease.message,
      topCandidates: disease.top_candidates || null,
      subAnalyses,
      vegetationCover: cover.status === 'success' ? {
        vegetation_cover_pct: cover.vegetation_cover_pct,
        bare_soil_pct: cover.bare_soil_pct,
        limitations: cover.limitations,
      } : null,
      guidelines: [
        'Photograph one affected leaf, 15-30 cm away, filling most of the frame.',
        'Use bright, even daylight; avoid strong shadows and motion blur.',
        'Supported crops: apple, blueberry, cherry, corn, grape, orange, peach, bell pepper, potato, raspberry, soybean, squash, strawberry, tomato.',
      ],
      imageUrl: imageFile.url,
    };
  }
}

module.exports = new AiOrchestrator();
