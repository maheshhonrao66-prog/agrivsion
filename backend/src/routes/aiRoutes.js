const express = require('express');
const router = express.Router();
const multer = require('multer');
const predictionController = require('../controllers/predictionController');
const { authenticateToken, optionalAuth } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validator');
const { fertilizerAdvisorSchema, yieldPredictionSchema, harvestPredictionSchema, profitAnalysisSchema } = require('../validation/schemas');

// Memory storage for incoming multipart images
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

// AI Predictions
router.post('/crop-recommendation', authenticateToken, predictionController.recommendCrops);
router.post('/fertilizer-advisor', authenticateToken, validateRequest(fertilizerAdvisorSchema), predictionController.adviseFertilizer);
router.post('/disease-scan', authenticateToken, upload.single('image'), predictionController.scanDisease);
router.post('/pest-scan', authenticateToken, upload.single('image'), predictionController.scanPest);
router.post('/weed-scan', authenticateToken, upload.single('image'), predictionController.scanWeed);
router.post('/universal-scan', authenticateToken, upload.single('image'), predictionController.universalScan);
router.post('/scan', authenticateToken, upload.single('image'), predictionController.universalScan);
router.post('/yield-prediction', authenticateToken, validateRequest(yieldPredictionSchema), predictionController.predictYield);
router.post('/harvest-prediction', authenticateToken, validateRequest(harvestPredictionSchema), predictionController.predictHarvest);

// Farm Copilot
router.get('/copilot/:farmId', authenticateToken, predictionController.getCopilotAdvisory);

// AI Farmer Consultation (Chat + Voice/Camera Image)
router.post('/consultation', authenticateToken, upload.single('image'), predictionController.handleConsultation);
router.get('/consultation/history/:farmId', authenticateToken, predictionController.getConsultationHistory);

// Model Versions & Architecture Registry
router.get('/models', authenticateToken, predictionController.getModelRegistry);
router.get('/admin/overview', authenticateToken, predictionController.getAdminOverview);

// Weather (supports authenticated farm lookup or public coordinates lookup)
router.get('/weather', optionalAuth, predictionController.getWeather);
router.get('/weather/:farmId', optionalAuth, predictionController.getWeather);

// Market
router.get('/market/observations', authenticateToken, predictionController.getMarketObservations);
router.get('/market/forecast/:commodity', authenticateToken, predictionController.getMarketForecast);

// Profit Analysis
router.post('/profit/calculate', authenticateToken, validateRequest(profitAnalysisSchema), predictionController.calculateProfit);
router.get('/profit/history/:farmId', authenticateToken, predictionController.getProfitHistory);

module.exports = router;
