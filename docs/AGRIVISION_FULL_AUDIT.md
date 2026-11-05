# AgriVision AI Full Audit

**Audit date:** 18 October 2026  
**Scope:** Repository, source, checked-in artifacts/data, available automated checks, and in-process API verification.  
**Overall result:** **FAIL for production readiness.** Core analytical code and the frontend bundle build, but multiple crop health features lack trained models and the supplied evaluation claims cannot be treated as independent validation.

## Executive summary

- Frontend production build: **PASS**. Vite built successfully. The generated JavaScript bundle is 966.32 kB minified and triggers Vite's 500 kB chunk-size warning.
- ML analytical suite: **PASS**, 18 tests passed after adding fail-closed regression checks.
- Backend integration suite: **FAIL / BLOCKED**, 0 of 26 passed because it expects a backend at `localhost:5000` and none was running. The tests write accounts, farms and predictions, so they were not rerun against the existing persistent local store.
- ML API: **PASS for the tested behaviors** using FastAPI's in-process test client. Health is correctly `degraded`; disease and pest uploads return `MODEL_UNAVAILABLE`.
- Express API: **PASS for in-process health and CORS checks**. `/health` responds healthy, `/api/health` responds degraded with current dependency state, and an untrusted origin receives no `Access-Control-Allow-Origin` header.
- Browser route, refresh, responsive layout, and interaction testing: **NOT TESTED**. No browser automation was configured or run.
- Docker, PostgreSQL, Redis, and MinIO startup: **BLOCKED**. Docker is not installed in this environment. Full database-backed and end-to-end flows were not verified.
- Crop recommendation and yield metrics were reproduced on the same fixed random holdout used by the training scripts. These are **reproduced training evaluation results**, not independent test results: each training script selects its champion using the holdout metrics.
- Disease checkpoint is initialized with random weights by `train_cv_vision_v3.py`; its metadata does not establish completed training. Pest has no detector checkpoint. Both previously returned confident-looking outputs; inference now fails closed. Weed coverage is a color-index heuristic, not a trained segmentation model.

## Checklist and findings

| Severity | Status | Finding and evidence | Remediation |
|---|---|---|---|
| Critical | FIXED | Disease inference used a randomly initialized EfficientNet checkpoint when the classifier returned uncertain output, then assigned a disease from RGB/lesion heuristics and fabricated confidence. `train_cv_vision_v3.py` explicitly initializes and saves random classifier weights. | Disease inference now requires `training_status: completed` in metadata and a checkpoint. Without verified provenance it returns `MODEL_UNAVAILABLE`; uncertain model output returns `INSUFFICIENT_DATA`. No replacement predictions are fabricated. |
| Critical | FIXED | Pest detector had metadata but no pest model artifact. `pest_detector.py` inferred insect classes from image gradients and average color, with fixed confidence values. | Without `pest_detector.onnx`, inference now returns `MODEL_UNAVAILABLE` without detections. Backend orchestration propagates this state and does not persist a fake scan. |
| High | FIXED | Express CORS accepted every origin regardless of configuration. | CORS now permits configured origins and localhost origins only outside production; disallowed origins get no CORS permission. Verified with an untrusted origin. ML CORS is configured from `CORS_ORIGINS`, defaulting to `http://localhost:8080`. |
| High | FIXED | ML health advertised disease/pest as ready based on a model object or class metadata, even when untrained/unavailable; overall status remained healthy. | Health now reports `degraded`, disease/pest false, and weed `heuristic_only`. Express `/api/health` reflects ML degradation. |
| High | FIXED | Disease/pest backend orchestration could translate ML service error payloads into normal analysis results; universal scan supplied hardcoded confidence percentages and claimed all-model confirmation. | Backend now propagates unavailable/unsupported states; universal scan no longer invents confidence and labels weed output as a color-index heuristic. |
| High | FAIL | Docker Compose contains default known database, MinIO and JWT credentials; `backend/src/config/index.js` also has a static JWT fallback. `.env.example` contains development credentials. Values intentionally omitted from this report. | Require deployment secrets from a secure environment before exposing the stack. Remove unsafe production defaults and reject missing or known-default secrets at production startup. |
| High | NOT TESTED | Uploaded files are served from a public `/uploads` static path. No access-controlled image retrieval was verified. | Review whether farm images are private; if so, use authenticated/authorized object retrieval and avoid public static serving. |
| Medium | FIXED | ML service health gave no indication that important vision models were absent. | Health now surfaces missing model readiness and heuristic-only weed analysis. |
| Medium | FAIL | Backend integration tests are coupled to a live fixed-port server and mutate the persistent fallback store. In the attempted run, all 26 tests failed at connection time or cascaded from missing setup. | Refactor tests to launch an isolated backend with an isolated data store and clean it up after the run. |
| Medium | NOT TESTED | Browser-only route rendering, responsive layout, form states, auth redirects, and refresh behavior were not exercised. | Run browser automation against a test deployment after services and test data are isolated. |
| Medium | NOT VERIFIED | Crop/yield evaluation scripts choose the best model using the same holdout used to report final metrics. This makes the displayed holdout results optimistic after candidate selection. | Select models using training-only cross-validation, freeze the champion, then evaluate once on a reserved group/chronological test set. |
| Medium | NOT VERIFIED | Dataset provenance, licence, geography, and independent source were not documented in the repository data files. The training scripts' narrative metadata is not sufficient provenance evidence. | Add dataset source URLs, licence, collection method, date/geography and hashes; preserve source manifests. |
| Low | WARN | Frontend production JS bundle is 966.32 kB minified (>500 kB warning). | Consider route-level dynamic imports and vendor chunking. |

