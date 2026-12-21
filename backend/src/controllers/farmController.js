const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const farmContextService = require('../services/farmContextService');
const { assertCropCycleInFarm } = require('../middleware/auth');
const { HttpError } = require('../middleware/errorHandler');
const geocodingService = require('../services/geocodingService');

async function loadFarmWithLocation(farmId) {
  const farm = (await db.query('SELECT * FROM farms WHERE id = $1', [farmId])).rows[0];
  if (!farm) return null;
  const location = (await db.query('SELECT * FROM farm_locations WHERE farm_id = $1', [farmId])).rows[0] || null;
  return { ...farm, location };
}

/**
 * Creates a farm and its location. No soil test or crop cycle is invented: the farm starts
 * empty and the UI guides the farmer to add a soil test and a crop cycle.
 */
async function createFarm(req, res, next) {
  try {
    const b = { ...req.body };
    const farmId = `farm-${uuidv4()}`;
    let locatedFrom = null;
    if ((b.latitude == null) !== (b.longitude == null)) {
      throw new HttpError(400, 'Give both latitude and longitude, or leave both empty.');
    }
    if (b.latitude == null) {
      const found = await geocodingService.locate({ village: b.village || b.location_name, district: b.district, state: b.state });
      if (!found) {
        throw new HttpError(400, `Could not find "${[b.village || b.location_name, b.district, b.state].filter(Boolean).join(', ')}" on the map. `
          + 'Check the district and state spelling, or use the GPS button to add the farm location.');
      }
      b.latitude = found.latitude;
      b.longitude = found.longitude;
      locatedFrom = found;
    }
    await db.transaction(async (tx) => {
      const existing = await tx.query('SELECT COUNT(*)::int AS count FROM farms WHERE user_id = $1', [req.user.id]);
      const isPrimary = (existing.rows[0]?.count || 0) === 0;
      await tx.query(
        `INSERT INTO farms (id, user_id, name, location_name, latitude, longitude, farm_size_acres, soil_type, irrigation_type, water_availability, is_primary)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [farmId, req.user.id, b.name, b.location_name, b.latitude, b.longitude, b.farm_size_acres, b.soil_type,
          b.irrigation_type, b.water_availability, isPrimary]
      );
      await tx.query(
        `INSERT INTO farm_locations (id, farm_id, state, district, village, pin_code, agro_climatic_zone)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [`loc-${uuidv4()}`, farmId, b.state, b.district, b.village || null, b.pin_code || null, b.agro_climatic_zone || null]
      );
    });
    res.status(201).json({
      success: true,
      message: 'Farm created. Add a soil test and a crop cycle to enable recommendations.'
        + (locatedFrom ? ` Location found from the ${locatedFrom.precision} (${locatedFrom.label}); use GPS for the exact field position.` : ''),
      located_from: locatedFrom,
      farm: await loadFarmWithLocation(farmId),
    });
  } catch (err) {
    next(err);
  }
}

async function getFarms(req, res, next) {
  try {
    const result = await db.query(
      `SELECT f.*, l.state, l.district, l.village
         FROM farms f LEFT JOIN farm_locations l ON l.farm_id = f.id
        WHERE f.user_id = $1
        ORDER BY f.is_primary DESC, f.created_at ASC`,
      [req.user.id]
    );
    res.json({ success: true, farms: result.rows });
  } catch (err) {
    next(err);
  }
}

async function getFarmById(req, res, next) {
  try {
    res.json({ success: true, farm: await loadFarmWithLocation(req.farm.id) });
  } catch (err) {
    next(err);
  }
}

