const { z } = require('zod');

const empty = (v) => v === undefined || v === null || v === '';
const optNum = z.preprocess((v) => (empty(v) ? undefined : Number(v)), z.number().nonnegative().optional());
const optPosNum = z.preprocess((v) => (empty(v) ? undefined : Number(v)), z.number().positive().optional());
const optRangeNum = (min, max) => z.preprocess((v) => (empty(v) ? undefined : Number(v)), z.number().min(min).max(max).optional());
const optAnyNum = z.preprocess((v) => (empty(v) ? undefined : Number(v)), z.number().optional());
const reqNum = (msg) => z.preprocess((v) => (empty(v) ? undefined : Number(v)), z.number({ required_error: msg, invalid_type_error: msg }));
const optStr = (max = 255) => z.preprocess((v) => (empty(v) ? undefined : String(v).trim()), z.string().max(max).optional());
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Use YYYY-MM-DD');

// Role is never accepted from the client; admins are designated via ADMIN_EMAILS.
const registerSchema = z.object({
  email: z.string().trim().email('Valid email address required').max(255),
  password: z.string().min(8, 'Password must be at least 8 characters long').max(128),
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(255),
  phone: optStr(32),
  preferred_language: z.enum(['en', 'hi', 'mr']).default('en'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email address required'),
  password: z.string().min(1, 'Password is required').max(128),
});

const updateProfileSchema = z.object({
  full_name: optStr(255),
  phone: optStr(32),
  preferred_language: z.enum(['en', 'hi', 'mr']).optional(),
});

const createFarmSchema = z.object({
  name: z.string().trim().min(2, 'Farm name is required').max(255),
  location_name: z.string().trim().min(2, 'Location name is required').max(255),
  // Optional: when GPS is not given, the server finds the farm from its village/district/state.
  latitude: optRangeNum(-90, 90),
  longitude: optRangeNum(-180, 180),
  farm_size_acres: reqNum('Farm size (acres) is required').pipe(z.number().positive('Farm size must be greater than 0').max(100000)),
  soil_type: z.string().trim().min(1, 'Soil type is required').max(64),
  irrigation_type: z.string().trim().min(1, 'Irrigation type is required').max(64),
  water_availability: z.string().trim().min(1).max(32).default('Moderate'),
  state: z.string().trim().min(1, 'State is required').max(128),
  district: z.string().trim().min(1, 'District is required').max(128),
  village: optStr(128),
  pin_code: optStr(32),
  agro_climatic_zone: optStr(128),
});

const updateFarmSchema = z.object({
  name: optStr(255),
  location_name: optStr(255),
  latitude: optRangeNum(-90, 90),
  longitude: optRangeNum(-180, 180),
  farm_size_acres: optPosNum,
  soil_type: optStr(64),
  irrigation_type: optStr(64),
  water_availability: optStr(32),
  state: optStr(128),
  district: optStr(128),
  village: optStr(128),
  pin_code: optStr(32),
});

const soilRecordSchema = z.object({
  sample_date: isoDate,
  ph: reqNum('Soil pH is required').pipe(z.number().min(3).max(11, 'Soil pH must be between 3.0 and 11.0')),
  nitrogen_n: reqNum('Nitrogen is required').pipe(z.number().nonnegative()),
  phosphorus_p: reqNum('Phosphorus is required').pipe(z.number().nonnegative()),
  potassium_k: reqNum('Potassium is required').pipe(z.number().nonnegative()),
  organic_carbon: optNum,
  electrical_conductivity: optNum,
  moisture_content: optRangeNum(0, 100),
  lab_name: optStr(255),
  notes: optStr(2000),
});

const GROWTH_STAGES = ['Planned', 'Sowing', 'Germination', 'Vegetative', 'Flowering', 'Fruiting', 'Grain Filling', 'Maturity', 'Harvested'];

const cropCycleSchema = z.object({
  crop_name: z.string().trim().min(1, 'Crop name is required').max(128),
  crop_variety: optStr(128),
  sowing_date: isoDate,
  growth_stage: z.string().trim().min(1, 'Growth stage is required').max(64),
  target_yield: optPosNum, // kg per acre
  area_acres: reqNum('Crop area (acres) is required').pipe(z.number().positive('Crop area must be greater than 0')),
  status: z.enum(['planned', 'active', 'harvested', 'failed']).default('active'),
  notes: optStr(2000),
});

const updateCropCycleSchema = z.object({
  growth_stage: optStr(64),
  status: z.enum(['planned', 'active', 'harvested', 'failed']).optional(),
  target_yield: optPosNum,
  notes: optStr(2000),
});

const fertilizerApplicationSchema = z.object({
  crop_cycle_id: z.string().min(1, 'Crop cycle is required'),
  application_date: isoDate,
  fertilizer_type: z.string().trim().min(1).max(128),
  quantity_kg: reqNum('Quantity (kg) is required').pipe(z.number().positive()),
  method: z.string().trim().min(1).max(64).default('broadcasting'),
  growth_stage: optStr(64),
});

const cropRecommendationSchema = z.object({
  farm_id: optStr(64),
  nitrogen: optNum, phosphorus: optNum, potassium: optNum,
  soil_nitrogen: optNum, soil_phosphorus: optNum, soil_potassium: optNum,
  ph: optRangeNum(3, 11), soil_ph: optRangeNum(3, 11),
  temperature: optAnyNum, temperature_c: optAnyNum,
  humidity: optRangeNum(0, 100), humidity_pct: optRangeNum(0, 100),
  rainfall: optNum, rainfall_mm: optNum,
});

const fertilizerAdvisorSchema = z.object({
  farm_id: optStr(64),
  crop_name: optStr(128),
  growth_stage: optStr(64),
  target_yield_q_per_acre: optPosNum,
  target_yield: optPosNum, // legacy alias, quintals per acre
  target_yield_kg_per_acre: optPosNum,
  farm_area_acres: optPosNum,
  area_acres: optPosNum,
  soil_n: optNum, soil_p: optNum, soil_k: optNum,
  soil_ph: optRangeNum(3, 11),
  soil_nitrogen_kg_ha: optNum, soil_phosphorus_kg_ha: optNum, soil_potassium_kg_ha: optNum,
});

const yieldPredictionSchema = z.object({
  farm_id: optStr(64),
  crop_cycle_id: optStr(64),
  crop_name: optStr(128),
  area_acres: optPosNum,
  rainfall_mm: optNum,
  temp_c: optAnyNum,
  n_applied: optNum,
  p_applied: optNum,
  k_applied: optNum,
  soil_type: optStr(64),
  irrigation_type: optStr(64),
});

const harvestPredictionSchema = z.object({
  farm_id: optStr(64),
  crop_cycle_id: optStr(64),
  sowing_date: optStr(32),
  crop_name: optStr(128),
  crop_variety: optStr(128),
  growth_stage: optStr(64),
  avg_temp_c: optAnyNum,
  current_temp_c: optRangeNum(-5, 55),
  seven_day_gdd_rate: optNum,
});

const profitAnalysisSchema = z.object({
  farm_id: optStr(64),
  crop_cycle_id: optStr(64),
  crop_name: optStr(128),
  seed_cost: optNum,
  fertilizer_cost: optNum,
  pesticide_cost: optNum,
  labor_cost: optNum,
  irrigation_machinery_cost: optNum,
  other_costs: optNum,
  estimated_yield_kg: optPosNum,
  market_price_per_kg: optPosNum,
  farm_area_acres: optPosNum,
  area_acres: optPosNum,
  // One standard deviation of yield uncertainty, in %, used by the profit outlook simulation.
  yield_uncertainty_pct: optRangeNum(0, 60),
});

const taskSchema = z.object({
  crop_cycle_id: optStr(64),
  title: z.string().trim().min(2, 'Task title required').max(255),
  description: optStr(4000),
  category: z.preprocess((v) => (v ? String(v).toLowerCase().replace(/[\s-]/g, '_') : 'general'), z.string().max(64)).default('general'),
  due_date: isoDate,
  priority: z.preprocess((v) => {
    if (!v) return 'medium';
    const s = String(v).toLowerCase();
    if (s === 'normal') return 'medium';
    return ['low', 'medium', 'high', 'urgent'].includes(s) ? s : 'medium';
  }, z.enum(['low', 'medium', 'high', 'urgent'])).default('medium'),
  status: z.preprocess((v) => {
    if (!v) return 'pending';
    const s = String(v).toLowerCase();
    return ['pending', 'completed', 'skipped'].includes(s) ? s : 'pending';
  }, z.enum(['pending', 'completed', 'skipped'])).default('pending'),
});

const outcomeTrackingSchema = z.object({
  crop_cycle_id: z.string().min(1, 'Crop cycle is required'),
  actual_yield_kg_per_acre: optPosNum,
  actual_harvest_date: optStr(32),
});

module.exports = {
  GROWTH_STAGES,
  registerSchema,
  loginSchema,
  updateProfileSchema,
  createFarmSchema,
  updateFarmSchema,
  soilRecordSchema,
  cropCycleSchema,
  updateCropCycleSchema,
  fertilizerApplicationSchema,
  cropRecommendationSchema,
  fertilizerAdvisorSchema,
  yieldPredictionSchema,
  harvestPredictionSchema,
  profitAnalysisSchema,
  taskSchema,
  outcomeTrackingSchema,
};
