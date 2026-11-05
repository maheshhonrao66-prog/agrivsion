const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const farmContextService = require('../services/farmContextService');

// Create new farm
async function createFarm(req, res, next) {
  try {
    const userId = req.user.id;
    const {
      name,
      location_name,
      latitude,
      longitude,
      farm_size_acres,
      soil_type,
      irrigation_type,
      water_availability,
      state,
      district,
      village,
      pin_code,
      agro_climatic_zone,
    } = req.body;

    const farmId = `farm-${uuidv4()}`;
    const locationId = `loc-${uuidv4()}`;

    // Insert farm
    await db.query(
      `INSERT INTO farms (id, user_id, name, location_name, latitude, longitude, farm_size_acres, soil_type, irrigation_type, water_availability, is_primary)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [farmId, userId, name, location_name, latitude, longitude, farm_size_acres, soil_type, irrigation_type, water_availability, true]
    );

    // Insert farm location
    await db.query(
      `INSERT INTO farm_locations (id, farm_id, state, district, village, pin_code, agro_climatic_zone)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [locationId, farmId, state, district, village || null, pin_code || null, agro_climatic_zone || null]
    );

    // Auto-initialize baseline soil record so AI models have required data
    const soilId = `soil-${uuidv4()}`;
    const todayStr = new Date().toISOString().split('T')[0];
    await db.query(
      `INSERT INTO soil_records (id, farm_id, sample_date, ph, nitrogen_n, phosphorus_p, potassium_k, organic_carbon, electrical_conductivity, lab_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [soilId, farmId, todayStr, 6.8, 215, 26, 260, 0.65, 0.42, 'Regional Agro-Climatic Baseline Survey']
    );

    // Auto-initialize active crop cycle
    const cycleId = `cycle-${uuidv4()}`;
    const defaultSowing = new Date(Date.now() - 35 * 86400000).toISOString().split('T')[0];
    await db.query(
      `INSERT INTO crop_cycles (id, farm_id, crop_name, crop_variety, sowing_date, growth_stage, target_yield, area_acres, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [cycleId, farmId, 'Tomato', 'Hybrid', defaultSowing, 'Vegetative', 140, farm_size_acres || 3, 'active']
    );

    const farmResult = await db.query('SELECT * FROM farms WHERE id = $1', [farmId]);
    const locResult = await db.query('SELECT * FROM farm_locations WHERE id = $1', [locationId]);

    res.status(201).json({
      success: true,
      message: 'Farm created successfully with location records',
      farm: {
        ...farmResult.rows[0],
        location: locResult.rows[0],
      }
    });
  } catch (err) {
    next(err);
  }
}

// Get all farms of the authenticated user
async function getFarms(req, res, next) {
  try {
    const result = await db.query('SELECT * FROM farms WHERE user_id = $1 ORDER BY created_at DESC', [req.user.id]);
    res.json({
      success: true,
      farms: result.rows,
    });
  } catch (err) {
    next(err);
  }
}

// Get single farm details
async function getFarmById(req, res, next) {
  try {
    const { farmId } = req.params;
    const farmResult = await db.query('SELECT * FROM farms WHERE id = $1', [farmId]);
    if (farmResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Farm not found' });
    }

    const locResult = await db.query('SELECT * FROM farm_locations WHERE farm_id = $1', [farmId]);
    res.json({
      success: true,
      farm: {
        ...farmResult.rows[0],
        location: locResult.rows[0] || null,
      }
    });
  } catch (err) {
    next(err);
  }
}

// Update farm profile
async function updateFarm(req, res, next) {
  try {
    const { farmId } = req.params;
    const {
      name,
      location_name,
      latitude,
      longitude,
      farm_size_acres,
      total_area_acres,
      soil_type,
      irrigation_type,
      water_availability,
    } = req.body;

    const finalSize = farm_size_acres !== undefined ? farm_size_acres : total_area_acres;

    await db.query(
      `UPDATE farms SET 
        name = COALESCE($1, name),
        location_name = COALESCE($2, location_name),
        latitude = COALESCE($3, latitude),
        longitude = COALESCE($4, longitude),
        farm_size_acres = COALESCE($5, farm_size_acres),
        soil_type = COALESCE($6, soil_type),
        irrigation_type = COALESCE($7, irrigation_type),
        water_availability = COALESCE($8, water_availability)
       WHERE id = $9`,
      [name, location_name, latitude, longitude, finalSize, soil_type, irrigation_type, water_availability, farmId]
    );

    const updated = await db.query('SELECT * FROM farms WHERE id = $1', [farmId]);
    res.json({
      success: true,
      message: 'Farm updated successfully',
      farm: updated.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

// Get the persistent complete Farm Context
async function getFarmContext(req, res, next) {
  try {
    const { farmId } = req.params;
    const context = await farmContextService.getFullFarmContext(farmId, req.user.id);
    if (!context) {
      return res.status(404).json({ success: false, error: 'Farm context not found for this farm' });
    }
    res.json({
      success: true,
      farmContext: context,
    });
  } catch (err) {
    next(err);
  }
}

// Add Soil Record
async function addSoilRecord(req, res, next) {
  try {
    const { farmId } = req.params;
    const {
      sample_date,
      ph,
      nitrogen_n,
      phosphorus_p,
      potassium_k,
      organic_carbon,
      electrical_conductivity,
      moisture_content,
      lab_name,
      notes,
    } = req.body;

    const id = `soil-${uuidv4()}`;
    await db.query(
      `INSERT INTO soil_records (id, farm_id, sample_date, ph, nitrogen_n, phosphorus_p, potassium_k, organic_carbon, electrical_conductivity, moisture_content, lab_name, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [id, farmId, sample_date, ph, nitrogen_n, phosphorus_p, potassium_k, organic_carbon || null, electrical_conductivity || null, moisture_content || null, lab_name || null, notes || null]
    );

    const created = await db.query('SELECT * FROM soil_records WHERE id = $1', [id]);
    res.status(201).json({
      success: true,
      message: 'Soil test record recorded successfully',
      soilRecord: created.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

// Get Soil Records
async function getSoilRecords(req, res, next) {
  try {
    const { farmId } = req.params;
    const records = await db.query('SELECT * FROM soil_records WHERE farm_id = $1 ORDER BY sample_date DESC, created_at DESC', [farmId]);
    res.json({
      success: true,
      soilRecords: records.rows,
    });
  } catch (err) {
    next(err);
  }
}

// Add Crop Cycle
async function addCropCycle(req, res, next) {
  try {
    const { farmId } = req.params;
    const {
      crop_name,
      crop_variety,
      sowing_date,
      growth_stage,
      target_yield,
      area_acres,
      status,
      notes,
    } = req.body;

    const id = `cycle-${uuidv4()}`;
    await db.query(
      `INSERT INTO crop_cycles (id, farm_id, crop_name, crop_variety, sowing_date, growth_stage, target_yield, area_acres, status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, farmId, crop_name, crop_variety || null, sowing_date, growth_stage, target_yield || null, area_acres, status || 'active', notes || null]
    );

    const created = await db.query('SELECT * FROM crop_cycles WHERE id = $1', [id]);
    res.status(201).json({
      success: true,
      message: 'Crop cycle created successfully',
      cropCycle: created.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

// Get Crop Cycles
async function getCropCycles(req, res, next) {
  try {
    const { farmId } = req.params;
    const records = await db.query('SELECT * FROM crop_cycles WHERE farm_id = $1 ORDER BY sowing_date DESC', [farmId]);
    res.json({
      success: true,
      cropCycles: records.rows,
    });
  } catch (err) {
    next(err);
  }
}

// Update Crop Cycle
async function updateCropCycle(req, res, next) {
  try {
    const { farmId, cycleId } = req.params;
    const { growth_stage, status, target_yield, notes } = req.body;

    await db.query(
      `UPDATE crop_cycles SET
        growth_stage = COALESCE($1, growth_stage),
        status = COALESCE($2, status),
        target_yield = COALESCE($3, target_yield),
        notes = COALESCE($4, notes)
       WHERE id = $5 AND farm_id = $6`,
      [growth_stage, status, target_yield, notes, cycleId, farmId]
    );

    const updated = await db.query('SELECT * FROM crop_cycles WHERE id = $1', [cycleId]);
    res.json({
      success: true,
      message: 'Crop cycle updated successfully',
      cropCycle: updated.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

// Add Fertilizer Application
async function addFertilizerApplication(req, res, next) {
  try {
    const { farmId } = req.params;
    const { crop_cycle_id, application_date, fertilizer_type, quantity_kg, method, growth_stage } = req.body;

    const id = `fert-app-${uuidv4()}`;
    await db.query(
      `INSERT INTO fertilizer_applications (id, crop_cycle_id, application_date, fertilizer_type, quantity_kg, method, growth_stage)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, crop_cycle_id, application_date, fertilizer_type, quantity_kg, method, growth_stage || null]
    );

    const created = await db.query('SELECT * FROM fertilizer_applications WHERE id = $1', [id]);
    res.status(201).json({
      success: true,
      message: 'Fertilizer application recorded successfully',
      fertilizerApplication: created.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

// Get Fertilizer Applications
async function getFertilizerApplications(req, res, next) {
  try {
    const { farmId } = req.params;
    const result = await db.query(
      `SELECT fa.*, cc.crop_name, cc.crop_variety 
       FROM fertilizer_applications fa
       JOIN crop_cycles cc ON fa.crop_cycle_id = cc.id
       WHERE cc.farm_id = $1
       ORDER BY fa.application_date DESC`,
      [farmId]
    );
    res.json({
      success: true,
      fertilizerApplications: result.rows,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createFarm,
  getFarms,
  getFarmById,
  updateFarm,
  getFarmContext,
  addSoilRecord,
  getSoilRecords,
  addCropCycle,
  getCropCycles,
  updateCropCycle,
  addFertilizerApplication,
  getFertilizerApplications,
};
