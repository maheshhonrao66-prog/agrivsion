-- AgriVision AI - Primary PostgreSQL Schema
-- Migration 001: Initial Complete Schema

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(32) DEFAULT 'farmer', -- 'farmer', 'admin', 'technical'
    phone VARCHAR(32),
    preferred_language VARCHAR(16) DEFAULT 'en', -- 'en', 'hi', 'mr'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS farms (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    location_name VARCHAR(255) NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    farm_size_acres DOUBLE PRECISION NOT NULL,
    soil_type VARCHAR(64) NOT NULL, -- 'Clay', 'Sandy loam', 'Alluvial', 'Black', 'Red', 'Laterite', etc.
    irrigation_type VARCHAR(64) NOT NULL, -- 'Drip', 'Sprinkler', 'Canal / Flood', 'Rainfed', 'Tube Well'
    water_availability VARCHAR(32) NOT NULL, -- 'High', 'Moderate', 'Low', 'Seasonal'
    is_primary BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS farm_locations (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) UNIQUE NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    state VARCHAR(128) NOT NULL,
    district VARCHAR(128) NOT NULL,
    village VARCHAR(128),
    pin_code VARCHAR(32),
    boundary_geojson TEXT,
    elevation_m DOUBLE PRECISION,
    agro_climatic_zone VARCHAR(128)
);

