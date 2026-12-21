const express = require('express');
const multer = require('multer');
const config = require('../config');
const predictionController = require('../controllers/predictionController');
const { authenticateToken, optionalAuth, requireRoles, requireFarmOwnership } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validator');
const {
  cropRecommendationSchema, fertilizerAdvisorSchema, yieldPredictionSchema, harvestPredictionSchema, profitAnalysisSchema,
} = require('../validation/schemas');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.storage.maxFileBytes, files: 1, fields: 20 },
});

// farm_id (body) is optional for stateless predictions, but when present it must belong to the user.
const ownFarmOptional = requireFarmOwnership({ optional: true });
const ownFarm = requireFarmOwnership();

router.post('/crop-recommendation', authenticateToken, validateRequest(cropRecommendationSchema), ownFarmOptional, predictionController.recommendCrops);
router.post('/fertilizer-advisor', authenticateToken, validateRequest(fertilizerAdvisorSchema), ownFarmOptional, predictionController.adviseFertilizer);
router.post('/yield-prediction', authenticateToken, validateRequest(yieldPredictionSchema), ownFarmOptional, predictionController.predictYield);
router.post('/harvest-prediction', authenticateToken, validateRequest(harvestPredictionSchema), ownFarmOptional, predictionController.predictHarvest);

// Image routes: multer must run before the ownership check so req.body is populated.
router.post('/disease-scan', authenticateToken, upload.single('image'), ownFarmOptional, predictionController.scanDisease);
router.post('/pest-scan', authenticateToken, upload.single('image'), ownFarmOptional, predictionController.scanPest);
router.post('/weed-scan', authenticateToken, upload.single('image'), ownFarmOptional, predictionController.scanWeed);
router.post('/universal-scan', authenticateToken, upload.single('image'), ownFarmOptional, predictionController.universalScan);
router.post('/scan', authenticateToken, upload.single('image'), ownFarmOptional, predictionController.universalScan);

router.get('/copilot/:farmId', authenticateToken, ownFarm, predictionController.getCopilotAdvisory);

// A farm is optional: farmers without a saved farm can still ask general questions.
router.post('/consultation', authenticateToken, upload.single('image'), ownFarmOptional, predictionController.handleConsultation);
router.get('/consultation/history/:farmId', authenticateToken, ownFarm, predictionController.getConsultationHistory);

router.get('/models', authenticateToken, predictionController.getModelRegistry);
router.get('/admin/overview', authenticateToken, requireRoles('admin'), predictionController.getAdminOverview);

// Coordinate lookups are public; farm-linked lookups require the owner (checked in the controller).
router.get('/weather', optionalAuth, predictionController.getWeather);
router.get('/weather/:farmId', optionalAuth, predictionController.getWeather);
router.get('/places', optionalAuth, predictionController.searchPlaces);

router.get('/market/observations', authenticateToken, predictionController.getMarketObservations);
router.get('/market/forecast/:commodity', authenticateToken, predictionController.getMarketForecast);
router.get('/market/status', authenticateToken, predictionController.getMarketStatus);
router.post('/market/refresh', authenticateToken, predictionController.refreshMarket);

router.post('/profit/calculate', authenticateToken, validateRequest(profitAnalysisSchema), ownFarmOptional, predictionController.calculateProfit);
router.get('/profit/history/:farmId', authenticateToken, ownFarm, predictionController.getProfitHistory);

module.exports = router;
