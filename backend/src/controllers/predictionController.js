const aiOrchestrator = require('../services/aiOrchestrator');
const decisionEngine = require('../services/decisionEngine');
const consultationService = require('../services/consultationService');
const weatherService = require('../services/weatherService');
const geocodingService = require('../services/geocodingService');
const marketService = require('../services/marketService');
const profitService = require('../services/profitService');
const profitOutlookService = require('../services/profitOutlookService');
const storageService = require('../services/storageService');
const ml = require('../services/mlClient');
const db = require('../db');
const config = require('../config');
const { assertFarmAccess } = require('../middleware/auth');

const HTTP_BY_STATUS = {
  success: 200,
  unsupported_input: 422,
  insufficient_data: 422,
  low_confidence: 422,
  service_unavailable: 503,
};

/** Sends an orchestrator result with an HTTP status matching its operational state. */
function send(res, result, extra = {}) {
  const code = HTTP_BY_STATUS[result.status] || 200;
  res.status(code).json({ success: code === 200, ...result, ...extra });
}

const n = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));

async function recommendCrops(req, res, next) {
  try {
    const b = req.body || {};
    const result = await aiOrchestrator.recommendCrops({
      farmId: req.farm?.id,
      userId: req.user.id,
      explicitInputs: {
        nitrogen: n(b.nitrogen ?? b.soil_nitrogen),
        phosphorus: n(b.phosphorus ?? b.soil_phosphorus),
        potassium: n(b.potassium ?? b.soil_potassium),
        ph: n(b.ph ?? b.soil_ph),
        temperature: n(b.temperature ?? b.temperature_c),
        humidity: n(b.humidity ?? b.humidity_pct),
        rainfall: n(b.rainfall ?? b.rainfall_mm),
      },
    });
    send(res, result);
  } catch (err) {
    next(err);
  }
}

async function adviseFertilizer(req, res, next) {
  try {
    const b = req.body;
    const targetQ = b.target_yield_q_per_acre ?? b.target_yield
      ?? (b.target_yield_kg_per_acre !== undefined ? b.target_yield_kg_per_acre / 100 : undefined);
    const result = await aiOrchestrator.adviseFertilizer({
      farmId: req.farm?.id,
      userId: req.user.id,
      cropName: b.crop_name,
      growthStage: b.growth_stage,
      targetYieldQPerAcre: targetQ,
      farmAreaAcres: b.farm_area_acres ?? b.area_acres,
      explicitSoil: {
        soil_n: b.soil_n ?? b.soil_nitrogen_kg_ha,
        soil_p: b.soil_p ?? b.soil_phosphorus_kg_ha,
        soil_k: b.soil_k ?? b.soil_potassium_kg_ha,
        soil_ph: b.soil_ph,
      },
    });
    send(res, result);
  } catch (err) {
    next(err);
  }
}

function imageHandler(kind, run) {
  return async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, error: 'An image file is required (form field "image").' });
      }
      const stored = await storageService.saveFile(req.file, kind);
      req.file.url = stored.url;
      const result = await run(req);
      send(res, result, { imageUrl: stored.url });
    } catch (err) {
      next(err);
    }
  };
}

const scanDisease = imageHandler('disease', (req) => aiOrchestrator.detectDisease({
  farmId: req.farm?.id, userId: req.user.id, cropCycleId: req.cropCycle?.id, imageFile: req.file,
  cropName: req.body?.crop_name, cycleCropName: req.cropCycle?.crop_name,
}));

const scanPest = imageHandler('pest', (req) => aiOrchestrator.detectPest({
  farmId: req.farm?.id, userId: req.user.id, cropCycleId: req.cropCycle?.id, imageFile: req.file,
}));

const scanWeed = imageHandler('weed', (req) => aiOrchestrator.detectWeed({
  farmId: req.farm?.id, userId: req.user.id, cropCycleId: req.cropCycle?.id, imageFile: req.file,
}));

async function universalScan(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'A crop image is required. Please select or capture a photo.' });
    }
    const stored = await storageService.saveFile(req.file, 'universal');
    req.file.url = stored.url;
    const result = await aiOrchestrator.universalCropScan({
      farmId: req.farm?.id, userId: req.user.id, cropCycleId: req.cropCycle?.id, imageFile: req.file,
      cropName: req.body?.crop_name, cycleCropName: req.cropCycle?.crop_name,
    });
    const code = HTTP_BY_STATUS[result.status] || 200;
    res.status(code).json({ success: code === 200, scan: result, ...result, imageUrl: stored.url });
  } catch (err) {
    next(err);
  }
}

async function predictYield(req, res, next) {
  try {
    const b = req.body;
    const result = await aiOrchestrator.predictYield({
      farmId: req.farm?.id,
      userId: req.user.id,
      cropCycleId: req.cropCycle?.id,
      explicitData: {
        crop_name: b.crop_name, area_acres: b.area_acres, rainfall_mm: b.rainfall_mm, temp_c: b.temp_c,
        n_applied: b.n_applied, p_applied: b.p_applied, k_applied: b.k_applied,
        soil_type: b.soil_type, irrigation_type: b.irrigation_type,
      },
    });
    send(res, result);
  } catch (err) {
    next(err);
  }
}

