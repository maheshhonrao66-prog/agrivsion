-- Insect pest identification (IP102-trained classifier in the ML service).

ALTER TABLE pest_scans ADD COLUMN IF NOT EXISTS confidence DOUBLE PRECISION;
ALTER TABLE pest_scans ADD COLUMN IF NOT EXISTS likely_species VARCHAR(160);
CREATE INDEX IF NOT EXISTS idx_pest_scans_farm_created ON pest_scans (farm_id, created_at DESC);

-- Registry row describes the deployed model; live metrics come from the ML service.
UPDATE model_versions SET
  model_name = 'Insect Pest Classifier',
  version_tag = '1.0.0',
  algorithm = 'EfficientNet-B0 features (shared with disease model) + trained head; confidence-gated',
  dataset_source = 'IP102 (102 crop-pest classes) + PlantVillage leaves as no-insect class',
  dataset_version = 'IP102 official train/val/test split',
  evaluation_metrics_json = '{"source": "ml-service /api/v1/models/evaluation"}',
  feature_schema_json = '{"input": "RGB image", "image_size": [224, 224, 3]}',
  is_active = true,
  artifact_path = 'models/pest_head.pt'
WHERE id = 'mv-pest-v1';
