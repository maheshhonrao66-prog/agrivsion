const express = require('express');
const router = express.Router();
const farmController = require('../controllers/farmController');
const taskController = require('../controllers/taskController');
const reportController = require('../controllers/reportController');
const { authenticateToken, requireFarmOwnership } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validator');
const { createFarmSchema, soilRecordSchema, cropCycleSchema, taskSchema, outcomeTrackingSchema } = require('../validation/schemas');

// Middleware to sanitize farm creation input
const sanitizeFarmInput = (req, res, next) => {
  if (req.body) {
    if (!req.body.farm_size_acres && req.body.total_area_acres) {
      req.body.farm_size_acres = Number(req.body.total_area_acres);
    }
    if (!req.body.state) req.body.state = 'Maharashtra';
    if (!req.body.district) {
      req.body.district = (req.body.location_name && req.body.location_name.split(',')[0].trim()) || 'Pune';
    }
    if (!req.body.water_availability) req.body.water_availability = 'Moderate';
    if (!req.body.latitude) req.body.latitude = 18.5204;
    if (!req.body.longitude) req.body.longitude = 73.8567;
  }
  next();
};

// Middleware to sanitize soil record input
const sanitizeSoilInput = (req, res, next) => {
  if (req.body) {
    if (!req.body.farm_id && req.params.farmId) req.body.farm_id = req.params.farmId;
    if (!req.body.sample_date) req.body.sample_date = req.body.tested_at || new Date().toISOString().split('T')[0];
    if (req.body.nitrogen_n === undefined && req.body.nitrogen_kg_per_ha !== undefined) {
      req.body.nitrogen_n = Number(req.body.nitrogen_kg_per_ha);
    }
    if (req.body.phosphorus_p === undefined && req.body.phosphorus_kg_per_ha !== undefined) {
      req.body.phosphorus_p = Number(req.body.phosphorus_kg_per_ha);
    }
    if (req.body.potassium_k === undefined && req.body.potassium_kg_per_ha !== undefined) {
      req.body.potassium_k = Number(req.body.potassium_kg_per_ha);
    }
    if (req.body.ph === undefined && req.body.ph_level !== undefined) {
      req.body.ph = Number(req.body.ph_level);
    }
    if (req.body.organic_carbon === undefined && req.body.organic_carbon_pct !== undefined) {
      req.body.organic_carbon = Number(req.body.organic_carbon_pct);
    }
    if (req.body.electrical_conductivity === undefined && req.body.electrical_conductivity_ds_m !== undefined) {
      req.body.electrical_conductivity = Number(req.body.electrical_conductivity_ds_m);
    }
  }
  next();
};

// Middleware to sanitize crop cycle input
const sanitizeCropCycleInput = (req, res, next) => {
  if (req.body) {
    if (!req.body.farm_id && req.params.farmId) req.body.farm_id = req.params.farmId;
    if (!req.body.crop_variety && req.body.variety) req.body.crop_variety = req.body.variety;
    if (req.body.target_yield === undefined && req.body.target_yield_kg_per_acre !== undefined) {
      req.body.target_yield = Number(req.body.target_yield_kg_per_acre);
    }
    if (!req.body.area_acres && req.body.area) req.body.area_acres = Number(req.body.area);
    if (!req.body.sowing_date) req.body.sowing_date = new Date().toISOString().split('T')[0];
  }
  next();
};

// Farm CRUD
router.post('/', authenticateToken, sanitizeFarmInput, validateRequest(createFarmSchema), farmController.createFarm);
router.get('/', authenticateToken, farmController.getFarms);
router.get('/:farmId', authenticateToken, requireFarmOwnership, farmController.getFarmById);
router.put('/:farmId', authenticateToken, requireFarmOwnership, farmController.updateFarm);

// Farm Context (Persistent aggregated context for all AI modules)
router.get('/:farmId/context', authenticateToken, requireFarmOwnership, farmController.getFarmContext);

// Soil Records
router.post('/:farmId/soil', authenticateToken, requireFarmOwnership, sanitizeSoilInput, validateRequest(soilRecordSchema), farmController.addSoilRecord);
router.get('/:farmId/soil', authenticateToken, requireFarmOwnership, farmController.getSoilRecords);

// Crop Cycles
router.post('/:farmId/crop-cycles', authenticateToken, requireFarmOwnership, sanitizeCropCycleInput, validateRequest(cropCycleSchema), farmController.addCropCycle);
router.get('/:farmId/crop-cycles', authenticateToken, requireFarmOwnership, farmController.getCropCycles);
router.put('/:farmId/crop-cycles/:cycleId', authenticateToken, requireFarmOwnership, farmController.updateCropCycle);

// Fertilizer Applications
router.post('/:farmId/fertilizers', authenticateToken, requireFarmOwnership, farmController.addFertilizerApplication);
router.get('/:farmId/fertilizers', authenticateToken, requireFarmOwnership, farmController.getFertilizerApplications);

// Middleware to sanitize task input
const sanitizeTaskInput = (req, res, next) => {
  if (req.body) {
    if (!req.body.farm_id && req.params.farmId) req.body.farm_id = req.params.farmId;
    if (req.body.priority === 'normal') req.body.priority = 'medium';
    if (!req.body.due_date) req.body.due_date = new Date().toISOString().split('T')[0];
  }
  next();
};

// Farming Calendar Tasks
router.get('/:farmId/tasks', authenticateToken, requireFarmOwnership, taskController.getTasks);
router.post('/:farmId/tasks', authenticateToken, requireFarmOwnership, sanitizeTaskInput, validateRequest(taskSchema), taskController.createTask);
router.post('/:farmId/tasks/generate', authenticateToken, requireFarmOwnership, taskController.generateCalendarTasks);
router.put('/:farmId/tasks/:taskId', authenticateToken, requireFarmOwnership, taskController.updateTask);
router.patch('/:farmId/tasks/:taskId', authenticateToken, requireFarmOwnership, taskController.updateTask);
router.delete('/:farmId/tasks/:taskId', authenticateToken, requireFarmOwnership, taskController.deleteTask);

// Reports & Outcome Tracking
router.get('/:farmId/reports', authenticateToken, requireFarmOwnership, reportController.getReports);
router.post('/:farmId/reports', authenticateToken, requireFarmOwnership, reportController.generateReport);
router.post('/:farmId/outcome', authenticateToken, requireFarmOwnership, validateRequest(outcomeTrackingSchema), reportController.recordOutcome);

module.exports = router;