async function predictHarvest(req, res, next) {
  try {
    const b = req.body;
    const result = await aiOrchestrator.predictHarvest({
      farmId: req.farm?.id,
      userId: req.user.id,
      cropCycleId: req.cropCycle?.id,
      explicitData: {
        sowing_date: b.sowing_date, crop_name: b.crop_name, crop_variety: b.crop_variety,
        current_temp_c: b.current_temp_c ?? b.avg_temp_c, seven_day_gdd_rate: b.seven_day_gdd_rate,
      },
    });
    send(res, result);
  } catch (err) {
    next(err);
  }
}

async function getCopilotAdvisory(req, res, next) {
  try {
    const advisory = await decisionEngine.getDailyFarmCopilot(req.farm.id, req.user.id);
    res.json({ success: true, copilot: advisory });
  } catch (err) {
    next(err);
  }
}

async function handleConsultation(req, res, next) {
  try {
    const { message, language } = req.body;
    const file = req.file || null;
    if (!file && (!message || !String(message).trim())) {
      return res.status(400).json({ success: false, error: 'A message or an image is required.' });
    }
    if (message && String(message).length > 4000) {
      return res.status(400).json({ success: false, error: 'Message is too long (max 4000 characters).' });
    }
    if (file) {
      const stored = await storageService.saveFile(file, 'consultation');
      file.url = stored.url;
    }
    const response = await consultationService.processFarmerMessage({
      farmId: req.farm ? req.farm.id : null,
      userId: req.user.id,
      message: message ? String(message) : '',
      language: language || req.user.preferred_language || 'en',
      imageFile: file,
    });
    res.json({ success: true, consultation: response });
  } catch (err) {
    next(err);
  }
}

async function getConsultationHistory(req, res, next) {
  try {
    const messages = await consultationService.getConversationHistory(req.farm.id);
    res.json({ success: true, messages });
  } catch (err) {
    next(err);
  }
}

async function getModelRegistry(req, res, next) {
  try {
    const [registry, live] = await Promise.all([
      db.query('SELECT * FROM model_versions ORDER BY module_type'),
      ml.get('/api/v1/models/evaluation'),
    ]);
    // The deployed model's own version wins over the stored registry row.
    const META_KEY = { crop_recommendation: 'crop_recommendation', disease: 'disease_model', pest: 'pest_model', weed: 'weed_model', yield: 'yield_prediction' };
    const models = registry.rows.map((row) => {
      const meta = live?.registry?.[META_KEY[row.module_type]];
      return meta?.version ? { ...row, version_tag: meta.version, deployed_version: meta.version } : row;
    });
    res.json({
      success: true,
      models,
      liveEvaluation: live, // real metadata/metrics from the ML service (null if offline)
    });
  } catch (err) {
    next(err);
  }
}

async function getAdminOverview(req, res, next) {
  try {
    const [models, users, farms, predictions, scans, outcomes, live, health] = await Promise.all([
      db.query('SELECT * FROM model_versions ORDER BY module_type'),
      db.query('SELECT COUNT(*)::int AS count FROM users'),
      db.query('SELECT COUNT(*)::int AS count FROM farms'),
      db.query('SELECT id, user_id, farm_id, module_type, status, model_version_id, created_at FROM prediction_requests ORDER BY created_at DESC LIMIT 20'),
      db.query('SELECT COUNT(*)::int AS count FROM disease_scans'),
      db.query('SELECT * FROM yield_predictions WHERE actual_yield_kg_per_acre IS NOT NULL ORDER BY updated_at DESC LIMIT 10'),
      ml.get('/api/v1/models/evaluation'),
      ml.get('/health', 3000),
    ]);
    res.json({
      success: true,
      stats: {
        totalUsers: users.rows[0]?.count || 0,
        totalFarms: farms.rows[0]?.count || 0,
        totalDiseaseScans: scans.rows[0]?.count || 0,
        modelsCount: models.rows.length,
      },
      infrastructure: {
        apiServer: { status: 'healthy', uptime: Math.round(process.uptime()) },
        database: { connected: true, type: db.getDriver() === 'pg' ? 'PostgreSQL' : 'Embedded PGlite' },
        mlMicroservice: health || { status: 'offline' },
        storage: { driver: 'local-disk', path: config.isProduction ? undefined : config.storage.uploadDir },
        marketData: marketService.status(),
      },
      models: models.rows,
      liveEvaluation: live,
      recentPredictions: predictions.rows,
      groundTruthOutcomes: outcomes.rows,
    });
  } catch (err) {
    next(err);
  }
}

