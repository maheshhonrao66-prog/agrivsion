const express = require('express');
const farmController = require('../controllers/farmController');
const taskController = require('../controllers/taskController');
const reportController = require('../controllers/reportController');
const { authenticateToken, requireFarmOwnership } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validator');
const {
  createFarmSchema, updateFarmSchema, soilRecordSchema, cropCycleSchema, updateCropCycleSchema,
  fertilizerApplicationSchema, taskSchema, outcomeTrackingSchema,
} = require('../validation/schemas');

const router = express.Router();
const ownFarm = requireFarmOwnership();

// Field-name aliases accepted from older clients. Aliases only; no values are invented.
const alias = (pairs) => (req, res, next) => {
  if (req.body) {
    for (const [target, source] of pairs) {
      if ((req.body[target] === undefined || req.body[target] === '') && req.body[source] !== undefined) {
        req.body[target] = req.body[source];
      }
    }
  }
  next();
};

const farmAliases = alias([['farm_size_acres', 'total_area_acres']]);
const soilAliases = alias([
  ['sample_date', 'tested_at'], ['nitrogen_n', 'nitrogen_kg_per_ha'], ['phosphorus_p', 'phosphorus_kg_per_ha'],
  ['potassium_k', 'potassium_kg_per_ha'], ['ph', 'ph_level'], ['organic_carbon', 'organic_carbon_pct'],
  ['electrical_conductivity', 'electrical_conductivity_ds_m'],
]);
const cycleAliases = alias([['crop_variety', 'variety'], ['target_yield', 'target_yield_kg_per_acre'], ['area_acres', 'area']]);

router.post('/', authenticateToken, farmAliases, validateRequest(createFarmSchema), farmController.createFarm);
router.get('/', authenticateToken, farmController.getFarms);
router.get('/:farmId', authenticateToken, ownFarm, farmController.getFarmById);
router.put('/:farmId', authenticateToken, ownFarm, farmAliases, validateRequest(updateFarmSchema), farmController.updateFarm);
router.delete('/:farmId', authenticateToken, ownFarm, farmController.deleteFarm);

router.get('/:farmId/context', authenticateToken, ownFarm, farmController.getFarmContext);

router.post('/:farmId/soil', authenticateToken, ownFarm, soilAliases, validateRequest(soilRecordSchema), farmController.addSoilRecord);
router.get('/:farmId/soil', authenticateToken, ownFarm, farmController.getSoilRecords);

router.post('/:farmId/crop-cycles', authenticateToken, ownFarm, cycleAliases, validateRequest(cropCycleSchema), farmController.addCropCycle);
router.get('/:farmId/crop-cycles', authenticateToken, ownFarm, farmController.getCropCycles);
router.put('/:farmId/crop-cycles/:cycleId', authenticateToken, ownFarm, cycleAliases, validateRequest(updateCropCycleSchema), farmController.updateCropCycle);

router.post('/:farmId/fertilizers', authenticateToken, ownFarm, validateRequest(fertilizerApplicationSchema), farmController.addFertilizerApplication);
router.get('/:farmId/fertilizers', authenticateToken, ownFarm, farmController.getFertilizerApplications);
router.get('/:farmId/pest-scans', authenticateToken, ownFarm, farmController.getPestScans);

router.get('/:farmId/tasks', authenticateToken, ownFarm, taskController.getTasks);
router.post('/:farmId/tasks', authenticateToken, ownFarm, validateRequest(taskSchema), taskController.createTask);
router.post('/:farmId/tasks/generate', authenticateToken, ownFarm, taskController.generateCalendarTasks);
router.put('/:farmId/tasks/:taskId', authenticateToken, ownFarm, taskController.updateTask);
router.patch('/:farmId/tasks/:taskId', authenticateToken, ownFarm, taskController.updateTask);
router.delete('/:farmId/tasks/:taskId', authenticateToken, ownFarm, taskController.deleteTask);

router.get('/:farmId/reports', authenticateToken, ownFarm, reportController.getReports);
router.post('/:farmId/reports', authenticateToken, ownFarm, reportController.generateReport);
router.post('/:farmId/outcome', authenticateToken, ownFarm, validateRequest(outcomeTrackingSchema), reportController.recordOutcome);

module.exports = router;
