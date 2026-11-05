const { z } = require('zod');

const registerSchema = z.object({
  email: z.string().email('Valid email address required'),
  password: z.string().min(6, 'Password must be at least 6 characters long'),
  full_name: z.string().min(2, 'Full name must be at least 2 characters'),
  phone: z.string().optional(),
  role: z.enum(['farmer', 'admin', 'technical']).default('farmer'),
  preferred_language: z.enum(['en', 'hi', 'mr']).default('en'),
});

const loginSchema = z.object({
  email: z.string().email('Valid email address required'),
  password: z.string().min(1, 'Password is required'),
});

const createFarmSchema = z.object({
  name: z.string().min(2, 'Farm name is required'),
  location_name: z.string().min(2, 'Location name is required'),
  latitude: z.preprocess((val) => (val === undefined || val === null || val === '' ? 18.5204 : Number(val)), z.number().min(-90).max(90)),
  longitude: z.preprocess((val) => (val === undefined || val === null || val === '' ? 73.8567 : Number(val)), z.number().min(-180).max(180)),
  farm_size_acres: z.preprocess((val) => (val === undefined || val === null || val === '' ? 5 : Number(val)), z.number().positive('Farm size must be greater than 0')),
  soil_type: z.string().min(1, 'Soil type is required').default('Clay Loam'),
  irrigation_type: z.string().min(1, 'Irrigation type is required').default('Drip Irrigation'),
  water_availability: z.string().optional().default('Moderate'),
  state: z.string().optional().default('Maharashtra'),
  district: z.string().optional().default('Pune'),
  village: z.string().optional(),
  pin_code: z.string().optional(),
  agro_climatic_zone: z.string().optional(),
});

const soilRecordSchema = z.object({
  farm_id: z.string().optional(),
  sample_date: z.string().min(1, 'Sample date is required'),
  ph: z.preprocess((val) => Number(val), z.number().min(3).max(11, 'Soil pH must be between 3.0 and 11.0')),
  nitrogen_n: z.preprocess((val) => Number(val), z.number().nonnegative('Nitrogen level must be non-negative')),
  phosphorus_p: z.preprocess((val) => Number(val), z.number().nonnegative('Phosphorus level must be non-negative')),
  potassium_k: z.preprocess((val) => Number(val), z.number().nonnegative('Potassium level must be non-negative')),
  organic_carbon: z.preprocess((val) => (val === undefined || val === null || val === '' ? undefined : Number(val)), z.number().nonnegative().optional()),
  electrical_conductivity: z.preprocess((val) => (val === undefined || val === null || val === '' ? undefined : Number(val)), z.number().nonnegative().optional()),
  moisture_content: z.preprocess((val) => (val === undefined || val === null || val === '' ? undefined : Number(val)), z.number().min(0).max(100).optional()),
  lab_name: z.string().optional(),
  notes: z.string().optional(),
});

const cropCycleSchema = z.object({
  farm_id: z.string().optional(),
  crop_name: z.string().min(1, 'Crop name is required'),
  crop_variety: z.string().optional(),
  sowing_date: z.string().min(1, 'Sowing date is required'),
  growth_stage: z.string().min(1, 'Growth stage is required').default('Vegetative'),
  target_yield: z.preprocess((val) => (val === undefined || val === null || val === '' ? undefined : Number(val)), z.number().positive().optional()),
  area_acres: z.preprocess((val) => (val === undefined || val === null || val === '' ? 1 : Number(val)), z.number().positive('Crop area must be greater than 0')),
  status: z.enum(['planned', 'active', 'harvested', 'failed']).default('active'),
  notes: z.string().optional(),
});

const optNum = z.preprocess((val) => (val === '' || val === null || val === undefined ? undefined : Number(val)), z.number().nonnegative().optional());
const optPosNum = z.preprocess((val) => (val === '' || val === null || val === undefined ? undefined : Number(val)), z.number().positive().optional());
const optRangeNum = (min, max) => z.preprocess((val) => (val === '' || val === null || val === undefined ? undefined : Number(val)), z.number().min(min).max(max).optional());
const optAnyNum = z.preprocess((val) => (val === '' || val === null || val === undefined ? undefined : Number(val)), z.number().optional());

const fertilizerAdvisorSchema = z.object({
  farm_id: z.string().optional(),
  crop_name: z.string().optional(),
  growth_stage: z.string().optional(),
  target_yield: optPosNum,
  target_yield_kg_per_acre: optPosNum,
  farm_area_acres: optPosNum,
  area_acres: optPosNum,
  soil_n: optNum,
  soil_p: optNum,
  soil_k: optNum,
  soil_ph: optRangeNum(3, 11),
  soil_nitrogen_kg_ha: optNum,
  soil_phosphorus_kg_ha: optNum,
  soil_potassium_kg_ha: optNum,
});

const yieldPredictionSchema = z.object({
  farm_id: z.string().optional(),
  crop_cycle_id: z.string().optional(),
  crop_name: z.string().optional(),
  area_acres: optPosNum,
  rainfall_mm: optNum,
  temp_c: optAnyNum,
  n_applied: optNum,
  p_applied: optNum,
  k_applied: optNum,
  soil_type: z.string().optional(),
  irrigation_type: z.string().optional(),
  target_yield_kg_per_acre: optPosNum,
});

const harvestPredictionSchema = z.object({
  farm_id: z.string().optional(),
  crop_cycle_id: z.string().optional(),
  sowing_date: z.string().optional(),
  crop_name: z.string().optional(),
  crop_variety: z.string().optional(),
  growth_stage: z.string().optional(),
  avg_temp_c: optAnyNum,
  current_temp_c: optRangeNum(-5, 55),
  seven_day_gdd_rate: optNum,
});

const profitAnalysisSchema = z.object({
  farm_id: z.string().optional(),
  crop_cycle_id: z.string().optional(),
  crop_name: z.string().optional(),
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
});

const taskSchema = z.object({
  farm_id: z.string().optional(),
  crop_cycle_id: z.string().optional(),
  title: z.string().min(2, 'Task title required'),
  description: z.string().optional(),
  category: z.preprocess((val) => (val ? String(val).toLowerCase().replace(/[\s-]/g, '_') : 'general'), z.string()).default('general'),
  due_date: z.string().min(1, 'Due date is required'),
  priority: z.preprocess((val) => {
    if (!val) return 'medium';
    const s = String(val).toLowerCase();
    if (s === 'normal') return 'medium';
    if (['low', 'medium', 'high', 'urgent'].includes(s)) return s;
    return 'medium';
  }, z.enum(['low', 'medium', 'high', 'urgent'])).default('medium'),
  status: z.preprocess((val) => {
    if (!val) return 'pending';
    const s = String(val).toLowerCase();
    if (['pending', 'completed', 'skipped'].includes(s)) return s;
    return 'pending';
  }, z.enum(['pending', 'completed', 'skipped'])).default('pending'),
});

const outcomeTrackingSchema = z.object({
  crop_cycle_id: z.string().optional(),
  actual_yield_kg_per_acre: z.number().positive().optional(),
  actual_harvest_date: z.string().optional(),
}).passthrough();

module.exports = {
  registerSchema,
  loginSchema,
  createFarmSchema,
  soilRecordSchema,
  cropCycleSchema,
  fertilizerAdvisorSchema,
  yieldPredictionSchema,
  harvestPredictionSchema,
  profitAnalysisSchema,
  taskSchema,
  outcomeTrackingSchema,
};