async function getWeather(req, res, next) {
  try {
    const farmId = req.params.farmId || req.query.farmId || req.query.farm_id;
    if (farmId) {
      // Farm-linked weather reveals the farm's location: owner/admin only.
      if (!req.user) return res.status(401).json({ success: false, error: 'Log in to view farm weather.' });
      await assertFarmAccess(req.user, farmId);
    }
    const { latitude, longitude, location } = req.query;
    const weather = await weatherService.getWeather({
      farmId,
      latitude: latitude != null && latitude !== '' ? parseFloat(latitude) : undefined,
      longitude: longitude != null && longitude !== '' ? parseFloat(longitude) : undefined,
      locationName: location ? String(location).slice(0, 100) : undefined,
    });
    res.json({ success: weather.status === 'ANALYSIS_COMPLETE', weather });
  } catch (err) {
    next(err);
  }
}

/** Indian villages/towns/districts matching ?q=, for picking a weather location. */
async function searchPlaces(req, res, next) {
  try {
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (q.length < 2) return res.status(400).json({ success: false, error: 'Type at least 2 letters of a village, town or district.' });
    const places = await geocodingService.searchPlaces(q);
    res.json({ success: true, places, source: 'Open-Meteo geocoding (GeoNames)' });
  } catch (err) {
    if (err.isAxiosError) return res.status(503).json({ success: false, error: 'Place search is temporarily unavailable. Try again or use GPS.' });
    next(err);
  }
}

async function getMarketObservations(req, res, next) {
  try {
    const { commodity, state, limit } = req.query;
    const observations = await marketService.getMarketObservations(commodity, state, limit);
    res.json({ success: true, observations, market: marketService.status() });
  } catch (err) {
    next(err);
  }
}

/** Live-tracking status of the Agmarknet feed. */
async function getMarketStatus(req, res) {
  res.json({ success: true, market: marketService.status() });
}

/** Checks Agmarknet for new prices now (at most once a minute across all users). */
async function refreshMarket(req, res, next) {
  try {
    // A check already running is awaited rather than reported half-done.
    if (marketService.checkInFlight) {
      const market = await marketService.checkInFlight;
      return res.json({ success: !market.lastRefreshError, market, checkedNow: true });
    }
    const s = marketService.status();
    // Throttle only successful checks; after a failure, a manual refresh always tries again.
    const recent = !s.lastRefreshError && s.datasetUpdatedAt
      && s.lastCheck && Date.now() - new Date(s.lastCheck).getTime() < 60000;
    const market = recent ? s : await marketService.checkForUpdates();
    res.json({ success: !market.lastRefreshError, market, checkedNow: !recent });
  } catch (err) {
    next(err);
  }
}

async function getMarketForecast(req, res, next) {
  try {
    const forecast = await marketService.getCommodityForecast(req.params.commodity, req.query.state);
    res.json({ success: forecast.available === true, forecast });
  } catch (err) {
    next(err);
  }
}

async function calculateProfit(req, res, next) {
  try {
    const { farm_id, crop_cycle_id, yield_uncertainty_pct, ...inputs } = req.body;
    if (!inputs.crop_name && req.cropCycle) inputs.crop_name = req.cropCycle.crop_name;
    let profitAnalysis;
    let saved = false;
    if (!req.farm) {
      // No farm selected: compute only, nothing stored.
      profitAnalysis = profitService.calculateProfitMetrics(inputs);
    } else {
      profitAnalysis = await profitService.saveProfitAnalysis(req.farm.id, req.cropCycle?.id, inputs);
      saved = true;
    }
    // Forward-looking risk from the live price outlook; never blocks the basic result.
    let futureOutlook;
    try {
      futureOutlook = await profitOutlookService.outlook({
        cropName: inputs.crop_name,
        totalCost: profitAnalysis.total_cost,
        yieldKg: profitAnalysis.estimated_yield_kg,
        yieldUncertaintyPct: yield_uncertainty_pct ?? 15,
        farmId: req.farm?.id,
      });
    } catch (err) {
      console.warn('[Profit] Outlook failed:', err.message);
      futureOutlook = { available: false, reason: 'The price outlook could not be computed right now.' };
    }
    res.json({ success: true, saved, profitAnalysis, futureOutlook });
  } catch (err) {
    next(err);
  }
}

async function getProfitHistory(req, res, next) {
  try {
    const analyses = await profitService.getProfitAnalyses(req.farm.id);
    res.json({ success: true, analyses });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  recommendCrops,
  adviseFertilizer,
  scanDisease,
  scanPest,
  scanWeed,
  universalScan,
  predictYield,
  predictHarvest,
  getCopilotAdvisory,
  handleConsultation,
  getConsultationHistory,
  getModelRegistry,
  getAdminOverview,
  getWeather,
  searchPlaces,
  getMarketObservations,
  getMarketForecast,
  getMarketStatus,
  refreshMarket,
  calculateProfit,
  getProfitHistory,
};
