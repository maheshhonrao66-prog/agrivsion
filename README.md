# AgriVision AI

AgriVision is an agricultural decision-support MVP with a React frontend, an Express API, a FastAPI inference service, SQL migrations, and a local JSON persistence fallback. The repository is **not production-ready**; see [the production readiness report](docs/AGRIVISION_PRODUCTION_READINESS.md) and [the detailed audit](docs/AGRIVISION_FULL_AUDIT.md) for verified scope, test evidence, and open requirements.

## Architecture

| Component | Stack | Default port |
|---|---|---:|
| Frontend | React 18, Vite, Tailwind | 8080 |
| Backend | Node.js, Express, Zod, PostgreSQL client | 5000 |
| ML service | Python, FastAPI, scikit-learn, Pillow | 8000 |
| Database | PostgreSQL schema in `backend/src/db/migrations/001_initial_schema.sql`; local JSON fallback for development | 5432 |
| Optional services | Redis, MinIO | 6379, 9000 |

The UI calls the Express API; the API coordinates farm persistence and the ML service. See `frontend/src/App.jsx`, `backend/src/app.js`, `backend/src/routes`, and `ml-service/app/main.py` for the route definitions.

## Implemented modules and limits

- Crop recommendation uses the checked-in Random Forest artifact and soil/weather features. Its reproduced holdout score is not an independent estimate of farm performance; the same holdout influenced model selection, and dataset provenance is undocumented.
- Fertilizer advice uses a deterministic rule table. The rule source and independent agronomic reference cases are not documented, so treat outputs as estimates requiring agronomist review.
- Disease classification is unavailable. The checked-in checkpoint was initialized without supervised training; runtime deliberately refuses to serve a diagnosis.
- Pest detection is unavailable until a trained detector artifact and evaluation set are supplied.
- Weed output is a color-index heuristic, not trained segmentation or species identification.
- Yield prediction uses a checked-in regression artifact. Reproduced holdout metrics are not independent validation; the dataset has no documented temporal or geographic provenance.
- Harvest timing is a GDD rule estimate. No paired observed harvest evaluation set is present.
- Market observations and forecasting are unavailable unless source-linked observations are persisted. The former synthetic benchmark price fallback has been removed.
- Profit calculations, farm context, calendar, reports, assistant, and settings are implemented to varying degrees. Their full browser, persistence, ownership, and external-service behavior is not all verified.

Do not use predictions as confirmed diagnoses, guaranteed yields, live market quotes, or a substitute for local agronomic advice.

## Development setup

Prerequisites: Node.js, Python 3.11, and dependencies installed in `backend`, `frontend`, and `ml-service`.

Run each service in its own terminal:

```powershell
cd ml-service
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
cd backend
npm install
npm start
```

```powershell
cd frontend
npm install
npm run dev
```

The frontend runs at `http://localhost:8080`. Configure backend settings with a private environment file based on `backend/.env.example`; do not use the example development credentials in a deployed environment. Docker Compose is available for PostgreSQL, Redis, MinIO, and services, but deployment configuration and credential defaults still need review.

## Checks

```powershell
cd ml-service
python -m pytest -q
```

```powershell
cd backend
npm test
```

```powershell
cd frontend
npm run build
```

The backend integration suite expects live services at ports 5000 and 8000. It supports an isolated local-store path through `LOCAL_STORE_PATH`; the audit report lists the exact tested setup and known blockers. Passing these checks does not verify PostgreSQL, Redis, MinIO, browser behavior, external live data, model quality, or production security.
