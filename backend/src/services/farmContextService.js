const db = require('../db');
const { HttpError } = require('../middleware/errorHandler');
const geocodingService = require('./geocodingService');

/**
 * Farm Context Service:
 * Retrieves complete aggregated real farm context for AI Orchestrator and Decision Engine.
 * Never fabricates missing values; explicitly marks missing fields so that models and UI know what data is available.
 */
class FarmContextService {
  async getFullFarmContext(farmId, userId = null) {
    if (!farmId) {
      throw new HttpError(400, 'Farm ID is required.');
    }

    // 1. Fetch Farm
    const farmRes = await db.query('SELECT * FROM farms WHERE id = $1', [farmId]);
    if (farmRes.rows.length === 0) {
      throw new HttpError(404, 'Farm not found.');
    }
    const farm = farmRes.rows[0];

    // Optional user authorization check
    if (userId && farm.user_id !== userId) {
      const userRes = await db.query('SELECT role FROM users WHERE id = $1', [userId]);
      if (userRes.rows.length === 0 || userRes.rows[0].role !== 'admin') {
        throw new HttpError(403, 'You do not have permission to access this farm.');
      }
    }

    // 2. Fetch Farmer / Owner Profile
    const ownerRes = await db.query('SELECT id, full_name, email, phone, preferred_language FROM users WHERE id = $1', [farm.user_id]);
    const owner = ownerRes.rows[0] || null;

    // 3. Fetch Farm Location details
    const locRes = await db.query('SELECT * FROM farm_locations WHERE farm_id = $1', [farmId]);
    const location = locRes.rows[0] || {
      state: '',
      district: '',
      village: '',
      pin_code: '',
      boundary_geojson: null,
      elevation_m: null,
      agro_climatic_zone: ''
    };

    // Farms saved without GPS get coordinates from their village/district/state.
    if ((farm.latitude == null || farm.longitude == null) && locRes.rows[0]) {
      try {
        await geocodingService.ensureFarmCoordinates(farm, location);
      } catch (err) {
        console.warn('[FarmContext] Could not locate farm:', err.message);
      }
    }

    // 4. Fetch Latest Soil Record
    const soilRes = await db.query(
      'SELECT * FROM soil_records WHERE farm_id = $1 ORDER BY sample_date DESC, created_at DESC LIMIT 1',
      [farmId]
    );
    const latestSoil = soilRes.rows[0] || null;

    // 5. Fetch Active Crop Cycle
    const activeCropRes = await db.query(
      "SELECT * FROM crop_cycles WHERE farm_id = $1 AND status = 'active' ORDER BY sowing_date DESC LIMIT 1",
      [farmId]
    );
    const activeCrop = activeCropRes.rows[0] || null;

    // 6. Fetch Historical Crop Cycles
    const histCropRes = await db.query(
      "SELECT * FROM crop_cycles WHERE farm_id = $1 AND status != 'active' ORDER BY sowing_date DESC LIMIT 5",
      [farmId]
    );
    const historicalCrops = histCropRes.rows;

    // 7. Fetch Recent Fertilizer Applications (for active crop)
    let recentFertilizers = [];
    if (activeCrop) {
      const fertRes = await db.query(
        'SELECT * FROM fertilizer_applications WHERE crop_cycle_id = $1 ORDER BY application_date DESC LIMIT 10',
        [activeCrop.id]
      );
      recentFertilizers = fertRes.rows;
    }

    // 8. Fetch Recent Crop Observations
    let recentObservations = [];
    if (activeCrop) {
      const obsRes = await db.query(
        'SELECT * FROM crop_observations WHERE crop_cycle_id = $1 ORDER BY observation_date DESC LIMIT 5',
        [activeCrop.id]
      );
      recentObservations = obsRes.rows;
    }

    // 9. Fetch Recent Weather Records
    const weatherRes = await db.query(
      'SELECT * FROM weather_records WHERE farm_id = $1 ORDER BY recorded_at DESC LIMIT 7',
      [farmId]
    );
    const recentWeather = weatherRes.rows;

    // 10. Compute Days Since Sowing if active crop exists
    let daysSinceSowing = null;
    if (activeCrop && activeCrop.sowing_date) {
      const sowingTime = new Date(activeCrop.sowing_date).getTime();
      const nowTime = Date.now();
      daysSinceSowing = Math.max(0, Math.floor((nowTime - sowingTime) / (1000 * 60 * 60 * 24)));
    }

    // 11. Check Completeness of Farm Context
    const missingFields = [];
    if (!latestSoil) {
      missingFields.push('Soil Test Record (pH, N, P, K)');
    } else {
      if (latestSoil.ph === null || latestSoil.ph === undefined) missingFields.push('Soil pH');
      if (latestSoil.nitrogen_n === null || latestSoil.nitrogen_n === undefined) missingFields.push('Nitrogen (N)');
      if (latestSoil.phosphorus_p === null || latestSoil.phosphorus_p === undefined) missingFields.push('Phosphorus (P)');
      if (latestSoil.potassium_k === null || latestSoil.potassium_k === undefined) missingFields.push('Potassium (K)');
    }
    if (!activeCrop) {
      missingFields.push('Active Crop Cycle');
    }
    if (farm.latitude == null || farm.longitude == null) {
      missingFields.push('Farm Geographic Coordinates');
    }

    const isComplete = missingFields.length === 0;

    return {
      farmId: farm.id,
      farmName: farm.name,
      locationName: farm.location_name,
      coordinates: {
        latitude: farm.latitude,
        longitude: farm.longitude,
      },
      farmSizeAcres: farm.farm_size_acres,
      soilType: farm.soil_type,
      irrigationType: farm.irrigation_type,
      waterAvailability: farm.water_availability,
      location: {
        state: location.state,
        district: location.district,
        village: location.village,
        pinCode: location.pin_code,
        agroClimaticZone: location.agro_climatic_zone,
      },
      farmer: owner ? {
        id: owner.id,
        name: owner.full_name,
        email: owner.email,
        phone: owner.phone,
        language: owner.preferred_language,
      } : null,
      soil: latestSoil ? {
        id: latestSoil.id,
        sampleDate: latestSoil.sample_date,
        sample_date: latestSoil.sample_date,
        ph: latestSoil.ph,
        pH: latestSoil.ph,
        n: latestSoil.nitrogen_n,
        nitrogen: latestSoil.nitrogen_n,
        nitrogen_n: latestSoil.nitrogen_n,
        p: latestSoil.phosphorus_p,
        phosphorus: latestSoil.phosphorus_p,
        phosphorus_p: latestSoil.phosphorus_p,
        k: latestSoil.potassium_k,
        potassium: latestSoil.potassium_k,
        potassium_k: latestSoil.potassium_k,
        organicCarbon: latestSoil.organic_carbon,
        organic_carbon: latestSoil.organic_carbon,
        electricalConductivity: latestSoil.electrical_conductivity,
        electrical_conductivity: latestSoil.electrical_conductivity,
        moistureContent: latestSoil.moisture_content,
        moisture_content: latestSoil.moisture_content,
        labName: latestSoil.lab_name,
        lab_name: latestSoil.lab_name,
      } : null,
      activeCrop: activeCrop ? {
        id: activeCrop.id,
        cropName: activeCrop.crop_name,
        crop_name: activeCrop.crop_name,
        cropVariety: activeCrop.crop_variety,
        crop_variety: activeCrop.crop_variety,
        variety: activeCrop.crop_variety,
        sowingDate: activeCrop.sowing_date,
        sowing_date: activeCrop.sowing_date,
        growthStage: activeCrop.growth_stage,
        growth_stage: activeCrop.growth_stage,
        targetYield: activeCrop.target_yield,
        target_yield: activeCrop.target_yield,
        targetYieldKg: activeCrop.target_yield,
        areaAcres: activeCrop.area_acres,
        area_acres: activeCrop.area_acres,
        daysSinceSowing,
        days_since_sowing: daysSinceSowing,
      } : null,
      historicalCrops,
      recentFertilizers,
      recentObservations,
      recentWeather,
      contextCompleteness: {
        isComplete,
        missingFields,
        scorePct: Math.round(((5 - missingFields.length) / 5) * 100),
      },
      retrievedAt: new Date().toISOString()
    };
  }
}

module.exports = new FarmContextService();
