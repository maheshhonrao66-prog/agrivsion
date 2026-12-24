/**
 * AgriVision end-to-end API suite.
 * Requires the backend (default http://localhost:5000) and the ML service to be running.
 * For the admin test, start the backend with ADMIN_EMAILS containing ADMIN_TEST_EMAIL.
 *
 *   BASE_URL=http://localhost:5000 ADMIN_TEST_EMAIL=admin_e2e@example.com node tests/run-tests.js
 */
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const FormData = require('form-data');

const BASE_URL = process.env.BASE_URL || 'http://localhost:5000';
const ADMIN_EMAIL = process.env.ADMIN_TEST_EMAIL || 'admin_e2e@example.com';
const api = axios.create({ baseURL: BASE_URL, validateStatus: () => true, timeout: 90000 });

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  process.stdout.write(`- ${name} ... `);
  try {
    await fn();
    passed++;
    console.log('PASS');
  } catch (err) {
    failed++;
    failures.push(name);
    console.log('FAIL');
    console.log(`    ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}

function expectStatus(res, codes, label = '') {
  const list = Array.isArray(codes) ? codes : [codes];
  assert(list.includes(res.status), `${label} expected HTTP ${list.join('/')} got ${res.status}: ${JSON.stringify(res.data).slice(0, 300)}`);
}

const auth = (token) => ({ headers: { Authorization: `Bearer ${token}` } });
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

function imageForm(file, fields = {}) {
  const form = new FormData();
  form.append('image', fs.readFileSync(file), { filename: path.basename(file), contentType: 'image/jpeg' });
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return form;
}

async function register(email, extra = {}) {
  const res = await api.post('/api/auth/register', {
    email, password: 'Str0ngPassword!', full_name: 'Test Farmer', preferred_language: 'en', ...extra,
  });
  return res;
}

async function main() {
  console.log(`AgriVision E2E suite -> ${BASE_URL}\n`);
  const stamp = Date.now();
  const farmerEmail = `farmer_${stamp}@example.com`;
  const otherEmail = `other_${stamp}@example.com`;
  let token = '';
  let otherToken = '';
  let farmId = '';
  let otherFarmId = '';
  let cycleId = '';

  // ---------------- health
  await test('GET /health', async () => {
    const r = await api.get('/health');
    expectStatus(r, 200);
    assert(r.data.status === 'healthy');
  });

  await test('GET /api/health reports database driver and ML status', async () => {
    const r = await api.get('/api/health');
    expectStatus(r, 200);
    assert(/connected/.test(r.data.components.database), `db: ${r.data.components.database}`);
    assert(['connected', 'degraded'].includes(r.data.components.mlService), `ml: ${r.data.components.mlService}`);
  });

  // ---------------- auth
  await test('register ignores a client-supplied admin role', async () => {
    const r = await register(farmerEmail, { role: 'admin' });
    expectStatus(r, 201);
    assert(r.data.user.role === 'farmer', `role was ${r.data.user.role}`);
    token = r.data.token;
  });

  await test('register rejects short passwords', async () => {
    const r = await api.post('/api/auth/register', { email: `x_${stamp}@example.com`, password: 'short', full_name: 'X Y' });
    expectStatus(r, 400);
  });

  await test('register rejects duplicate email', async () => {
    expectStatus(await register(farmerEmail), 409);
  });

  await test('login with wrong password is rejected', async () => {
    expectStatus(await api.post('/api/auth/login', { email: farmerEmail, password: 'wrong-password' }), 401);
  });

  await test('login and /me', async () => {
    const r = await api.post('/api/auth/login', { email: farmerEmail, password: 'Str0ngPassword!' });
    expectStatus(r, 200);
    token = r.data.token;
    const me = await api.get('/api/auth/me', auth(token));
    expectStatus(me, 200);
    assert(me.data.user.email === farmerEmail);
  });

  await test('forged token is rejected', async () => {
    expectStatus(await api.get('/api/auth/me', auth(`${token}x`)), 401);
  });

  // ---------------- admin
  await test('admin overview is forbidden for farmers', async () => {
    expectStatus(await api.get('/api/ai/admin/overview', auth(token)), 403);
  });

  await test('ADMIN_EMAILS account gets admin role and overview access', async () => {
    let r = await register(ADMIN_EMAIL);
    if (r.status === 409) r = await api.post('/api/auth/login', { email: ADMIN_EMAIL, password: 'Str0ngPassword!' });
    assert([200, 201].includes(r.status), `admin login ${r.status}`);
    assert(r.data.user.role === 'admin', `role ${r.data.user.role} (is ADMIN_EMAILS set on the server?)`);
    const o = await api.get('/api/ai/admin/overview', auth(r.data.token));
    expectStatus(o, 200);
    assert(typeof o.data.stats.totalUsers === 'number');
  });

  // ---------------- farms
  await test('farm without GPS in an unknown place is refused (no invented location)', async () => {
    const r = await api.post('/api/farms', {
      name: 'No Coords', location_name: 'Qzxv', farm_size_acres: 2, soil_type: 'Black', irrigation_type: 'Drip', state: 'Maharashtra', district: 'Qwertyabad',
    }, auth(token));
    expectStatus(r, 400);
  });

  await test('create farm: no soil test or crop cycle is fabricated', async () => {
    const r = await api.post('/api/farms', {
      name: 'Green Acres', location_name: 'Baramati, Pune', latitude: 18.1519, longitude: 74.5772,
      farm_size_acres: 4, soil_type: 'Black', irrigation_type: 'Drip', water_availability: 'Moderate',
      state: 'Maharashtra', district: 'Pune',
    }, auth(token));
    expectStatus(r, 201);
    farmId = r.data.farm.id;
    const soil = await api.get(`/api/farms/${farmId}/soil`, auth(token));
    const cycles = await api.get(`/api/farms/${farmId}/crop-cycles`, auth(token));
    assert(soil.data.soilRecords.length === 0, 'soil records were auto-created');
    assert(cycles.data.cropCycles.length === 0, 'crop cycles were auto-created');
  });

  // Farms across India without GPS are located from village/district/state.
  const geoFarms = [
    { location_name: 'Baramati', district: 'Pune', state: 'Maharashtra', lat: 18.15, lon: 74.58 },
    { location_name: 'Shirur', district: 'Pune', state: 'Maharashtra', lat: 18.83, lon: 74.37, tol: 0.6 }, // not Shirur, Karnataka
    { location_name: 'Farm plot', district: 'Ludhiana', state: 'Punjab', lat: 30.91, lon: 75.85 },
    { location_name: 'Farm plot', district: 'Kallakurichi', state: 'Tamil Nadu', lat: 11.73, lon: 78.96 },
    { location_name: 'Farm plot', district: 'Mayurbhanj', state: 'Orissa', lat: 21.93, lon: 86.73, tol: 0.8 }, // old state name
  ];
  const geoFarmIds = [];
  await test('farm without GPS is located from village/district in any state', async () => {
    for (const g of geoFarms) {
      const r = await api.post('/api/farms', {
        name: `Geo ${g.district}`, location_name: g.location_name, farm_size_acres: 1, soil_type: 'Black',
        irrigation_type: 'Rainfed', state: g.state, district: g.district,
      }, auth(token));
      expectStatus(r, 201);
      const f = r.data.farm;
      const tol = g.tol || 0.3;
      assert(Math.abs(Number(f.latitude) - g.lat) < tol && Math.abs(Number(f.longitude) - g.lon) < tol,
        `${g.location_name}, ${g.district}: got ${f.latitude},${f.longitude}`);
      geoFarmIds.push(f.id);
    }
  });

  await test('weather works for a farm located from its district', async () => {
    const r = await api.get(`/api/ai/weather/${geoFarmIds[2]}`, auth(token));
    expectStatus(r, 200);
    assert(r.data.weather.status === 'ANALYSIS_COMPLETE', r.data.weather.message);
    assert(r.data.weather.dailyForecast.length === 7, 'expected a 7-day forecast');
  });

  await test('place search finds Indian villages and districts', async () => {
    const r = await api.get('/api/ai/places', { params: { q: 'Nandurbar' }, ...auth(token) });
    expectStatus(r, 200);
    assert(r.data.places.some((p) => /Maharashtra/.test(p.state || '')), JSON.stringify(r.data.places).slice(0, 200));
  });

  await test('clean up located farms', async () => {
    for (const id of geoFarmIds) expectStatus(await api.delete(`/api/farms/${id}`, auth(token)), 200);
  });

  // ---------------- ownership (IDOR)
  await test('second user setup', async () => {
    const r = await register(otherEmail);
    expectStatus(r, 201);
    otherToken = r.data.token;
    const f = await api.post('/api/farms', {
      name: 'Other Farm', location_name: 'Nashik', latitude: 19.99, longitude: 73.79, farm_size_acres: 2,
      soil_type: 'Red', irrigation_type: 'Rainfed', state: 'Maharashtra', district: 'Nashik',
    }, auth(otherToken));
    expectStatus(f, 201);
    otherFarmId = f.data.farm.id;
  });

  const idorRoutes = () => [
    ['GET', `/api/farms/${farmId}`],
    ['GET', `/api/farms/${farmId}/context`],
    ['GET', `/api/ai/copilot/${farmId}`],
    ['GET', `/api/ai/consultation/history/${farmId}`],
    ['GET', `/api/ai/profit/history/${farmId}`],
    ['GET', `/api/ai/weather/${farmId}`],
  ];
  await test('other users cannot read this farm (6 routes)', async () => {
    for (const [, url] of idorRoutes()) {
      const r = await api.get(url, auth(otherToken));
      assert(r.status === 403, `${url} returned ${r.status}`);
    }
  });

  await test('farm weather requires login', async () => {
    expectStatus(await api.get(`/api/ai/weather/${farmId}`), 401);
  });

  await test('body farm_id of another user is rejected on AI routes', async () => {
    const r = await api.post('/api/ai/crop-recommendation', { farm_id: farmId, rainfall: 100 }, auth(otherToken));
    expectStatus(r, 403);
    const p = await api.post('/api/ai/profit/calculate', { farm_id: farmId, estimated_yield_kg: 100, market_price_per_kg: 10 }, auth(otherToken));
    expectStatus(p, 403);
  });

  // ---------------- crop recommendation
  await test('crop recommendation without soil test -> 422 insufficient_data', async () => {
    const r = await api.post('/api/ai/crop-recommendation', { farm_id: farmId, rainfall: 120 }, auth(token));
    expectStatus(r, 422);
    assert(r.data.status === 'insufficient_data');
    assert(r.data.missing_fields.includes('nitrogen'));
  });

  await test('add soil test', async () => {
    const r = await api.post(`/api/farms/${farmId}/soil`, {
      sample_date: daysAgo(30), ph: 6.8, nitrogen_n: 90, phosphorus_p: 42, potassium_k: 43, organic_carbon: 0.6,
    }, auth(token));
    expectStatus(r, 201);
  });

  await test('crop recommendation with explicit inputs succeeds', async () => {
    const r = await api.post('/api/ai/crop-recommendation', {
      nitrogen: 90, phosphorus: 42, potassium: 43, temperature: 21, humidity: 82, ph: 6.5, rainfall: 203,
    }, auth(token));
    expectStatus(r, 200);
    assert(r.data.top_crop, 'top crop');
    assert(r.data.evidence.inputSources.rainfall === 'provided');
  });

  await test('crop recommendation uses soil test + live weather for farm, rainfall still required', async () => {
    const r = await api.post('/api/ai/crop-recommendation', { farm_id: farmId }, auth(token));
    expectStatus(r, 422);
    assert(r.data.missing_fields.length === 1 && r.data.missing_fields[0] === 'rainfall', JSON.stringify(r.data.missing_fields));
    const ok = await api.post('/api/ai/crop-recommendation', { farm_id: farmId, rainfall: 120 }, auth(token));
    expectStatus(ok, [200, 422]);
    if (ok.status === 200) assert(/soil test/.test(ok.data.evidence.inputSources.nitrogen));
  });

  await test('crop recommendation out of training range -> 422', async () => {
    const r = await api.post('/api/ai/crop-recommendation', {
      nitrogen: 90, phosphorus: 42, potassium: 43, temperature: 21, humidity: 82, ph: 6.5, rainfall: 2500,
    }, auth(token));
    expectStatus(r, 422);
    assert(r.data.status === 'unsupported_input');
  });

  // ---------------- crop cycle + fertilizer
  await test('add crop cycle (sown 70 days ago)', async () => {
    const r = await api.post(`/api/farms/${farmId}/crop-cycles`, {
      crop_name: 'Tomato', crop_variety: 'Hybrid', sowing_date: daysAgo(70), growth_stage: 'Flowering',
      area_acres: 2, target_yield: 12000,
    }, auth(token));
    expectStatus(r, 201);
    cycleId = r.data.cropCycle.id;
  });

  await test('another user cannot attach records to this crop cycle', async () => {
    const r = await api.post(`/api/farms/${otherFarmId}/fertilizers`, {
      crop_cycle_id: cycleId, application_date: daysAgo(1), fertilizer_type: 'Urea', quantity_kg: 10, method: 'broadcasting',
    }, auth(otherToken));
    expectStatus(r, 404);
  });

  await test('fertilizer advice from farm context (soil test + cycle target 120 q/acre)', async () => {
    const r = await api.post('/api/ai/fertilizer-advisor', { farm_id: farmId }, auth(token));
    expectStatus(r, 200);
    assert(r.data.fertilizer_recommendation.urea_kg >= 0);
    assert(r.data.target_yield_q_per_acre === 120, `target ${r.data.target_yield_q_per_acre}`);
  });

  await test('fertilizer advice without soil data -> 422', async () => {
    const r = await api.post('/api/ai/fertilizer-advisor', { crop_name: 'Wheat', growth_stage: 'Sowing', farm_area_acres: 1, target_yield_q_per_acre: 20 }, auth(token));
    expectStatus(r, 422);
    assert(r.data.missing_fields.includes('soil_n'));
  });

  // ---------------- yield
  await test('yield without recorded fertilizer -> 422 missing nutrients', async () => {
    const r = await api.post('/api/ai/yield-prediction', { farm_id: farmId }, auth(token));
    expectStatus(r, 422);
    assert(r.data.missing_fields.includes('n_applied'), JSON.stringify(r.data));
  });

  await test('record fertilizer applications', async () => {
    for (const [type, kg] of [['Urea', 120], ['DAP 18:46:0', 100], ['MOP', 60]]) {
      const r = await api.post(`/api/farms/${farmId}/fertilizers`, {
        crop_cycle_id: cycleId, application_date: daysAgo(40), fertilizer_type: type, quantity_kg: kg, method: 'broadcasting',
      }, auth(token));
      expectStatus(r, 201);
    }
  });

  await test('yield prediction uses weather history + recorded fertilizer', async () => {
    const r = await api.post('/api/ai/yield-prediction', { farm_id: farmId, crop_cycle_id: cycleId }, auth(token));
    // 422 is legitimate when observed rainfall since sowing is outside the training range.
    expectStatus(r, [200, 422]);
    if (r.status === 200) {
      assert(r.data.predicted_yield_kg_per_acre > 0);
      assert(/computed from 3 recorded/.test(r.data.evidence.inputSources.nutrients));
    } else {
      assert(r.data.status === 'unsupported_input' || r.data.status === 'insufficient_data', r.data.status);
    }
  });

  await test('yield prediction with explicit in-range inputs succeeds', async () => {
    const r = await api.post('/api/ai/yield-prediction', {
      crop_name: 'tomato', area_acres: 2, rainfall_mm: 400, temp_c: 26, n_applied: 60, p_applied: 40, k_applied: 40,
      soil_type: 'Black', irrigation_type: 'Drip',
    }, auth(token));
    expectStatus(r, 200);
    assert(r.data.predicted_yield_kg_per_acre > 0);
  });

  // ---------------- harvest
  await test('harvest prediction uses observed temperatures since sowing', async () => {
    const r = await api.post('/api/ai/harvest-prediction', { farm_id: farmId, crop_cycle_id: cycleId }, auth(token));
    expectStatus(r, 200);
    assert(r.data.estimated_harvest_date, 'date');
    assert(/observed/.test(r.data.gdd_method), `gdd_method: ${r.data.gdd_method}`);
  });

  await test('harvest prediction without farm or temperatures -> 422', async () => {
    const r = await api.post('/api/ai/harvest-prediction', { crop_name: 'wheat', sowing_date: daysAgo(30) }, auth(token));
    expectStatus(r, 422);
  });

  // ---------------- vision
  const leaf = path.join(__dirname, 'test_leaf.jpg');
  await test('disease scan returns a classification or an honest low-confidence state', async () => {
    const form = imageForm(leaf, { farm_id: farmId });
    const r = await api.post('/api/ai/disease-scan', form, { headers: { ...form.getHeaders(), ...auth(token).headers } });
    expectStatus(r, [200, 422]);
    if (r.status === 200) assert(r.data.detected_disease && r.data.confidence >= 0.55);
    else assert(['low_confidence', 'unsupported_input'].includes(r.data.status), r.data.status);
  });

  await test('disease scan with a chosen crop answers only within that crop', async () => {
    const form = imageForm(leaf, { farm_id: farmId, crop_name: 'Tomato' });
    const r = await api.post('/api/ai/disease-scan', form, { headers: { ...form.getHeaders(), ...auth(token).headers } });
    expectStatus(r, [200, 422]);
    if (r.status === 200) {
      assert(r.data.detected_disease.startsWith('Tomato___'), r.data.detected_disease);
      assert(r.data.crop_hint?.applied === true, 'crop hint applied');
      assert(r.data.top_candidates.every((c) => c.class_name.startsWith('Tomato___')), 'candidates within tomato');
    } else if (r.data.status === 'low_confidence') {
      assert(r.data.crop_hint?.applied === true, 'crop hint applied');
    }
  });

  await test('upload that is not an image is rejected by content', async () => {
    const form = new FormData();
    form.append('image', Buffer.from('<html><script>alert(1)</script></html>'), { filename: 'x.jpg', contentType: 'image/jpeg' });
    const r = await api.post('/api/ai/disease-scan', form, { headers: { ...form.getHeaders(), ...auth(token).headers } });
    expectStatus(r, 400);
  });

  await test('pest scan gives a gated identification, never counts', async () => {
    const health = await api.get('/api/health');
    const ready = health.data.components?.mlModels?.pest_detector === true;
    const form = imageForm(leaf, { farm_id: farmId });
    const r = await api.post('/api/ai/pest-scan', form, { headers: { ...form.getHeaders(), ...auth(token).headers } });
    if (!ready) {
      expectStatus(r, 503);
      assert(r.data.status === 'service_unavailable');
      return;
    }
    expectStatus(r, [200, 422]);
    assert(!('pest_count' in r.data) && !('detections' in r.data), 'pest scan must not report insect counts');
    if (r.status === 200) {
      assert(typeof r.data.pest_detected === 'boolean');
      if (r.data.pest_detected) {
        assert(r.data.pest_group && r.data.guidance && typeof r.data.group_confidence === 'number', 'incomplete identification');
      }
    } else {
      // synthetic test images may be declined as unfamiliar (out-of-domain gate)
      assert(r.data.status === 'unsupported_input' || (r.data.status === 'low_confidence' && Array.isArray(r.data.top_candidates)), r.data.status);
      assert(!r.data.guidance || Array.isArray(r.data.guidance), 'no IPM prescription on low confidence');
    }
  });

  await test('weed page returns vegetation cover estimate, no weed identification', async () => {
    const form = imageForm(path.join(__dirname, 'test_foliage.jpg'), { farm_id: farmId });
    const r = await api.post('/api/ai/weed-scan', form, { headers: { ...form.getHeaders(), ...auth(token).headers } });
    expectStatus(r, 200);
    assert(typeof r.data.vegetation_cover_pct === 'number');
    assert(r.data.can_identify_weeds === false);
  });

  await test('universal scan runs disease, pest and cover analyses once', async () => {
    const form = imageForm(leaf, { farm_id: farmId });
    const r = await api.post('/api/ai/scan', form, { headers: { ...form.getHeaders(), ...auth(token).headers } });
    expectStatus(r, [200, 422]);
    const s = r.data.subAnalyses;
    assert(s && s.disease && s.pest && s.weed, 'missing sub-analyses');
    assert(['ANALYSIS_COMPLETE', 'LOW_CONFIDENCE', 'UNSUPPORTED_INPUT', 'MODEL_UNAVAILABLE'].includes(s.pest.operationalState), s.pest.operationalState);
  });

  // ---------------- market + profit
  await test('market forecast never invents prices', async () => {
    const r = await api.get('/api/ai/market/forecast/Tomato', auth(token));
    expectStatus(r, 200);
    const f = r.data.forecast;
    if (!f.available) {
      assert(['DATA_UNAVAILABLE', 'INSUFFICIENT_DATA', 'PREPARING'].includes(f.status), f.status);
    } else {
      assert(f.observed_days >= 8);
      // Every observed point is a real daily median backed by at least one mandi report.
      assert(f.observed_history.every((p) => p.price > 0 && p.mandis >= 1), 'observed point without mandi reports');
      assert(f.forecast_trajectory.length === 14, 'expected a 14-day outlook');
    }
  });

  await test('market feed is tracked live (status + manual refresh)', async () => {
    const r = await api.post('/api/ai/market/refresh', null, { ...auth(token), timeout: 120000 });
    expectStatus(r, 200);
    const m = r.data.market;
    if (m.configured) {
      assert(m.live === true, 'background tracking is not running');
      assert(m.lastCheck && Date.now() - new Date(m.lastCheck).getTime() < 15 * 60 * 1000, `stale lastCheck ${m.lastCheck}`);
      // Either the live release was loaded, or the failure is reported (never silent).
      assert(m.datasetUpdatedAt || m.lastRefreshError, 'no publication time and no error reported');
    }
    const s = await api.get('/api/ai/market/status', auth(token));
    expectStatus(s, 200);
    assert(s.data.market.lastCheck === m.lastCheck, 'status disagrees with refresh');
  });

  await test('profit calculation arithmetic', async () => {
    const r = await api.post('/api/ai/profit/calculate', {
      farm_id: farmId, crop_cycle_id: cycleId, seed_cost: 1000, labor_cost: 3000, estimated_yield_kg: 2000, market_price_per_kg: 12,
    }, auth(token));
    expectStatus(r, 200);
    const p = r.data.profitAnalysis;
    assert(p.total_cost === 4000 && p.projected_revenue === 24000 && p.projected_profit === 20000, JSON.stringify(p));
    assert(p.costs_not_entered.includes('fertilizer_cost'));
    const h = await api.get(`/api/ai/profit/history/${farmId}`, auth(token));
    expectStatus(h, 200);
    assert(h.data.analyses.length === 1 && h.data.analyses[0].crop_name === 'Tomato');
  });

  // ---------------- tasks
  await test('profit: future outlook simulates the live price forecast', async () => {
    const body = { crop_name: 'Tomato', seed_cost: 8000, labor_cost: 20000, estimated_yield_kg: 10000, market_price_per_kg: 20, yield_uncertainty_pct: 15 };
    const a = await api.post('/api/ai/profit/calculate', body, { ...auth(token), timeout: 60000 });
    expectStatus(a, 200);
    const o = a.data.futureOutlook;
    if (!o.available) { assert(o.reason, 'unavailable outlook must say why'); return; }
    assert(o.by_day.length === 15, `expected today + 14 days, got ${o.by_day.length}`);
    assert(o.by_day.every((d) => d.loss_probability_pct >= 0 && d.loss_probability_pct <= 100 && d.profit_p10 <= d.profit_p90));
    const b = await api.post('/api/ai/profit/calculate', body, { ...auth(token), timeout: 60000 });
    assert(b.data.futureOutlook.sell_today.expected_profit === o.sell_today.expected_profit, 'simulation is not reproducible');
    // Costs far above any plausible revenue -> a loss is almost certain.
    const c = await api.post('/api/ai/profit/calculate', { ...body, other_costs: 5000000 }, { ...auth(token), timeout: 60000 });
    assert(c.data.futureOutlook.sell_today.loss_probability_pct > 95, `loss ${c.data.futureOutlook.sell_today.loss_probability_pct}%`);
  });

  await test('task generation is idempotent', async () => {
    const a = await api.post(`/api/farms/${farmId}/tasks/generate`, {}, auth(token));
    const b = await api.post(`/api/farms/${farmId}/tasks/generate`, {}, auth(token));
    expectStatus(a, 201); expectStatus(b, 201);
    const list = await api.get(`/api/farms/${farmId}/tasks`, auth(token));
    assert(list.data.tasks.length === b.data.count, `tasks ${list.data.tasks.length} vs ${b.data.count}`);
  });

  await test('task of one farm cannot be edited through another farm', async () => {
    const list = await api.get(`/api/farms/${farmId}/tasks`, auth(token));
    const taskId = list.data.tasks[0].id;
    const r = await api.put(`/api/farms/${otherFarmId}/tasks/${taskId}`, { status: 'completed' }, auth(otherToken));
    expectStatus(r, 404);
    const ok = await api.patch(`/api/farms/${farmId}/tasks/${taskId}`, { status: 'completed' }, auth(token));
    expectStatus(ok, 200);
    assert(ok.data.task.status === 'completed');
  });

  // ---------------- copilot / consultation
  await test('copilot returns sourced recommendations', async () => {
    const r = await api.get(`/api/ai/copilot/${farmId}`, auth(token));
    expectStatus(r, 200);
    assert(r.data.copilot.recommendations.every((x) => x.evidence && x.evidence.source));
  });

  await test('chat: weather answer uses the farm location', async () => {
    const r = await api.post('/api/ai/consultation', { farm_id: farmId, message: 'What is the weather today?' }, auth(token));
    expectStatus(r, 200);
    assert(/°C|unavailable/.test(r.data.consultation.content), r.data.consultation.content.slice(0, 200));
    assert(!/Pune Agro|Regional Agro-Zone/.test(r.data.consultation.content));
  });

  await test('chat: fertilizer answer comes from the STCR engine', async () => {
    const r = await api.post('/api/ai/consultation', { farm_id: farmId, message: 'How much fertilizer should I apply?' }, auth(token));
    expectStatus(r, 200);
    assert(/Urea \d/.test(r.data.consultation.content), r.data.consultation.content.slice(0, 300));
  });

  await test('chat: unknown pest does not default to aphid', async () => {
    const r = await api.post('/api/ai/consultation', { farm_id: farmId, message: 'there are insects on my plants' }, auth(token));
    expectStatus(r, 200);
    assert(!/Aphid/.test(r.data.consultation.content), 'defaulted to aphid');
  });

  // When a language model is configured on the server these questions are answered by it
  // (evidence.generated); otherwise the offline answers below must hold.
  const ask = async (message) => {
    const r = await api.post('/api/ai/consultation', { farm_id: farmId, message }, auth(token));
    expectStatus(r, 200);
    return r.data.consultation;
  };

  await test('chat: "seed rate" is a cultivation question, not a mandi price', async () => {
    const c = await ask('What is the seed rate for wheat per acre?');
    assert(c.intentDetected === 'INTENT_GENERAL_AGRI', c.intentDetected);
    assert(c.evidence?.generated || /40 - 50 kg\/acre/.test(c.content), c.content.slice(0, 300));
  });

  await test('chat: livestock question is not sent to the crop yield model', async () => {
    const c = await ask('How to increase milk yield in cows?');
    assert(c.intentDetected === 'INTENT_GENERAL_AGRI', c.intentDetected);
    assert(!/yield estimate/i.test(c.content), c.content.slice(0, 300));
  });

  await test('chat: open question never shows an unrelated knowledge card', async () => {
    for (const q of ['Why are my onion bulbs small?', 'When should I sow soybean?']) {
      const c = await ask(q);
      assert(!/Purple blotch|Yellow Mosaic|Bacterial spot/i.test(c.content), `${q} -> ${c.content.slice(0, 200)}`);
    }
  });

  await test('chat: natural-farming preparation is answered', async () => {
    const c = await ask('How do I make jeevamrut?');
    assert(c.evidence?.generated || /Jeevamrut/.test(c.content), c.content.slice(0, 300));
  });

  await test('chat: unanswerable offline question points to the Kisan Call Centre', async () => {
    const c = await ask('How do I treat foot and mouth disease in my buffalo?');
    assert(c.evidence?.generated || /1800-180-1551/.test(c.content), c.content.slice(0, 300));
  });

  await test('chat: works without a farm (general questions need no saved farm)', async () => {
    const r = await api.post('/api/ai/consultation', { message: 'What is the seed rate for wheat per acre?' }, auth(token));
    expectStatus(r, 200);
    assert(r.data.consultation.content.length > 20, r.data.consultation.content);
  });

  await test("chat: another user's farm is still refused", async () => {
    const r = await api.post('/api/ai/consultation', { farm_id: farmId, message: 'hello' }, auth(otherToken));
    assert(r.status === 403 || r.status === 404, `expected 403/404, got ${r.status}`);
  });

  await test('chat history is chronological', async () => {
    const r = await api.get(`/api/ai/consultation/history/${farmId}`, auth(token));
    expectStatus(r, 200);
    const t = r.data.messages.map((m) => new Date(m.created_at).getTime());
    assert(t.length >= 6 && t.every((v, i) => i === 0 || v >= t[i - 1]));
  });

  // ---------------- outcomes / reports / models
  await test('record outcome against the crop cycle', async () => {
    const r = await api.post(`/api/farms/${farmId}/outcome`, { crop_cycle_id: cycleId, actual_harvest_date: daysAgo(0) }, auth(token));
    expectStatus(r, 200);
  });

  await test('reports list includes prediction history', async () => {
    const r = await api.get(`/api/farms/${farmId}/reports`, auth(token));
    expectStatus(r, 200);
    assert(r.data.predictionHistory.length > 0);
  });

  await test('model registry includes live ML evaluation', async () => {
    const r = await api.get('/api/ai/models', auth(token));
    expectStatus(r, 200);
    assert(r.data.liveEvaluation, 'liveEvaluation missing (ML offline?)');
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) {
    console.log(`Failed: ${failures.join('; ')}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
