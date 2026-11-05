/**
 * AgriVision AI - Automated Integration & E2E Verification Suite
 * Tests Auth, Farm Context, ML Modules, Real Weather, Decision Engine, and Outcome Tracking.
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:5000';
let authToken = '';
let testUserId = '';
let testFarmId = '';
let testCycleId = '';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

async function runTest(name, fn) {
  totalTests++;
  process.stdout.write(`[TEST] ${name} ... `);
  try {
    await fn();
    passedTests++;
    console.log('âœ… PASSED');
  } catch (err) {
    failedTests++;
    console.log('âŒ FAILED');
    console.error(`       Error: ${err.response?.data?.error || err.response?.data?.message || err.message}`);
    if (err.response?.data?.details) {
      console.error('       Details:', JSON.stringify(err.response.data.details));
    }
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}

async function runAllTests() {
  console.log('====================================================');
  console.log('ðŸ§ª Starting AgriVision AI End-to-End Test Suite');
  console.log(`ðŸŒ Target: ${BASE_URL}`);
  console.log('====================================================\n');

  // 1. Health Checks
  await runTest('GET /health returns 200 OK', async () => {
    const res = await axios.get(`${BASE_URL}/health`);
    assert(res.status === 200, 'Status code should be 200');
    assert(res.data.status === 'healthy', 'Status should be healthy');
  });

  await runTest('GET /api/health verifies component status', async () => {
    const res = await axios.get(`${BASE_URL}/api/health`);
    assert(res.status === 200, 'Status code should be 200');
    assert(res.data.components.api === 'healthy', 'API should be healthy');
    assert(res.data.evidenceIntegrity.includes('STRICT_EVIDENCE_FIRST'), 'Strict evidence-first active');
  });

  // 2. Authentication Flow
  const testEmail = `farmer_${Date.now()}@agrivision.io`;
  const testPassword = 'SecureFarmPassword2026!';

  await runTest('POST /api/auth/register creates new farmer account', async () => {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      email: testEmail,
      password: testPassword,
      full_name: 'Ramesh Patel',
      phone: '+919876543210',
      role: 'farmer',
      preferred_language: 'en'
    });
    assert(res.status === 201, 'Status code should be 201');
    assert(res.data.token, 'Should return JWT token');
    assert(res.data.user.email === testEmail.toLowerCase(), 'Email matches');
    authToken = res.data.token;
    testUserId = res.data.user.id;
  });

  await runTest('POST /api/auth/register rejects duplicate email', async () => {
    try {
      await axios.post(`${BASE_URL}/api/auth/register`, {
        email: testEmail,
        password: testPassword,
        full_name: 'Duplicate Ramesh'
      });
      assert(false, 'Should have failed with 409');
    } catch (err) {
      assert(err.response?.status === 409, 'Expected 409 Conflict');
    }
  });

  await runTest('POST /api/auth/login succeeds with valid credentials', async () => {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      email: testEmail,
      password: testPassword
    });
    assert(res.status === 200, 'Status code should be 200');
    assert(res.data.token, 'Should return token');
    authToken = res.data.token;
  });

  await runTest('GET /api/auth/me returns authenticated farmer profile', async () => {
    const res = await axios.get(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.user.id === testUserId, 'User ID matches');
  });

  // 3. Farm Creation & Persistent Farm Context
  await runTest('POST /api/farms creates farm with geographical coordinates', async () => {
    const res = await axios.post(`${BASE_URL}/api/farms`, {
      name: 'Green Acres Farm',
      location_name: 'Baramati, Pune',
      latitude: 18.1519,
      longitude: 74.5772,
      farm_size_acres: 5.5,
      soil_type: 'Black',
      irrigation_type: 'Drip',
      water_availability: 'High',
      state: 'Maharashtra',
      district: 'Pune',
      village: 'Baramati',
      pin_code: '413102',
      agro_climatic_zone: 'Western Plateau & Hills'
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 201, 'Status should be 201');
    assert(res.data.farm.id, 'Should have farm id');
    testFarmId = res.data.farm.id;
  });

  await runTest('POST /api/farms/:id/soil records scientific soil test values', async () => {
    const res = await axios.post(`${BASE_URL}/api/farms/${testFarmId}/soil`, {
      farm_id: testFarmId,
      sample_date: '2026-09-15',
      ph: 6.8,
      nitrogen_n: 215.0,
      phosphorus_p: 28.5,
      potassium_k: 240.0,
      organic_carbon: 0.65,
      electrical_conductivity: 0.42,
      moisture_content: 22.0,
      lab_name: 'Agricultural University Soil Testing Lab'
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 201, 'Status should be 201');
    assert(res.data.soilRecord.nitrogen_n === 215.0, 'N record matches');
  });

  await runTest('POST /api/farms/:id/crop-cycles registers active crop cycle', async () => {
    const res = await axios.post(`${BASE_URL}/api/farms/${testFarmId}/crop-cycles`, {
      farm_id: testFarmId,
      crop_name: 'Tomato',
      crop_variety: 'Abhinav Hybrid',
      sowing_date: '2026-08-20',
      growth_stage: 'Vegetative',
      target_yield: 120.0,
      area_acres: 3.5,
      status: 'active'
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 201, 'Status should be 201');
    testCycleId = res.data.cropCycle.id;
  });

  await runTest('GET /api/farms/:id/context returns complete persistent Farm Context', async () => {
    const res = await axios.get(`${BASE_URL}/api/farms/${testFarmId}/context`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.farmContext.soil.ph === 6.8, 'Soil pH matches');
    assert(res.data.farmContext.activeCrop.cropName === 'Tomato', 'Active crop matches');
    assert(res.data.farmContext.contextCompleteness.isComplete === true, 'Farm context should be complete');
  });

  // 4. Weather service reports live data or explicit unavailability
  await runTest('GET /api/ai/weather/:farmId does not substitute synthetic weather', async () => {
    const res = await axios.get(`${BASE_URL}/api/ai/weather/${testFarmId}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    if (res.data.weather.status === 'DATA_UNAVAILABLE') {
      assert(res.data.weather.current === null, 'Unavailable weather has no fabricated current conditions');
      assert(res.data.weather.dailyForecast.length === 0, 'Unavailable weather has no fabricated forecast');
    } else {
      assert(res.data.weather.source === 'Open-Meteo High-Resolution Numerical Weather Prediction', 'Live provider source is identified');
      assert(Number.isFinite(res.data.weather.current.temperatureC), 'Provider temperature is numeric');
    }
  });

  // 5. ML Predictions
  await runTest('POST /api/ai/crop-recommendation runs with explicit soil and climate inputs', async () => {
    const res = await axios.post(`${BASE_URL}/api/ai/crop-recommendation`, {
      farm_id: testFarmId,
      soil_nitrogen: 210,
      soil_phosphorus: 25,
      soil_potassium: 280,
      soil_ph: 6.8,
      rainfall_mm: 750,
      temperature_c: 27.5,
      humidity_pct: 65,
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.top_crop, 'Top recommended crop identified');
    assert(res.data.evidence.module === 'crop_recommendation', 'Evidence attached');
    assert(res.data.topCropConfidence > 0, 'Model confidence > 0');
  });

  await runTest('POST /api/ai/crop-recommendation rejects missing climate inputs', async () => {
    const res = await axios.post(`${BASE_URL}/api/ai/crop-recommendation`, {
      soil_nitrogen: 210,
      soil_phosphorus: 25,
      soil_potassium: 280,
      soil_ph: 6.8,
    }, {
      headers: { Authorization: `Bearer ${authToken}` },
      validateStatus: () => true,
    });
    assert(res.status === 422, 'Missing required input should return 422');
    assert(res.data.missing_fields.includes('temperature'), 'Missing temperature is identified');
  });

  await runTest('POST /api/ai/fertilizer-advisor calculates from explicit soil and yield inputs', async () => {
    const res = await axios.post(`${BASE_URL}/api/ai/fertilizer-advisor`, {
      farm_id: testFarmId,
      crop_name: 'Tomato',
      growth_stage: 'Vegetative',
      target_yield: 15000.0,
      farm_area_acres: 3.5,
      soil_n: 210,
      soil_p: 25,
      soil_k: 280,
      soil_ph: 6.8,
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.fertilizer_recommendation.urea_kg > 0, 'Urea kg calculated');
    assert(res.data.evidence.algorithm.includes('STCR'), 'STCR evidence attached');
  });

  await runTest('POST /api/ai/disease-scan processes uploaded image through CV vision classifier', async () => {
    // Generate valid green canvas test image (128x128 PNG)
    const FormData = require('form-data');
    const form = new FormData();
    
    // Create a 128x128 test image buffer
    const testImgPath = path.join(__dirname, 'test_foliage.jpg');
    const buf = fs.existsSync(testImgPath) 
      ? fs.readFileSync(testImgPath) 
      : Buffer.from("ffd8ffe000104a46494600010101006000600000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffc0000b080064006401012200ffda0008010100003f007f00ffd9", "hex");

    form.append('image', buf, { filename: 'tomato_leaf.jpg', contentType: 'image/jpeg' });
    form.append('farm_id', testFarmId);

    const res = await axios.post(`${BASE_URL}/api/ai/disease-scan`, form, {
      headers: {
        Authorization: `Bearer ${authToken}`,
        ...form.getHeaders()
      },
      validateStatus: () => true
    });
    assert(res.status === 200, 'Disease scan should return 200 OK');
    assert(res.data.detected_disease || res.data.is_valid_leaf !== undefined, 'Detection response returned');
  });

  await runTest('POST /api/ai/pest-scan performs YOLO object detection with bounding boxes', async () => {
    const FormData = require('form-data');
    const form = new FormData();
    const testImgPath = path.join(__dirname, 'test_foliage.jpg');
    const buf = fs.existsSync(testImgPath) 
      ? fs.readFileSync(testImgPath) 
      : Buffer.from("ffd8ffe000104a46494600010101006000600000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffc0000b080064006401012200ffda0008010100003f007f00ffd9", "hex");

    form.append('image', buf, { filename: 'pest_sample.jpg', contentType: 'image/jpeg' });
    form.append('farm_id', testFarmId);

    const res = await axios.post(`${BASE_URL}/api/ai/pest-scan`, form, {
      headers: {
        Authorization: `Bearer ${authToken}`,
        ...form.getHeaders()
      },
      validateStatus: () => true
    });
    assert(res.status === 200, 'Pest scan should return 200 OK');
    assert(res.data.pest_count !== undefined, 'Pest count returned');
  });

  await runTest('POST /api/ai/weed-scan calculates Excess Green canopy coverage ratio', async () => {
    const FormData = require('form-data');
    const form = new FormData();
    const testImgPath = path.join(__dirname, 'test_foliage.jpg');
    const buf = fs.existsSync(testImgPath) 
      ? fs.readFileSync(testImgPath) 
      : Buffer.from("ffd8ffe000104a46494600010101006000600000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffc0000b080064006401012200ffda0008010100003f007f00ffd9", "hex");

    form.append('image', buf, { filename: 'weed_canopy.jpg', contentType: 'image/jpeg' });
    form.append('farm_id', testFarmId);

    const res = await axios.post(`${BASE_URL}/api/ai/weed-scan`, form, {
      headers: {
        Authorization: `Bearer ${authToken}`,
        ...form.getHeaders()
      }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.weed_coverage_pct !== undefined, 'Weed coverage pct returned');
    assert(res.data.density_level !== undefined, 'Density level classified');
    assert(res.data.evidence.module === 'weed_detection', 'Evidence attached');
  });

  await runTest('POST /api/ai/universal-scan executes multi-task pipeline with sub-analyses breakdown', async () => {
    const FormData = require('form-data');
    const form = new FormData();
    const testImgPath = path.join(__dirname, 'test_foliage.jpg');
    const buf = fs.existsSync(testImgPath) 
      ? fs.readFileSync(testImgPath) 
      : Buffer.from("ffd8ffe000104a46494600010101006000600000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffc0000b080064006401012200ffda0008010100003f007f00ffd9", "hex");

    form.append('image', buf, { filename: 'universal_specimen.jpg', contentType: 'image/jpeg' });
    form.append('farm_id', testFarmId);

    const res = await axios.post(`${BASE_URL}/api/ai/universal-scan`, form, {
      headers: {
        Authorization: `Bearer ${authToken}`,
        ...form.getHeaders()
      }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.scan, 'Scan result object present');
    assert(res.data.scan.subAnalyses, 'Sub-analyses present');
    assert(res.data.scan.subAnalyses.disease.timestamp, 'Disease sub-analysis timestamp present');
    assert(res.data.scan.subAnalyses.pest.timestamp, 'Pest sub-analysis timestamp present');
    assert(res.data.scan.subAnalyses.weed.timestamp, 'Weed sub-analysis timestamp present');
    assert(res.data.scan.recommendedAction, 'Consolidated recommendations present');
  });

  await runTest('POST /api/ai/disease-scan rejects missing image with 400 Bad Request', async () => {
    try {
      await axios.post(`${BASE_URL}/api/ai/disease-scan`, {}, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      assert(false, 'Should have failed with 400');
    } catch (err) {
      assert(err.response?.status === 400, 'Expected 400 Bad Request');
    }
  });

  await runTest('POST /api/ai/yield-prediction uses explicit weather and applied nutrient inputs', async () => {
    const res = await axios.post(`${BASE_URL}/api/ai/yield-prediction`, {
      farm_id: testFarmId,
      crop_cycle_id: testCycleId,
      crop_name: 'Tomato',
      area_acres: 2,
      rainfall_mm: 680,
      temp_c: 26.5,
      n_applied: 60,
      p_applied: 25,
      k_applied: 30,
      soil_type: 'Black',
      irrigation_type: 'Drip',
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.predicted_yield_kg_per_acre > 0, 'Yield predicted');
    assert(res.data.lower_bound < res.data.upper_bound, 'Confidence bounds valid');
    assert(res.data.r2_score > 0.8, 'R2 score verified');
  });

  await runTest('POST /api/ai/yield-prediction rejects missing measured features', async () => {
    const res = await axios.post(`${BASE_URL}/api/ai/yield-prediction`, {
      crop_name: 'Tomato',
      area_acres: 2,
    }, {
      headers: { Authorization: `Bearer ${authToken}` },
      validateStatus: () => true,
    });
    assert(res.status === 422, 'Missing yield features should return 422');
    assert(res.data.missing_fields.includes('n_applied'), 'Missing fertilizer application is named');
  });

  await runTest('POST /api/ai/harvest-prediction computes a window from explicit weather inputs', async () => {
    const res = await axios.post(`${BASE_URL}/api/ai/harvest-prediction`, {
      farm_id: testFarmId,
      crop_cycle_id: testCycleId,
      sowing_date: '2026-09-01',
      crop_name: 'Tomato',
      current_temp_c: 27,
      seven_day_gdd_rate: 84,
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.estimated_harvest_date, 'Harvest date estimated');
    assert(Number.isInteger(res.data.maturity_window.window_days), 'Maturity window is an integer day count');
    assert(res.data.maturity_window.window_days >= 6 && res.data.maturity_window.window_days <= 16, 'Maturity window stays within configured bounds');
  });

  // 6. What Should I Do Today? Farm Copilot
  await runTest('GET /api/ai/copilot/:farmId synthesizes ranked daily recommendations with evidence', async () => {
    const res = await axios.get(`${BASE_URL}/api/ai/copilot/${testFarmId}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.copilot.recommendations.length > 0, 'Recommendations generated');
    const firstRec = res.data.copilot.recommendations[0];
    assert(['prediction', 'observation', 'calculated_action'].includes(firstRec.type), 'Recommendation type classified');
    assert(firstRec.evidence.source, 'Evidence source attached');
  });

  // 7. Market Observations & Forecasting
  await runTest('GET /api/ai/market/observations returns only persisted source-linked records', async () => {
    const res = await axios.get(`${BASE_URL}/api/ai/market/observations?commodity=DragonFruit`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(Array.isArray(res.data.observations), 'Observations are returned as an array');
    assert(res.data.observations.length === 0, 'No synthetic observations are substituted for missing source data');
  });

  await runTest('GET /api/ai/market/forecast/DragonFruit reports unavailable without verified history', async () => {
    const res = await axios.get(`${BASE_URL}/api/ai/market/forecast/DragonFruit`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.forecast.available === false, 'Forecast is unavailable without validated input history');
    assert(res.data.forecast.error, 'Unavailable reason is explicit');
  });

  // 8. Profit Analysis & Deterministic Math
  await runTest('POST /api/ai/profit/calculate computes deterministic revenue, profit & ROI', async () => {
    const res = await axios.post(`${BASE_URL}/api/ai/profit/calculate`, {
      farm_id: testFarmId,
      crop_cycle_id: testCycleId,
      seed_cost: 4500,
      fertilizer_cost: 6500,
      pesticide_cost: 3000,
      labor_cost: 8000,
      irrigation_machinery_cost: 3500,
      other_costs: 1500,
      estimated_yield_kg: 8500,
      market_price_per_kg: 18.0
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    const p = res.data.profitAnalysis;
    assert(p.total_cost === 27000, 'Total cost calculated exactly (27,000)');
    assert(p.projected_revenue === 153000, 'Revenue calculated exactly (8500 * 18 = 153,000)');
    assert(p.projected_profit === 126000, 'Net profit calculated exactly (153,000 - 27,000 = 126,000)');
    assert(p.roi_percentage > 400, 'ROI percentage mathematically derived');
  });

  // 9. Outcome Tracking (Actual yield + actual harvest date)
  await runTest('POST /api/farms/:id/outcome records ground truth outcome and calculates error', async () => {
    const res = await axios.post(`${BASE_URL}/api/farms/${testFarmId}/outcome`, {
      crop_cycle_id: testCycleId,
      actual_yield_kg_per_acre: 1150.0,
      actual_harvest_date: '2026-11-20'
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.yieldOutcome.errorPercentage !== undefined, 'Error percentage calculated');
  });

  // 10. Reports Archive
  await runTest('GET /api/farms/:id/reports returns complete audit trail of predictions', async () => {
    const res = await axios.get(`${BASE_URL}/api/farms/${testFarmId}/reports`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert(res.status === 200, 'Status should be 200');
    assert(res.data.predictionHistory.length > 0, 'Audit history populated');
  });

  console.log('\n====================================================');
  console.log(`ðŸ“Š Test Summary: ${passedTests}/${totalTests} Passed (${failedTests} Failed)`);
  if (failedTests === 0) {
    console.log('ðŸŽ‰ ALL INTEGRATION & END-TO-END TESTS PASSED SUCCESSFULLY!');
  } else {
    console.log('âš ï¸ Some tests failed. Please review the errors above.');
  }
  console.log('====================================================');
  if (failedTests > 0) process.exitCode = 1;
}

runAllTests();