## Route and feature inventory

### Frontend routes

Routes are declared in `frontend/src/App.jsx`; aliases and redirects are included below.

| Route(s) | Feature | Status |
|---|---|---|
| `/login`, `/register` | Authentication | NOT TESTED in browser; source review only |
| `/`, `/dashboard` | Dashboard | NOT TESTED in browser |
| `/farms`, `/my-farm`, `/farm-profile` | Farm workspace/profile | NOT TESTED in browser |
| `/crop-intelligence/crop-recommendation`, `/crop-intelligence/crop-planning`, `/crop-recommendation`, `/crop-planning` | Crop recommendation/planning | API model is present; UI NOT TESTED |
| `/crop-intelligence/fertilizer`, `/crop-intelligence/fertilizer-guide`, `/crop-intelligence/fertilizer-advisor`, `/fertilizer-guide`, `/fertilizer-advisor` | Fertilizer advisor | Analytical tests PASS; UI NOT TESTED |
| `/crop-health/scan`, `/scan` | Unified crop scan | Disease/pest ML unavailable; weed is heuristic; UI NOT TESTED |
| `/crop-health/disease`, `/crop-health/disease-detection`, `/disease-detection` | Disease scan | BLOCKED by missing verified trained checkpoint |
| `/crop-health/pest`, `/crop-health/pest-detection`, `/pest-detection` | Pest scan | BLOCKED by missing detector checkpoint |
| `/crop-health/weed`, `/crop-health/weed-detection`, `/weed-detection` | Weed coverage | Heuristic only; not trained segmentation; UI NOT TESTED |
| `/production/yield`, `/production/expected-yield`, `/production/yield-prediction`, `/expected-yield`, `/yield-prediction` | Yield prediction | Model inference/unit tests PASS; UI NOT TESTED |
| `/production/harvest`, `/production/harvest-time`, `/production/harvest-prediction`, `/harvest-time`, `/harvest-prediction` | Harvest/GDD | Rule engine tests PASS; no observed-harvest accuracy evidence |
| `/market/prices`, `/market/market-prices`, `/market/market-price`, `/market-prices`, `/market-price` | Market prices/forecast | NOT TESTED against external/current source |
| `/market/profit`, `/market/profit-calculator`, `/market/profit-analysis`, `/profit-calculator`, `/profit-analysis` | Profit and ROI | API source includes deterministic calculator; end-to-end NOT TESTED |
| `/assistant` | Farmer assistant/RAG | NOT TESTED |
| `/calendar` | Farming calendar/tasks | NOT TESTED |
| `/reports` | Reports/history | NOT TESTED |
| `/settings` | Settings | NOT TESTED |
| `/admin`, `/admin/models` | Admin/model registry | NOT TESTED; server-side role authorization requires further review |

### API routes

