-- Model registry rows describe the models actually deployed (Dec 2026). Versions and metrics
-- are also overlaid live from the ML service by GET /api/ai/models, so these stay in step.

UPDATE model_versions SET model_name = 'Crop Recommender', version_tag = '3.0.0',
  algorithm = 'Random Forest with sigmoid probability calibration (22 crops)',
  dataset_source = 'Kaggle Crop Recommendation dataset (N, P, K, temperature, humidity, pH, rainfall)',
  evaluation_metrics_json = '{"source": "ml-service /api/v1/models/evaluation"}'
  WHERE id = 'mv-crop-v1';

UPDATE model_versions SET model_name = 'Leaf Disease Classifier', version_tag = '6.0.0',
  algorithm = 'EfficientNet-B0, fully fine-tuned jointly with the pest head; temperature-calibrated (54 classes)',
  dataset_source = 'PlantVillage + PlantDoc field photos + Indian crops: rice, wheat (LeafScanAI), cotton (AgML), chilli (COLD)',
  evaluation_metrics_json = '{"source": "ml-service /api/v1/models/evaluation"}',
  feature_schema_json = '{"image_size": [224, 224, 3], "normalization": "imagenet", "classes": 54}',
  artifact_path = 'models/vision_efficientnet_b0.onnx'
  WHERE id = 'mv-disease-v1';

UPDATE model_versions SET model_name = 'Insect Pest Classifier', version_tag = '2.0.0',
  algorithm = 'EfficientNet-B0 (shared with disease model) + MLP head; confidence and novelty gated',
  dataset_source = 'IP102 (102 insect classes) + leaf photos as "no insect"',
  evaluation_metrics_json = '{"source": "ml-service /api/v1/models/evaluation"}',
  is_active = true, artifact_path = 'models/vision_efficientnet_b0.onnx'
  WHERE id = 'mv-pest-v1';

UPDATE model_versions SET version_tag = '4.0.0-heuristic' WHERE id = 'mv-weed-v1';

UPDATE model_versions SET model_name = 'Crop Yield Predictor', version_tag = '3.0.0',
  algorithm = 'CatBoost regressor with per-crop holdout error margins',
  dataset_source = 'Repository dataset ml-service/app/data/historical_yield_data.csv (22 crops, benchmark-style)',
  evaluation_metrics_json = '{"source": "ml-service /api/v1/models/evaluation"}',
  artifact_path = 'models/yield_prediction_gbr.joblib'
  WHERE id = 'mv-yield-v1';

UPDATE model_versions SET model_name = 'STCR Fertilizer Advisor', version_tag = 'rules',
  evaluation_metrics_json = '{"type": "published ICAR STCR equations; no learned model"}'
  WHERE id = 'mv-fert-v1';

UPDATE model_versions SET model_name = 'GDD Harvest Estimator', version_tag = 'rules',
  evaluation_metrics_json = '{"type": "growing-degree-day phenology rules; not validated against farm harvest dates"}'
  WHERE id = 'mv-harvest-v1';

UPDATE model_versions SET model_name = 'Mandi Price Outlook', version_tag = '2.0.0',
  algorithm = 'Latest daily median price with a backtested ~95% likely range (random-walk outlook)',
  evaluation_metrics_json = '{"backtest": "Agmarknet Apr-Dec 2026, 8 commodities", "mape_14d_pct": 5.5, "range_coverage_14d_pct": 92.9}'
  WHERE id = 'mv-market-v1';
