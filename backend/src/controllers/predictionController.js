const aiOrchestrator = require('../services/aiOrchestrator');
const decisionEngine = require('../services/decisionEngine');
const consultationService = require('../services/consultationService');
const weatherService = require('../services/weatherService');
const marketService = require('../services/marketService');
const profitService = require('../services/profitService');
const storageService = require('../services/storageService');
const db = require('../db');
const config = require('../config');
const axios = require('axios');

// Crop Recommendation
async function recommendCrops(req, res, next) {
  try {
    const { 
      farm_id, nitrogen, phosphorus, potassium, temperature, humidity, ph, rainfall,
      soil_nitrogen, soil_phosphorus, soil_potassium, soil_ph, rainfall_mm, temperature_c, humidity_pct
    } = req.body;

    const n = nitrogen ?? soil_nitrogen;
    const p = phosphorus ?? soil_phosphorus;
    const k = potassium ?? soil_potassium;
    const phVal = ph ?? soil_ph;
    const temp = temperature ?? temperature_c;
    const hum = humidity ?? humidity_pct;
    const rain = rainfall ?? rainfall_mm;

    const explicitInputs = { 
      nitrogen: n, 
      phosphorus: p, 
      potassium: k, 
      temperature: temp, 
      humidity: hum, 
      ph: phVal, 
      rainfall: rain 
    };

    const result = await aiOrchestrator.recommendCrops({
      farmId: farm_id,
      userId: req.user.id,
      explicitInputs,
    });

    if (result.status === 'unsupported_input' || result.status === 'insufficient_data') {
      return res.status(422).json({ success: false, ...result });
    }
    if (result.status === 'service_unavailable') {
      return res.status(503).json({ success: false, ...result });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

// Fertilizer Advisor
async function adviseFertilizer(req, res, next) {
  try {
    const { 
      farm_id, crop_name, growth_stage, target_yield, farm_area_acres, 
      soil_n, soil_p, soil_k, soil_ph,
      target_yield_kg_per_acre, area_acres,
      soil_nitrogen_kg_ha, soil_phosphorus_kg_ha, soil_potassium_kg_ha
    } = req.body;

    const cropName = crop_name;
    const growthStage = growth_stage;
    const targetYield = target_yield !== undefined ? target_yield : (target_yield_kg_per_acre !== undefined ? target_yield_kg_per_acre / 100 : undefined);
    const farmAreaAcres = farm_area_acres !== undefined ? farm_area_acres : area_acres;

    const sn = soil_n ?? soil_nitrogen_kg_ha;
    const sp = soil_p ?? soil_phosphorus_kg_ha;
    const sk = soil_k ?? soil_potassium_kg_ha;
    const sph = soil_ph;

    const explicitSoil = { soil_n: sn, soil_p: sp, soil_k: sk, soil_ph: sph };

    const result = await aiOrchestrator.adviseFertilizer({
      farmId: farm_id,
      userId: req.user.id,
      cropName,
      growthStage,
      targetYield,
      farmAreaAcres,
      explicitSoil,
    });

    if (result.status === 'unsupported_input' || result.status === 'insufficient_data') {
      return res.status(422).json({ success: false, ...result });
    }
    if (result.status === 'service_unavailable') {
      return res.status(503).json({ success: false, ...result });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

// Disease Scan
async function scanDisease(req, res, next) {
  try {
    const file = req.file;
    const { farm_id, crop_cycle_id } = req.body;

    if (!file) {
      return res.status(400).json({
        success: false,
        error: 'Image file is required for crop disease scan'
      });
    }

    // Save file via Storage Service
    const stored = await storageService.saveFile(file, 'disease');
    file.url = stored.url;

    const result = await aiOrchestrator.detectDisease({
      farmId: farm_id,
      userId: req.user.id,
      cropCycleId: crop_cycle_id,
      imageFile: file,
    });

    if (result.status === 'low_confidence') {
      return res.status(422).json({ success: false, ...result });
    }
    if (result.status === 'service_unavailable') {
      return res.status(503).json({ success: false, ...result });
    }

    res.json({ success: true, ...result, imageUrl: stored.url });
  } catch (err) {
    next(err);
  }
}

// Pest Scan
async function scanPest(req, res, next) {
  try {
    const file = req.file;
    const { farm_id, crop_cycle_id } = req.body;

    if (!file) {
      return res.status(400).json({
        success: false,
        error: 'Image file is required for pest detection scan'
      });
    }

    const stored = await storageService.saveFile(file, 'pest');
    file.url = stored.url;

    const result = await aiOrchestrator.detectPest({
      farmId: farm_id,
      userId: req.user.id,
      cropCycleId: crop_cycle_id,
      imageFile: file,
    });

    if (result.status === 'service_unavailable') {
      return res.status(503).json({ success: false, ...result });
    }

    res.json({ success: true, ...result, imageUrl: stored.url });
  } catch (err) {
    next(err);
  }
}

// Weed Scan
async function scanWeed(req, res, next) {
  try {
    const file = req.file;
    const { farm_id, crop_cycle_id } = req.body;

    if (!file) {
      return res.status(400).json({
        success: false,
        error: 'Field image file is required for weed segmentation scan'
      });
    }

    const stored = await storageService.saveFile(file, 'weed');
    file.url = stored.url;

    const result = await aiOrchestrator.detectWeed({
      farmId: farm_id,
      userId: req.user.id,
      cropCycleId: crop_cycle_id,
      imageFile: file,
    });

    if (result.status === 'service_unavailable') {
      return res.status(503).json({ success: false, ...result });
    }

    res.json({ success: true, ...result, imageUrl: stored.url });
  } catch (err) {
    next(err);
  }
}

// Yield Prediction
async function predictYield(req, res, next) {
  try {
    const { farm_id, crop_cycle_id, crop_name, area_acres, rainfall_mm, temp_c, n_applied, p_applied, k_applied, soil_type, irrigation_type } = req.body;

    const result = await aiOrchestrator.predictYield({
      farmId: farm_id,
      userId: req.user.id,
      cropCycleId: crop_cycle_id,
      explicitData: { crop_name, area_acres, rainfall_mm, temp_c, n_applied, p_applied, k_applied, soil_type, irrigation_type },
    });

    if (result.status === 'unsupported_input' || result.status === 'insufficient_data') {
      return res.status(422).json({ success: false, ...result });
    }
    if (result.status === 'service_unavailable') {
      return res.status(503).json({ success: false, ...result });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

// Harvest Prediction
async function predictHarvest(req, res, next) {
  try {
    const { farm_id, crop_cycle_id, sowing_date, crop_name, crop_variety, current_temp_c, avg_temp_c, seven_day_gdd_rate } = req.body;

    const result = await aiOrchestrator.predictHarvest({
      farmId: farm_id,
      userId: req.user.id,
      cropCycleId: crop_cycle_id,
      explicitData: { sowing_date, crop_name, crop_variety, current_temp_c: current_temp_c ?? avg_temp_c, seven_day_gdd_rate },
    });

    if (result.status === 'unsupported_input' || result.status === 'insufficient_data') {
      return res.status(422).json({ success: false, ...result });
    }
    if (result.status === 'service_unavailable') {
      return res.status(503).json({ success: false, ...result });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

// Farm Copilot: What Should I Do Today?
async function getCopilotAdvisory(req, res, next) {
  try {
    const { farmId } = req.params;
    const advisory = await decisionEngine.getDailyFarmCopilot(farmId, req.user.id);
    res.json({
      success: true,
      copilot: advisory,
    });
  } catch (err) {
    next(err);
  }
}

// AI Farmer Assistant / Consultation
async function handleConsultation(req, res, next) {
  try {
    const { farm_id, message, language } = req.body;
    const file = req.file || null;

    if (file) {
      const stored = await storageService.saveFile(file, 'consultation');
      file.url = stored.url;
    }

    const response = await consultationService.processFarmerMessage({
      farmId: farm_id,
      userId: req.user.id,
      message,
      language: language || req.user.preferred_language || 'en',
      imageFile: file,
    });

    res.json({
      success: true,
      consultation: response,
    });
  } catch (err) {
    next(err);
  }
}

// Get Consultation History
async function getConsultationHistory(req, res, next) {
  try {
    const { farmId } = req.params;
    const messages = await consultationService.getConversationHistory(farmId);
    res.json({
      success: true,
      messages,
    });
  } catch (err) {
    next(err);
  }
}

// Get Model Versions & Registry
async function getModelRegistry(req, res, next) {
  try {
    const result = await db.query('SELECT * FROM model_versions ORDER BY training_date DESC');
    res.json({
      success: true,
      models: result.rows,
    });
  } catch (err) {
    next(err);
  }
}

// Admin Overview & Telemetry
async function getAdminOverview(req, res, next) {
  try {
    const models = await db.query('SELECT * FROM model_versions ORDER BY training_date DESC');
    const users = await db.query('SELECT COUNT(*) as count FROM users');
    const farms = await db.query('SELECT COUNT(*) as count FROM farms');
    const predictions = await db.query('SELECT * FROM prediction_requests ORDER BY created_at DESC LIMIT 20');
    const scansCount = await db.query('SELECT COUNT(*) as count FROM disease_scans');
    const outcomes = await db.query('SELECT * FROM yield_predictions WHERE actual_yield_kg_per_acre IS NOT NULL ORDER BY updated_at DESC LIMIT 10');

    // Fetch FastAPI ML health
    let mlHealth = null;
    try {
      const mlRes = await axios.get(`${config.mlServiceUrl}/health`, { timeout: 2000 });
      mlHealth = mlRes.data;
    } catch {
      mlHealth = { status: 'offline' };
    }

    res.json({
      success: true,
      stats: {
        totalUsers: parseInt(users.rows?.[0]?.count || 0, 10),
        totalFarms: parseInt(farms.rows?.[0]?.count || 0, 10),
        totalDiseaseScans: parseInt(scansCount.rows?.[0]?.count || 0, 10),
        modelsCount: models.rows?.length || 0,
      },
      infrastructure: {
        apiServer: { status: 'healthy', port: config.port, uptime: Math.round(process.uptime()) },
        database: { connected: true, type: db.isPgConnected() ? 'PostgreSQL' : 'Embedded Persistent Store' },
        mlMicroservice: mlHealth,
        storage: { driver: config.storage.driver || 'local', bucket: config.storage.s3Bucket || 'agrivision-crops' }
      },
      models: models.rows || [],
      recentPredictions: predictions.rows || [],
      groundTruthOutcomes: outcomes.rows || [],
    });
  } catch (err) {
    next(err);
  }
}

// Weather Controller
async function getWeather(req, res, next) {
  try {
    const farmId = req.params.farmId || req.query.farmId || req.query.farm_id;
    const { latitude, longitude, location } = req.query;
    const weather = await weatherService.getWeather({
      farmId,
      latitude: latitude != null && latitude !== '' ? parseFloat(latitude) : undefined,
      longitude: longitude != null && longitude !== '' ? parseFloat(longitude) : undefined,
      locationName: location
    });
    res.json({
      success: true,
      weather,
    });
  } catch (err) {
    next(err);
  }
}

// Market Observations
async function getMarketObservations(req, res, next) {
  try {
    const { commodity, state } = req.query;
    const observations = await marketService.getMarketObservations(commodity, state);
    res.json({
      success: true,
      observations,
    });
  } catch (err) {
    next(err);
  }
}

// Market Forecast
async function getMarketForecast(req, res, next) {
  try {
    const { commodity } = req.params;
    const forecast = await marketService.getCommodityForecast(commodity);
    res.json({
      success: true,
      forecast,
    });
  } catch (err) {
    next(err);
  }
}

// Profit Analysis
async function calculateProfit(req, res, next) {
  try {
    const { farm_id, crop_cycle_id, ...costs } = req.body;
    const saved = await profitService.saveProfitAnalysis(farm_id, crop_cycle_id, costs);
    res.json({
      success: true,
      profitAnalysis: saved,
    });
  } catch (err) {
    next(err);
  }
}

// Profit History
async function getProfitHistory(req, res, next) {
  try {
    const { farmId } = req.params;
    const analyses = await profitService.getProfitAnalyses(farmId);
    res.json({
      success: true,
      analyses,
    });
  } catch (err) {
    next(err);
  }
}

// Universal Crop Scan (Unified Disease / Pest / Weed / Health)
async function universalScan(req, res, next) {
  try {
    const { farm_id, crop_cycle_id } = req.body;
    const imageFile = req.file;

    if (!imageFile) {
      return res.status(400).json({
        success: false,
        error: 'Crop image is required for scanning. Please select or capture a photo.',
      });
    }

    const stored = await storageService.saveFile(imageFile, 'universal');
    imageFile.url = stored.url;

    const result = await aiOrchestrator.universalCropScan({
      farmId: farm_id,
      userId: req.user.id,
      cropCycleId: crop_cycle_id,
      imageFile,
    });

    if (result.status === 'unsupported_input') {
      return res.status(422).json({
        success: false,
        scan: result,
        ...result,
        imageUrl: stored.url,
      });
    }

    if (result.status === 'service_unavailable') {
      return res.status(503).json({
        success: false,
        scan: result,
        ...result,
      });
    }

    res.json({
      success: true,
      scan: result,
      imageUrl: stored.url,
    });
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
  getMarketObservations,
  getMarketForecast,
  calculateProfit,
  getProfitHistory,
};