async function updateFarm(req, res, next) {
  try {
    const b = req.body;
    const farmId = req.farm.id;
    await db.transaction(async (tx) => {
      await tx.query(
        `UPDATE farms SET
           name = COALESCE($1, name), location_name = COALESCE($2, location_name),
           latitude = COALESCE($3, latitude), longitude = COALESCE($4, longitude),
           farm_size_acres = COALESCE($5, farm_size_acres), soil_type = COALESCE($6, soil_type),
           irrigation_type = COALESCE($7, irrigation_type), water_availability = COALESCE($8, water_availability),
           updated_at = CURRENT_TIMESTAMP
         WHERE id = $9`,
        [b.name ?? null, b.location_name ?? null, b.latitude ?? null, b.longitude ?? null, b.farm_size_acres ?? null,
          b.soil_type ?? null, b.irrigation_type ?? null, b.water_availability ?? null, farmId]
      );
      if (b.state || b.district || b.village || b.pin_code) {
        const loc = await tx.query('SELECT id FROM farm_locations WHERE farm_id = $1', [farmId]);
        if (loc.rows.length) {
          await tx.query(
            `UPDATE farm_locations SET state = COALESCE($1, state), district = COALESCE($2, district),
               village = COALESCE($3, village), pin_code = COALESCE($4, pin_code) WHERE farm_id = $5`,
            [b.state ?? null, b.district ?? null, b.village ?? null, b.pin_code ?? null, farmId]
          );
        } else if (b.state && b.district) {
          await tx.query(
            'INSERT INTO farm_locations (id, farm_id, state, district, village, pin_code) VALUES ($1,$2,$3,$4,$5,$6)',
            [`loc-${uuidv4()}`, farmId, b.state, b.district, b.village || null, b.pin_code || null]
          );
        }
      }
    });
    // A farm still without coordinates is located from its village/district/state now.
    const updated = await loadFarmWithLocation(farmId);
    if (updated && (updated.latitude == null || updated.longitude == null)) {
      try {
        await geocodingService.ensureFarmCoordinates(updated, updated.location
          ? { ...updated.location, village: updated.location.village || updated.location_name } : null);
      } catch (err) {
        console.warn('[Farms] Could not locate farm:', err.message);
      }
    }
    res.json({ success: true, message: 'Farm updated successfully', farm: await loadFarmWithLocation(farmId) });
  } catch (err) {
    next(err);
  }
}

async function deleteFarm(req, res, next) {
  try {
    await db.query('DELETE FROM farms WHERE id = $1', [req.farm.id]);
    res.json({ success: true, message: 'Farm deleted' });
  } catch (err) {
    next(err);
  }
}

async function getFarmContext(req, res, next) {
  try {
    const context = await farmContextService.getFullFarmContext(req.farm.id, req.user.id);
    res.json({ success: true, farmContext: context });
  } catch (err) {
    next(err);
  }
}