- Express auth: `/api/auth/register`, `/login`, `/me`, `/profile`.
- Express farms: CRUD, context, soil records, crop cycles, fertilizers, tasks, reports, and outcome routes under `/api/farms`.
- Express AI: crop recommendation, fertilizer advisor, disease/pest/weed/universal scans, yield, harvest, copilot, consultation/history, models/admin overview, weather, market observations/forecast, and profit calculation/history under `/api/ai`.
- Express notifications: `/api/notifications`, `/api/notifications/:id/read`.
- ML FastAPI: `/health`, crop recommendation, fertilizer advice, disease/pest/weed detection, yield, harvest, market forecast, and `/api/v1/models/evaluation`.
- No Prisma schema or Prisma migrations were found. Database definition is SQL in `backend/src/db/migrations/001_initial_schema.sql`; the app also has a JSON fallback store.

## Service and test results

| Component/check | Result | Evidence |
|---|---|---|
| Frontend production build | PASS | `npm.cmd run build`; Vite 5.4.21 completed in 10.15s. Bundle warning above. |
| ML unit tests | PASS | `python -m pytest -q`: 18 passed in 6.54s after fixes. |
| Backend integration suite | FAIL / BLOCKED | `npm.cmd test`: 0/26; connection refused at `localhost:5000`. Do not interpret as 26 application defects; application server was not running and setup-dependent assertions cascaded. |
| ML FastAPI health | PASS (degraded as expected) | In-process `GET /health`: HTTP 200, status `degraded`, crop/fertilizer/yield/harvest available, disease/pest false, weed `heuristic_only`. |
| ML disease upload | PASS (safe failure) | Valid JPEG through `POST /api/v1/disease/detect` returned `MODEL_UNAVAILABLE`. |
| ML pest upload | PASS (safe failure) | Valid JPEG through `POST /api/v1/pest/detect` returned `MODEL_UNAVAILABLE`; no detections. |
| Express health and CORS | PASS | Ephemeral in-process listener: `/health` HTTP 200 healthy; `/api/health` HTTP 200 degraded; `https://attacker.invalid` received no allow-origin header. |
| Backend JavaScript syntax | PASS | `node --check` on app, AI orchestrator and prediction controller. |
| Database/migrations | BLOCKED | Docker absent; PostgreSQL connectivity/migrations and Redis/MinIO were not started or verified. Embedded fallback was reachable by read-only health check. |
| Browser route testing | NOT TESTED | No browser automation run. |
| External weather/market APIs | NOT TESTED | No live source assertions were made. |

## Model artifacts and metric verification

| Feature | Artifact/data evidence | Result |
|---|---|---|
| Crop recommendation | `crop_recommendation_rf.joblib`, label encoder, metadata; `crop_recommendation.csv` (4,400 rows, 22 labels) | Reproduced on seed-42 stratified 20% holdout (n=880): accuracy 0.9965909, macro-F1 0.9966041, macro-precision 0.9967269, macro-recall 0.9965909. Matches metadata. NOT independent: champion selection uses the test metrics in `train_crop_recommendation_v3.py`; dataset provenance/licence unknown. |
| Yield prediction | `yield_prediction_gbr.joblib`, metadata; `historical_yield_data.csv` (3,960 rows, 22 crops) | Reproduced on seed-42 crop-stratified 20% holdout (n=792): R² 0.9809355, MAE 275.7333 kg/acre, RMSE 460.6897 kg/acre, WAPE 0.1056183, safe MAPE 0.2250714. Matches metadata. NOT independent: champion is selected using these same holdout metrics; dataset lacks date/geography to support chronological/regional validation. |
| Disease | `disease_efficientnet_b0.pt` (16.5 MB), 38-class metadata | **No valid accuracy score.** The checked-in v3 training script creates classifier weights using Xavier initialization and saves them without training. No verified training provenance or labeled evaluation dataset is supplied. Runtime now refuses to infer. |
| Pest | Metadata lists 12 classes; no pest checkpoint or training script that trains a detector | **No valid mAP/precision/recall.** Previous heuristic detections were removed. Runtime now reports unavailable. |
| Weed | Heuristic ExG/HSV implementation and metadata; no annotated mask dataset/checkpoint | **No valid mask mAP or coverage MAE.** It is a color-index estimate and should not be represented as a learned segmentation output. |
| Fertilizer/STCR | Rule file contains 30 crop entries; analytical unit cases pass | The stated 14-crop count is stale/inconsistent. Zero calculation error was not independently verified against authoritative reference cases; rule file has no source citations/licence. |
| Harvest | 18 crop targets in GDD JSON; calculation unit tests pass | ±2.1 day error is **not verified**: no paired observed sowing/harvest evaluation set was found. |
| Market | Forecasting service exists | No independent forecast benchmark or current market-source verification performed. |

