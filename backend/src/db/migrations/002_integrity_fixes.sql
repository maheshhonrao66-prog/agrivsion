-- AgriVision Migration 002: integrity and correctness fixes

-- Predictions and profit analyses may exist without a recorded crop cycle.
ALTER TABLE yield_predictions ALTER COLUMN crop_cycle_id DROP NOT NULL;
ALTER TABLE harvest_predictions ALTER COLUMN crop_cycle_id DROP NOT NULL;
ALTER TABLE profit_analyses ALTER COLUMN crop_cycle_id DROP NOT NULL;
ALTER TABLE prediction_requests ALTER COLUMN farm_id DROP NOT NULL;

-- Optional cost lines default to zero instead of failing NOT NULL.
ALTER TABLE profit_analyses ALTER COLUMN seed_cost SET DEFAULT 0;
ALTER TABLE profit_analyses ALTER COLUMN fertilizer_cost SET DEFAULT 0;
ALTER TABLE profit_analyses ALTER COLUMN pesticide_cost SET DEFAULT 0;
ALTER TABLE profit_analyses ALTER COLUMN labor_cost SET DEFAULT 0;
ALTER TABLE profit_analyses ALTER COLUMN irrigation_machinery_cost SET DEFAULT 0;
ALTER TABLE profit_analyses ALTER COLUMN other_costs SET DEFAULT 0;
ALTER TABLE profit_analyses ADD COLUMN IF NOT EXISTS crop_name VARCHAR(128);
ALTER TABLE profit_analyses ADD COLUMN IF NOT EXISTS area_acres DOUBLE PRECISION;

-- Disease scans: store the model's own status and lesion estimate method.
ALTER TABLE disease_scans ADD COLUMN IF NOT EXISTS scan_status VARCHAR(32);

-- Weed scans now store a vegetation-cover estimate (no weed identification).
ALTER TABLE weed_scans ALTER COLUMN density_level DROP NOT NULL;
ALTER TABLE weed_scans ALTER COLUMN herbicide_recommendations_json DROP NOT NULL;
ALTER TABLE weed_scans ALTER COLUMN detected_weeds_json DROP NOT NULL;

-- Market observations: provenance + idempotent upserts from Agmarknet.
ALTER TABLE market_observations ADD COLUMN IF NOT EXISTS variety VARCHAR(128) DEFAULT '';
ALTER TABLE market_observations ADD COLUMN IF NOT EXISTS grade VARCHAR(64) DEFAULT '';
ALTER TABLE market_observations ADD COLUMN IF NOT EXISTS source VARCHAR(128) DEFAULT 'Agmarknet (data.gov.in)';
CREATE UNIQUE INDEX IF NOT EXISTS ux_market_obs
  ON market_observations (commodity, market_mandi, district, state, arrival_date, variety, grade);
CREATE INDEX IF NOT EXISTS ix_market_obs_commodity ON market_observations (LOWER(commodity), arrival_date DESC);

-- Query performance on per-farm lookups.
CREATE INDEX IF NOT EXISTS ix_farms_user ON farms (user_id);
CREATE INDEX IF NOT EXISTS ix_soil_farm ON soil_records (farm_id, sample_date DESC);
CREATE INDEX IF NOT EXISTS ix_cycles_farm ON crop_cycles (farm_id, status);
CREATE INDEX IF NOT EXISTS ix_tasks_farm ON farming_tasks (farm_id, due_date);
CREATE INDEX IF NOT EXISTS ix_pred_req_farm ON prediction_requests (farm_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_pred_res_req ON prediction_results (request_id);
CREATE INDEX IF NOT EXISTS ix_consult_farm ON consultation_messages (farm_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_notifications_user ON notifications (user_id, created_at DESC);

-- Roles are restricted to known values.
UPDATE users SET role = 'farmer' WHERE role IS NULL OR role NOT IN ('farmer', 'admin', 'technical');
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('farmer', 'admin', 'technical'));

-- Remove soil records that were auto-generated (not measured) by earlier versions.
DELETE FROM soil_records WHERE lab_name = 'Regional Agro-Climatic Baseline Survey';

-- Model registry rows: describe what is actually deployed. Live metrics come from the ML service.
UPDATE model_versions SET model_name = 'Leaf Disease Classifier', algorithm = 'EfficientNet-B0 (ImageNet-pretrained) + trained linear head',
  dataset_source = 'PlantVillage (38 classes)', evaluation_metrics_json = '{"source": "ml-service /api/v1/models/evaluation"}',
  artifact_path = 'models/disease_efficientnet_b0.pt' WHERE id = 'mv-disease-v1';
UPDATE model_versions SET model_name = 'Pest Identification (not available)', algorithm = 'No trained model installed',
  dataset_source = 'n/a', evaluation_metrics_json = '{}', is_active = false, artifact_path = NULL WHERE id = 'mv-pest-v1';
UPDATE model_versions SET model_name = 'Vegetation Cover Estimator', algorithm = 'Excess Green + HSV thresholding (heuristic, no learned model)',
  dataset_source = 'n/a', evaluation_metrics_json = '{}', artifact_path = NULL WHERE id = 'mv-weed-v1';
UPDATE model_versions SET algorithm = 'CatBoost Regressor', evaluation_metrics_json = '{"source": "ml-service /api/v1/models/evaluation"}'
  WHERE id = 'mv-yield-v1';
UPDATE model_versions SET algorithm = 'Calibrated Random Forest', evaluation_metrics_json = '{"source": "ml-service /api/v1/models/evaluation"}'
  WHERE id = 'mv-crop-v1';
INSERT INTO model_versions (id, module_type, model_name, version_tag, algorithm, dataset_source, dataset_version, training_date, evaluation_metrics_json, feature_schema_json, is_active, artifact_path)
VALUES ('mv-market-v1', 'market', 'Mandi Price Trend', 'v1.0.0', 'OLS linear trend on observed modal prices', 'Agmarknet via data.gov.in', 'live', CURRENT_TIMESTAMP, '{}', '{"features": ["date", "modal_price"]}', true, NULL)
ON CONFLICT (id) DO NOTHING;