async function addSoilRecord(req, res, next) {
  try {
    const b = req.body;
    const id = `soil-${uuidv4()}`;
    await db.query(
      `INSERT INTO soil_records (id, farm_id, sample_date, ph, nitrogen_n, phosphorus_p, potassium_k, organic_carbon,
         electrical_conductivity, moisture_content, lab_name, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [id, req.farm.id, b.sample_date, b.ph, b.nitrogen_n, b.phosphorus_p, b.potassium_k, b.organic_carbon ?? null,
        b.electrical_conductivity ?? null, b.moisture_content ?? null, b.lab_name || null, b.notes || null]
    );
    const created = await db.query('SELECT * FROM soil_records WHERE id = $1', [id]);
    res.status(201).json({ success: true, message: 'Soil test recorded', soilRecord: created.rows[0] });
  } catch (err) {
    next(err);
  }
}

async function getSoilRecords(req, res, next) {
  try {
    const records = await db.query('SELECT * FROM soil_records WHERE farm_id = $1 ORDER BY sample_date DESC, created_at DESC', [req.farm.id]);
    res.json({ success: true, soilRecords: records.rows });
  } catch (err) {
    next(err);
  }
}

async function addCropCycle(req, res, next) {
  try {
    const b = req.body;
    const id = `cycle-${uuidv4()}`;
    await db.query(
      `INSERT INTO crop_cycles (id, farm_id, crop_name, crop_variety, sowing_date, growth_stage, target_yield, area_acres, status, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [id, req.farm.id, b.crop_name, b.crop_variety || null, b.sowing_date, b.growth_stage, b.target_yield ?? null,
        b.area_acres, b.status || 'active', b.notes || null]
    );
    const created = await db.query('SELECT * FROM crop_cycles WHERE id = $1', [id]);
    res.status(201).json({ success: true, message: 'Crop cycle created', cropCycle: created.rows[0] });
  } catch (err) {
    next(err);
  }
}

async function getCropCycles(req, res, next) {
  try {
    const records = await db.query('SELECT * FROM crop_cycles WHERE farm_id = $1 ORDER BY sowing_date DESC', [req.farm.id]);
    res.json({ success: true, cropCycles: records.rows });
  } catch (err) {
    next(err);
  }
}

async function updateCropCycle(req, res, next) {
  try {
    const { cycleId } = req.params;
    await assertCropCycleInFarm(cycleId, req.farm.id);
    const b = req.body;
    await db.query(
      `UPDATE crop_cycles SET growth_stage = COALESCE($1, growth_stage), status = COALESCE($2, status),
         target_yield = COALESCE($3, target_yield), notes = COALESCE($4, notes), updated_at = CURRENT_TIMESTAMP
       WHERE id = $5 AND farm_id = $6`,
      [b.growth_stage ?? null, b.status ?? null, b.target_yield ?? null, b.notes ?? null, cycleId, req.farm.id]
    );
    const updated = await db.query('SELECT * FROM crop_cycles WHERE id = $1 AND farm_id = $2', [cycleId, req.farm.id]);
    res.json({ success: true, message: 'Crop cycle updated', cropCycle: updated.rows[0] });
  } catch (err) {
    next(err);
  }
}

async function addFertilizerApplication(req, res, next) {
  try {
    const b = req.body;
    await assertCropCycleInFarm(b.crop_cycle_id, req.farm.id);
    const id = `fert-app-${uuidv4()}`;
    await db.query(
      `INSERT INTO fertilizer_applications (id, crop_cycle_id, application_date, fertilizer_type, quantity_kg, method, growth_stage)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, b.crop_cycle_id, b.application_date, b.fertilizer_type, b.quantity_kg, b.method, b.growth_stage || null]
    );
    const created = await db.query('SELECT * FROM fertilizer_applications WHERE id = $1', [id]);
    res.status(201).json({ success: true, message: 'Fertilizer application recorded', fertilizerApplication: created.rows[0] });
  } catch (err) {
    next(err);
  }
}

async function getFertilizerApplications(req, res, next) {
  try {
    const result = await db.query(
      `SELECT fa.*, cc.crop_name, cc.crop_variety
         FROM fertilizer_applications fa
         JOIN crop_cycles cc ON fa.crop_cycle_id = cc.id
        WHERE cc.farm_id = $1
        ORDER BY fa.application_date DESC`,
      [req.farm.id]
    );
    res.json({ success: true, fertilizerApplications: result.rows });
  } catch (err) {
    next(err);
  }
}

async function getPestScans(req, res, next) {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const result = await db.query(
      `SELECT id, crop_cycle_id, image_url, dominant_pest AS pest_group, likely_species, confidence,
              model_version, created_at
         FROM pest_scans WHERE farm_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [req.farm.id, limit]
    );
    res.json({ success: true, pestScans: result.rows });
  } catch (err) {
    next(err);
  }
}
module.exports = {
  getPestScans,
  createFarm,
  getFarms,
  getFarmById,
  updateFarm,
  deleteFarm,
  getFarmContext,
  addSoilRecord,
  getSoilRecords,
  addCropCycle,
  getCropCycles,
  updateCropCycle,
  addFertilizerApplication,
  getFertilizerApplications,
};