### Dataset profile

| Dataset | Actual location | Rows/classes | Missing/exact duplicate rows | Provenance/licence/geography/date |
|---|---|---|---|---|
| Crop recommendation | `ml-service/app/data/crop_recommendation.csv` | 4,400 / 22 crop labels | 0 missing cells / 0 exact duplicates | Not established in repository data file; geography/date unavailable |
| Historical yield | `ml-service/app/data/historical_yield_data.csv` | 3,960 / 22 crops | 0 missing cells / 0 exact duplicates | Not established in repository data file; no date/geography fields |
| Fertilizer rules | `ml-service/app/data/fertilizer_stcr_rules.json` | 30 crop rules | Not applicable | Source/licence not documented within the file |
| Phenology targets | `ml-service/app/data/phenology_gdd_targets.json` | 18 crops | Not applicable | Source/licence and observed evaluation data not documented |
| Vision datasets | No local labeled dataset found | Disease metadata claims 38 classes; pest 12; weed 5 | Not measurable | Dataset source/licence/identity not verifiable from local files |

These profiles check missing values and exact duplicate rows only. They do not rule out near-duplicates, synthetic rows, leakage, incorrect labels, or biased sampling.

## Security and reliability notes

- Express image upload is memory-backed and capped at 10 MiB in `backend/src/routes/aiRoutes.js`; FastAPI direct upload endpoints read the complete file without an independent size cap. The ML service should enforce its own limit because its port is exposed by Compose.
- Image content is decoded downstream, but extension/MIME/decoded-format mismatch behavior, decompression bombs, and upload resource exhaustion were not comprehensively tested.
- Authentication middleware and farm ownership checks are applied on many farm routes. Admin role enforcement, JWT rotation/expiration behavior, and cross-user access were not exercised end-to-end.
- The database fallback is a mutable JSON file and is not equivalent to PostgreSQL transactionality/concurrency. Do not use it as production persistence.
- External API timeout/staleness and market data provenance were not verified.
- Compose and configuration contain deployment defaults for credentials. This report does not reproduce their values.

## Modified files and rollback

- `backend/src/app.js`: strict CORS handling and dependency-aware `/api/health` status.
- `backend/src/services/aiOrchestrator.js`: propagate model-unavailable states and remove invented universal-scan confidence.
- `ml-service/app/main.py`: accurate degraded/model readiness reporting and configurable CORS origins.
- `ml-service/app/services/disease_detector.py`: require explicit trained provenance; remove heuristic disease fallback.
- `ml-service/app/services/pest_detector.py`: fail closed without a pest checkpoint.
- `ml-service/tests/test_analytical_engines.py`: fail-closed and degraded-health regressions.
- `frontend/dist/`: regenerated by the successful production build.
- `docs/AGRIVISION_FULL_AUDIT.md`: this report.

The workspace has no `.git` repository metadata, so Git rollback is unavailable. To roll back source changes, restore the six source/test files above from a known-good copy; regenerate `frontend/dist/` with `npm.cmd run build` after deciding which frontend output to retain. The audit report can be removed independently.

## Prioritized next steps

1. Keep disease and pest inference unavailable until genuinely trained, provenance-documented, independently evaluated artifacts are supplied.
2. Remove deployment credential defaults and validate production secrets at startup; protect farm image retrieval.
3. Add an isolated integration-test environment with test-only database/storage and a backend lifecycle harness.
4. Rebuild model evaluation around independent temporal/group splits; obtain verifiable Maharashtra-relevant datasets and licences.
5. Gather observed harvest outcomes and authoritative fertilizer reference cases before publishing accuracy/error claims.
6. Add browser route tests and split the frontend bundle.
