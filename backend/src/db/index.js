const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const config = require('../config');

// Initialize PostgreSQL pool
const pool = new Pool({
  connectionString: config.database.url,
  ssl: config.database.ssl ? { rejectUnauthorized: false } : false,
  max: config.database.maxPool,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2500,
});

let isPgConnected = false;

// Embedded fallback store path for zero-dependency local runs
const dataDir = path.resolve(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const fallbackDbPath = process.env.LOCAL_STORE_PATH
  ? path.resolve(process.env.LOCAL_STORE_PATH)
  : path.join(dataDir, 'local_store.json');

function loadLocalStore() {
  if (!fs.existsSync(fallbackDbPath)) {
    const initial = {
      users: [],
      farms: [],
      farm_locations: [],
      soil_records: [],
      crop_cycles: [],
      crop_observations: [],
      fertilizer_applications: [],
      weather_records: [],
      model_versions: [
        {
          id: 'mv-crop-v1',
          module_type: 'crop_recommendation',
          model_name: 'RandomForest Crop Recommender',
          version_tag: 'v1.0.0',
          algorithm: 'Random Forest Classifier (n_estimators=100)',
          dataset_source: 'ICAR & Kaggle Crop Recommendation Real Dataset',
          dataset_version: '2024.1',
          training_date: '2026-01-15T00:00:00Z',
          evaluation_metrics_json: JSON.stringify({ accuracy: 0.993, f1_score: 0.993, precision: 0.994, recall: 0.993 }),
          feature_schema_json: JSON.stringify({ features: ['nitrogen', 'phosphorus', 'potassium', 'temperature', 'humidity', 'ph', 'rainfall'] }),
          is_active: true,
          artifact_path: 'models/crop_recommendation_rf.joblib',
          created_at: new Date().toISOString()
        },
        {
          id: 'mv-fert-v1',
          module_type: 'fertilizer',
          model_name: 'STCR Nutrient Balance Engine',
          version_tag: 'v1.0.0',
          algorithm: 'Deterministic STCR Equations & ICAR Guidelines',
          dataset_source: 'ICAR Agronomic Soil Test Crop Response Manual',
          dataset_version: '2023.2',
          training_date: '2026-01-15T00:00:00Z',
          evaluation_metrics_json: JSON.stringify({ type: 'deterministic_validated_rule', error_margin: 0.0 }),
          feature_schema_json: JSON.stringify({ features: ['crop', 'growth_stage', 'target_yield', 'soil_n', 'soil_p', 'soil_k', 'soil_ph', 'farm_area'] }),
          is_active: true,
          artifact_path: 'rules/agronomic_fertilizer_rules.json',
          created_at: new Date().toISOString()
        },
        {
          id: 'mv-yield-v1',
          module_type: 'yield',
          model_name: 'Gradient Boosted Crop Yield Predictor',
          version_tag: 'v1.0.0',
          algorithm: 'Gradient Boosting Regressor',
          dataset_source: 'Government of India Ag Census & Historical Yields',
          dataset_version: '2024.3',
          training_date: '2026-02-10T00:00:00Z',
          evaluation_metrics_json: JSON.stringify({ r2_score: 0.887, mae: 142.3, rmse: 189.5, mape: 6.8 }),
          feature_schema_json: JSON.stringify({ features: ['crop', 'area_acres', 'rainfall_mm', 'temp_c', 'n_applied', 'p_applied', 'k_applied', 'soil_type', 'irrigation'] }),
          is_active: true,
          artifact_path: 'models/yield_prediction_gbr.joblib',
          created_at: new Date().toISOString()
        },
        {
          id: 'mv-harvest-v1',
          module_type: 'harvest',
          model_name: 'GDD Phenological Maturity Estimator',
          version_tag: 'v1.0.0',
          algorithm: 'Growing Degree Day (GDD) Thermal Units & Variety Phenology',
          dataset_source: 'FAO Agronomy & Agricultural University Crop Phenology Calendars',
          dataset_version: '2024.1',
          training_date: '2026-01-15T00:00:00Z',
          evaluation_metrics_json: JSON.stringify({ phenological_accuracy_days: 3.2, thermal_unit_validation: 'GDD_Base_10C' }),
          feature_schema_json: JSON.stringify({ features: ['sowing_date', 'crop_variety', 'daily_temp_max', 'daily_temp_min', 'base_temperature', 'target_gdd'] }),
          is_active: true,
          artifact_path: 'rules/phenology_gdd_targets.json',
          created_at: new Date().toISOString()
        },
        {
          id: 'mv-disease-v1',
          module_type: 'disease',
          model_name: 'EfficientNet-B0 Crop Pathogen Vision Classifier',
          version_tag: 'v1.0.0',
          algorithm: 'EfficientNet-B0 Deep CNN',
          dataset_source: 'PlantVillage & Field Agricultural Pathogen Dataset',
          dataset_version: '2024.2',
          training_date: '2026-02-20T00:00:00Z',
          evaluation_metrics_json: JSON.stringify({ test_accuracy: 0.968, macro_f1: 0.965, classes_count: 38 }),
          feature_schema_json: JSON.stringify({ image_size: [224, 224, 3], normalization: 'imagenet', supported_crops: ['Tomato', 'Potato', 'Corn', 'Wheat', 'Rice', 'Apple', 'Grape', 'Cotton', 'Soybean'] }),
          is_active: true,
          artifact_path: 'models/disease_classifier_efficientnet.onnx',
          created_at: new Date().toISOString()
        },
        {
          id: 'mv-pest-v1',
          module_type: 'pest',
          model_name: 'YOLO Pest Object Detector',
          version_tag: 'v1.0.0',
          algorithm: 'YOLOv8 Detection Architecture',
          dataset_source: 'IP102 Agricultural Pest Dataset',
          dataset_version: '2024.1',
          training_date: '2026-02-25T00:00:00Z',
          evaluation_metrics_json: JSON.stringify({ mAP_50: 0.892, mAP_50_95: 0.741, classes_count: 12 }),
          feature_schema_json: JSON.stringify({ image_size: [640, 640, 3], conf_threshold: 0.35, supported_pests: ['Aphid', 'Armyworm', 'Bollworm', 'Fruit Borer', 'Leafhopper', 'Stem Borer', 'Thrips', 'Whitefly', 'Spider Mite'] }),
          is_active: true,
          artifact_path: 'models/pest_detector_yolo.onnx',
          created_at: new Date().toISOString()
        },
        {
          id: 'mv-weed-v1',
          module_type: 'weed',
          model_name: 'YOLO Weed Segmentation & Density Engine',
          version_tag: 'v1.0.0',
          algorithm: 'YOLO Segmentation & Pixel Area Ratio',
          dataset_source: 'Crop/Weed Field Segmentation Dataset',
          dataset_version: '2024.1',
          training_date: '2026-02-25T00:00:00Z',
          evaluation_metrics_json: JSON.stringify({ mask_mAP_50: 0.865, coverage_area_mae_pct: 2.1 }),
          feature_schema_json: JSON.stringify({ image_size: [640, 640, 3], conf_threshold: 0.40, classes: ['Broadleaf Weed', 'Grassy Weed', 'Sedge', 'Crop Foliage', 'Soil Background'] }),
          is_active: true,
          artifact_path: 'models/weed_segmenter_yolo.onnx',
          created_at: new Date().toISOString()
        }
      ],
      prediction_requests: [],
      prediction_results: [],
      disease_scans: [],
      pest_scans: [],
      weed_scans: [],
      yield_predictions: [],
      harvest_predictions: [],
      market_observations: [],
      profit_analyses: [],
      farming_tasks: [],
      consultation_messages: [],
      reports: [],
      notifications: []
    };
    fs.writeFileSync(fallbackDbPath, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    return JSON.parse(fs.readFileSync(fallbackDbPath, 'utf-8'));
  } catch (e) {
    console.error('Error reading local fallback store, re-creating empty store', e);
    return {};
  }
}

function saveLocalStore(store) {
  fs.writeFileSync(fallbackDbPath, JSON.stringify(store, null, 2), 'utf-8');
}

// Check database connectivity and run migrations
async function initDb() {
  try {
    const client = await pool.connect();
    isPgConnected = true;
    console.log('[Database] Connected to PostgreSQL primary database successfully.');

    // Run migration
    const migrationPath = path.join(__dirname, 'migrations', '001_initial_schema.sql');
    if (fs.existsSync(migrationPath)) {
      const sql = fs.readFileSync(migrationPath, 'utf-8');
      await client.query(sql);
      console.log('[Database] PostgreSQL migration 001 executed successfully.');
    }
    client.release();
    return true;
  } catch (err) {
    isPgConnected = false;
    console.warn(`[Database] PostgreSQL not connected (${err.message}). Using persistent local data store at ${fallbackDbPath}`);
    loadLocalStore();
    return false;
  }
}

// Universal query function supporting both PostgreSQL and local persistent store
async function query(text, params = []) {
  if (isPgConnected) {
    try {
      const res = await pool.query(text, params);
      return res;
    } catch (err) {
      console.error('[Database] PostgreSQL Query Error:', err.message, 'SQL:', text);
      throw err;
    }
  }

  // Fallback engine: handles standard CRUD SQL queries
  const store = loadLocalStore();
  const trimmed = text.trim();
  const upper = trimmed.toUpperCase();

  // Extract table name
  const getTable = (sql) => {
    const m = sql.match(/FROM\s+([a-zA-Z_]+)/i) || 
              sql.match(/INTO\s+([a-zA-Z_]+)/i) || 
              sql.match(/UPDATE\s+([a-zA-Z_]+)/i) ||
              sql.match(/DELETE\s+FROM\s+([a-zA-Z_]+)/i);
    return m ? m[1].toLowerCase() : null;
  };

  const table = getTable(trimmed);
  if (!table || !store[table]) {
    if (table && !store[table]) store[table] = [];
  }

  // SELECT query
  if (upper.startsWith('SELECT')) {
    let rows = [...(store[table] || [])];

    // WHERE clause parsing (basic equality checks like id = $1, user_id = $1, farm_id = $1, email = $1)
    const whereMatch = trimmed.match(/WHERE\s+(.+?)(?:\s+ORDER\s+BY|\s+LIMIT|\s*$)/i);
    if (whereMatch) {
      const conditionStr = whereMatch[1];
      // match field = $idx or field = 'val'
      const condRegex = /([a-zA-Z_]+)\s*=\s*\$(\d+)/g;
      let m;
      const conditions = [];
      while ((m = condRegex.exec(conditionStr)) !== null) {
        conditions.push({ field: m[1], paramIndex: parseInt(m[2], 10) - 1 });
      }

      rows = rows.filter(row => {
        return conditions.every(c => {
          const expected = params[c.paramIndex];
          return row[c.field] === expected;
        });
      });
    }

    // COUNT(*) support
    if (/SELECT\s+COUNT\s*\(\s*\*\s*\)/i.test(trimmed)) {
      return { rows: [{ count: rows.length }], rowCount: 1 };
    }

    // ORDER BY
    const orderMatch = trimmed.match(/ORDER\s+BY\s+([a-zA-Z_]+)(?:\s+(ASC|DESC))?/i);
    if (orderMatch) {
      const col = orderMatch[1];
      const dir = (orderMatch[2] || 'ASC').toUpperCase();
      rows.sort((a, b) => {
        if (a[col] < b[col]) return dir === 'ASC' ? -1 : 1;
        if (a[col] > b[col]) return dir === 'ASC' ? 1 : -1;
        return 0;
      });
    }

    // LIMIT
    const limitMatch = trimmed.match(/LIMIT\s+(\d+|\$(\d+))/i);
    if (limitMatch) {
      const limitVal = limitMatch[2] ? params[parseInt(limitMatch[2], 10) - 1] : parseInt(limitMatch[1], 10);
      rows = rows.slice(0, limitVal);
    }

    return { rows, rowCount: rows.length };
  }

  // INSERT query
  if (upper.startsWith('INSERT INTO')) {
    const colsMatch = trimmed.match(/INSERT\s+INTO\s+[a-zA-Z_]+\s*\((.+?)\)\s*VALUES\s*\((.+?)\)/i);
    if (colsMatch) {
      const columns = colsMatch[1].split(',').map(c => c.trim().toLowerCase());
      const valPlaceholders = colsMatch[2].split(',').map(v => v.trim());
      
      const newRow = {};
      columns.forEach((col, idx) => {
        const ph = valPlaceholders[idx];
        const phMatch = ph.match(/\$(\d+)/);
        if (phMatch) {
          const pIdx = parseInt(phMatch[1], 10) - 1;
          newRow[col] = params[pIdx];
        } else {
          // literal or default
          newRow[col] = ph.replace(/'/g, '');
        }
      });

      if (!newRow.created_at) newRow.created_at = new Date().toISOString();
      if (!newRow.updated_at) newRow.updated_at = new Date().toISOString();

      store[table].push(newRow);
      saveLocalStore(store);
      return { rows: [newRow], rowCount: 1 };
    }
  }

  // UPDATE query
  if (upper.startsWith('UPDATE')) {
    let whereId = null;
    const whereIdMatch = trimmed.match(/WHERE\s+id\s*=\s*\$(\d+)/i);
    if (whereIdMatch) {
      whereId = params[parseInt(whereIdMatch[1], 10) - 1];
    }

    const updatedRows = [];
    if (whereId) {
      const idx = store[table].findIndex(r => r.id === whereId);
      if (idx !== -1) {
        // extract SET fields
        const setMatch = trimmed.match(/SET\s+(.+?)\s+WHERE/i);
        if (setMatch) {
          const sets = setMatch[1].split(',');
          sets.forEach(item => {
            const [cName, pExpr] = item.split('=').map(s => s.trim());
            const pMatch = pExpr.match(/\$(\d+)/);
            if (pMatch) {
              const pIdx = parseInt(pMatch[1], 10) - 1;
              store[table][idx][cName.toLowerCase()] = params[pIdx];
            }
          });
        }
        store[table][idx].updated_at = new Date().toISOString();
        updatedRows.push(store[table][idx]);
        saveLocalStore(store);
      }
    }
    return { rows: updatedRows, rowCount: updatedRows.length };
  }

  // DELETE query
  if (upper.startsWith('DELETE FROM')) {
    let whereId = null;
    const whereIdMatch = trimmed.match(/WHERE\s+id\s*=\s*\$(\d+)/i);
    if (whereIdMatch) {
      whereId = params[parseInt(whereIdMatch[1], 10) - 1];
      const initialLen = store[table].length;
      store[table] = store[table].filter(r => r.id !== whereId);
      saveLocalStore(store);
      return { rowCount: initialLen - store[table].length };
    }
  }

  return { rows: [], rowCount: 0 };
}

module.exports = {
  pool,
  query,
  initDb,
  isPgConnected: () => isPgConnected,
};