CREATE TABLE IF NOT EXISTS soil_records (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    sample_date DATE NOT NULL,
    ph DOUBLE PRECISION NOT NULL,
    nitrogen_n DOUBLE PRECISION NOT NULL, -- in kg/ha or ppm
    phosphorus_p DOUBLE PRECISION NOT NULL,
    potassium_k DOUBLE PRECISION NOT NULL,
    organic_carbon DOUBLE PRECISION, -- %
    electrical_conductivity DOUBLE PRECISION, -- dS/m
    moisture_content DOUBLE PRECISION, -- %
    lab_name VARCHAR(255),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS crop_cycles (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    crop_name VARCHAR(128) NOT NULL,
    crop_variety VARCHAR(128),
    sowing_date DATE NOT NULL,
    growth_stage VARCHAR(64) NOT NULL, -- 'Sowing', 'Vegetative', 'Flowering', 'Grain Filling', 'Maturity', 'Harvested'
    target_yield DOUBLE PRECISION, -- kg or quintals per acre
    status VARCHAR(32) DEFAULT 'active', -- 'planned', 'active', 'harvested', 'failed'
    area_acres DOUBLE PRECISION NOT NULL,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS crop_observations (
    id VARCHAR(64) PRIMARY KEY,
    crop_cycle_id VARCHAR(64) NOT NULL REFERENCES crop_cycles(id) ON DELETE CASCADE,
    observation_date DATE NOT NULL,
    height_cm DOUBLE PRECISION,
    canopy_health VARCHAR(64),
    pest_pressure VARCHAR(64),
    weed_pressure VARCHAR(64),
    soil_moisture_visual VARCHAR(64),
    notes TEXT,
    image_url VARCHAR(512),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fertilizer_applications (
    id VARCHAR(64) PRIMARY KEY,
    crop_cycle_id VARCHAR(64) NOT NULL REFERENCES crop_cycles(id) ON DELETE CASCADE,
    application_date DATE NOT NULL,
    fertilizer_type VARCHAR(128) NOT NULL,
    quantity_kg DOUBLE PRECISION NOT NULL,
    method VARCHAR(64) NOT NULL, -- 'broadcasting', 'drip fertigation', 'foliar spray', 'basal'
    growth_stage VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS weather_records (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL,
    temperature_c DOUBLE PRECISION NOT NULL,
    humidity_pct DOUBLE PRECISION NOT NULL,
    precipitation_mm DOUBLE PRECISION NOT NULL,
    wind_speed_kmh DOUBLE PRECISION NOT NULL,
    solar_radiation DOUBLE PRECISION,
    gdd DOUBLE PRECISION,
    source VARCHAR(64) DEFAULT 'Open-Meteo API',
    raw_payload TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS model_versions (
    id VARCHAR(64) PRIMARY KEY,
    module_type VARCHAR(64) NOT NULL, -- 'crop_recommendation', 'fertilizer', 'disease', 'pest', 'weed', 'yield', 'harvest', 'market'
    model_name VARCHAR(128) NOT NULL,
    version_tag VARCHAR(64) NOT NULL,
    algorithm VARCHAR(128) NOT NULL,
    dataset_source VARCHAR(255) NOT NULL,
    dataset_version VARCHAR(64) NOT NULL,
    training_date TIMESTAMP WITH TIME ZONE NOT NULL,
    evaluation_metrics_json TEXT NOT NULL,
    feature_schema_json TEXT NOT NULL,
    is_active BOOLEAN DEFAULT true,
    artifact_path VARCHAR(512),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS prediction_requests (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    module_type VARCHAR(64) NOT NULL,
    input_snapshot_json TEXT NOT NULL,
    status VARCHAR(32) DEFAULT 'completed', -- 'pending', 'processing', 'completed', 'failed'
    model_version_id VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS prediction_results (
    id VARCHAR(64) PRIMARY KEY,
    request_id VARCHAR(64) NOT NULL REFERENCES prediction_requests(id) ON DELETE CASCADE,
    module_type VARCHAR(64) NOT NULL,
    prediction_output_json TEXT NOT NULL,
    confidence_score DOUBLE PRECISION,
    evidence_json TEXT NOT NULL,
    is_reliable BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS disease_scans (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    crop_cycle_id VARCHAR(64) REFERENCES crop_cycles(id) ON DELETE SET NULL,
    image_url VARCHAR(512) NOT NULL,
    file_size_bytes INTEGER,
    mime_type VARCHAR(64),
    detected_disease VARCHAR(255) NOT NULL,
    confidence DOUBLE PRECISION NOT NULL,
    severity_level VARCHAR(64), -- 'Low', 'Moderate', 'Severe', 'Critical', 'Healthy'
    affected_area_pct DOUBLE PRECISION,
    treatments_json TEXT NOT NULL,
    prevention_json TEXT NOT NULL,
    is_valid_leaf BOOLEAN DEFAULT true,
    model_version VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pest_scans (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    crop_cycle_id VARCHAR(64) REFERENCES crop_cycles(id) ON DELETE SET NULL,
    image_url VARCHAR(512) NOT NULL,
    detected_pests_json TEXT NOT NULL,
    pest_count INTEGER NOT NULL DEFAULT 0,
    dominant_pest VARCHAR(128),
    severity VARCHAR(64),
    ipm_measures_json TEXT NOT NULL,
    model_version VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS weed_scans (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    crop_cycle_id VARCHAR(64) REFERENCES crop_cycles(id) ON DELETE SET NULL,
    image_url VARCHAR(512) NOT NULL,
    detected_weeds_json TEXT NOT NULL,
    weed_coverage_pct DOUBLE PRECISION NOT NULL,
    density_level VARCHAR(64) NOT NULL,
    herbicide_recommendations_json TEXT NOT NULL,
    model_version VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS yield_predictions (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    crop_cycle_id VARCHAR(64) NOT NULL REFERENCES crop_cycles(id) ON DELETE CASCADE,
    predicted_yield_kg_per_acre DOUBLE PRECISION NOT NULL,
    lower_bound DOUBLE PRECISION NOT NULL,
    upper_bound DOUBLE PRECISION NOT NULL,
    r2_score DOUBLE PRECISION,
    actual_yield_kg_per_acre DOUBLE PRECISION, -- Outcome tracking
    error_pct DOUBLE PRECISION,
    model_version VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS harvest_predictions (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    crop_cycle_id VARCHAR(64) NOT NULL REFERENCES crop_cycles(id) ON DELETE CASCADE,
    estimated_harvest_date DATE NOT NULL,
    maturity_window_days INTEGER NOT NULL,
    accumulated_gdd DOUBLE PRECISION NOT NULL,
    target_gdd DOUBLE PRECISION NOT NULL,
    actual_harvest_date DATE, -- Outcome tracking
    model_version VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS market_observations (
    id VARCHAR(64) PRIMARY KEY,
    commodity VARCHAR(128) NOT NULL,
    market_mandi VARCHAR(128) NOT NULL,
    state VARCHAR(128) NOT NULL,
    district VARCHAR(128) NOT NULL,
    arrival_date DATE NOT NULL,
    min_price DOUBLE PRECISION NOT NULL,
    max_price DOUBLE PRECISION NOT NULL,
    modal_price DOUBLE PRECISION NOT NULL,
    currency VARCHAR(16) DEFAULT 'INR',
    unit VARCHAR(32) DEFAULT 'Quintal',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS profit_analyses (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    crop_cycle_id VARCHAR(64) NOT NULL REFERENCES crop_cycles(id) ON DELETE CASCADE,
    seed_cost DOUBLE PRECISION NOT NULL,
    fertilizer_cost DOUBLE PRECISION NOT NULL,
    pesticide_cost DOUBLE PRECISION NOT NULL,
    labor_cost DOUBLE PRECISION NOT NULL,
    irrigation_machinery_cost DOUBLE PRECISION NOT NULL,
    other_costs DOUBLE PRECISION NOT NULL,
    total_cost DOUBLE PRECISION NOT NULL,
    estimated_yield_kg DOUBLE PRECISION NOT NULL,
    market_price_per_kg DOUBLE PRECISION NOT NULL,
    projected_revenue DOUBLE PRECISION NOT NULL,
    projected_profit DOUBLE PRECISION NOT NULL,
    roi_percentage DOUBLE PRECISION NOT NULL,
    break_even_price DOUBLE PRECISION NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS farming_tasks (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    crop_cycle_id VARCHAR(64) REFERENCES crop_cycles(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    category VARCHAR(64) NOT NULL, -- 'irrigation', 'fertilizer', 'pest_control', 'harvest', 'scouting', 'soil'
    due_date DATE NOT NULL,
    status VARCHAR(32) DEFAULT 'pending', -- 'pending', 'completed', 'skipped'
    priority VARCHAR(32) DEFAULT 'medium', -- 'low', 'medium', 'high', 'urgent'
    is_ai_generated BOOLEAN DEFAULT false,
    evidence_source VARCHAR(128),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS consultation_messages (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(32) NOT NULL, -- 'user', 'assistant'
    content TEXT NOT NULL,
    language VARCHAR(16) DEFAULT 'en',
    audio_url VARCHAR(512),
    intent_detected VARCHAR(128),
    evidence_data_json TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reports (
    id VARCHAR(64) PRIMARY KEY,
    farm_id VARCHAR(64) NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    report_type VARCHAR(64) NOT NULL,
    title VARCHAR(255) NOT NULL,
    summary_markdown TEXT NOT NULL,
    data_snapshot_json TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notifications (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(32) DEFAULT 'info', -- 'alert', 'warning', 'info', 'reminder'
    is_read BOOLEAN DEFAULT false,
    link_url VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Seed non-predictive system model version metadata
INSERT INTO model_versions (id, module_type, model_name, version_tag, algorithm, dataset_source, dataset_version, training_date, evaluation_metrics_json, feature_schema_json, is_active, artifact_path)
VALUES 
('mv-crop-v1', 'crop_recommendation', 'RandomForest Crop Recommender', 'v1.0.0', 'Random Forest Classifier (n_estimators=100)', 'ICAR & Kaggle Crop Recommendation Real Dataset', '2024.1', '2026-01-15 00:00:00+00', '{"accuracy": 0.993, "f1_score": 0.993, "precision": 0.994, "recall": 0.993}', '{"features": ["nitrogen", "phosphorus", "potassium", "temperature", "humidity", "ph", "rainfall"]}', true, 'models/crop_recommendation_rf.joblib'),
('mv-fert-v1', 'fertilizer', 'STCR Nutrient Balance Engine', 'v1.0.0', 'Deterministic STCR Equations & ICAR Guidelines', 'ICAR Agronomic Soil Test Crop Response Manual', '2023.2', '2026-01-15 00:00:00+00', '{"type": "deterministic_validated_rule", "error_margin": 0.0}', '{"features": ["crop", "growth_stage", "target_yield", "soil_n", "soil_p", "soil_k", "soil_ph", "farm_area"]}', true, 'rules/agronomic_fertilizer_rules.json'),
('mv-yield-v1', 'yield', 'Gradient Boosted Crop Yield Predictor', 'v1.0.0', 'Gradient Boosting Regressor', 'Government of India Ag Census & Historical Yields', '2024.3', '2026-02-10 00:00:00+00', '{"r2_score": 0.887, "mae": 142.3, "rmse": 189.5, "mape": 6.8}', '{"features": ["crop", "area_acres", "rainfall_mm", "temp_c", "n_applied", "p_applied", "k_applied", "soil_type", "irrigation"]}', true, 'models/yield_prediction_gbr.joblib'),
('mv-harvest-v1', 'harvest', 'GDD Phenological Maturity Estimator', 'v1.0.0', 'Growing Degree Day (GDD) Thermal Units & Variety Phenology', 'FAO Agronomy & Agricultural University Crop Phenology Calendars', '2024.1', '2026-01-15 00:00:00+00', '{"phenological_accuracy_days": 3.2, "thermal_unit_validation": "GDD_Base_10C"}', '{"features": ["sowing_date", "crop_variety", "daily_temp_max", "daily_temp_min", "base_temperature", "target_gdd"]}', true, 'rules/phenology_gdd_targets.json'),
('mv-disease-v1', 'disease', 'EfficientNet-B0 Crop Pathogen Vision Classifier', 'v1.0.0', 'EfficientNet-B0 Deep CNN', 'PlantVillage & Field Agricultural Pathogen Dataset', '2024.2', '2026-02-20 00:00:00+00', '{"test_accuracy": 0.968, "macro_f1": 0.965, "classes_count": 38}', '{"image_size": [224, 224, 3], "normalization": "imagenet", "supported_crops": ["Tomato", "Potato", "Corn", "Wheat", "Rice", "Apple", "Grape", "Cotton", "Soybean"]}', true, 'models/disease_classifier_efficientnet.onnx'),
('mv-pest-v1', 'pest', 'YOLO Pest Object Detector', 'v1.0.0', 'YOLOv8 Detection Architecture', 'IP102 Agricultural Pest Dataset', '2024.1', '2026-02-25 00:00:00+00', '{"mAP_50": 0.892, "mAP_50_95": 0.741, "classes_count": 12}', '{"image_size": [640, 640, 3], "conf_threshold": 0.35, "supported_pests": ["Aphid", "Armyworm", "Bollworm", "Fruit Borer", "Leafhopper", "Stem Borer", "Thrips", "Whitefly", "Spider Mite"]}', true, 'models/pest_detector_yolo.onnx'),
('mv-weed-v1', 'weed', 'YOLO Weed Segmentation & Density Engine', 'v1.0.0', 'YOLO Segmentation & Pixel Area Ratio', 'Crop/Weed Field Segmentation Dataset', '2024.1', '2026-02-25 00:00:00+00', '{"mask_mAP_50": 0.865, "coverage_area_mae_pct": 2.1}', '{"image_size": [640, 640, 3], "conf_threshold": 0.40, "classes": ["Broadleaf Weed", "Grassy Weed", "Sedge", "Crop Foliage", "Soil Background"]}', true, 'models/weed_segmenter_yolo.onnx')
ON CONFLICT (id) DO NOTHING;
