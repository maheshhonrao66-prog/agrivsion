# AgriVision AI — Production Cloud Deployment Guide

This guide details how to transition AgriVision AI from local development (`http://localhost:5173`) to a production cloud deployment accessible on any mobile device or desktop browser via a public URL (e.g. `https://agrivision-ai.vercel.app`).

---

## 1. Cloud Architecture Overview

```
 [ Mobile & Desktop Devices ]
              │
              ▼ HTTPS (Public URL)
   ┌───────────────────────┐
   │    Vercel (CDN)       │ ──> https://agrivision-ai.vercel.app
   │ React 18 + Tailwind   │     (Client-Side SPA with Dynamic API Routing)
   └───────────────────────┘
              │
              ▼ REST APIs & Auth (/api)
   ┌───────────────────────┐
   │    Render / Railway   │ ──> https://agrivision-backend.onrender.com
   │ Node.js 20 + Express  │     (AI Orchestration, Farm Context, Auth)
   └───────────────────────┘
         │           │
         │           ▼ HTTP Internal (/api/v1)
         │    ┌───────────────────────────┐
         │    │      Render / Railway     │ ──> https://agrivision-ml.onrender.com
         │    │  Python 3.11 + FastAPI    │     (RandomForest, EfficientNet, GBR, GDD)
         │    └───────────────────────────┘
         │
         ▼ SSL Connection Pooling (Port 5432 / 6543)
   ┌──────────────────────────────────────────┐
   │           Supabase / Neon                │ ──> Managed Cloud PostgreSQL
   │ (users, farms, soil, cycles, tasks, RAG) │     (Auto-runs 001_initial_schema.sql)
   └──────────────────────────────────────────┘
```

---

## 2. Platform Summary & Costs

| Component | Platform | Free Tier Specifications | Role |
|---|---|---|---|
| **Frontend** | [Vercel](https://vercel.com) | Free forever (Unlimited bandwidth, automated SSL, Global Edge Network) | Hosts the React SPA, fast mobile loading, auto-deploy from GitHub. |
| **Backend API** | [Render](https://render.com) | Free web service (512MB RAM, automated TLS, zero config) | Node.js Express server handling auth, farm context, reports, and weather. |
| **ML Microservice** | [Render](https://render.com) | Free web service (512MB RAM, Python 3.11 runtime) | FastAPI hosting pretrained Scikit-learn, PyTorch, and ONNX models. |
| **Database** | [Supabase](https://supabase.com) | Free tier (500MB PostgreSQL, connection pooling, automated backups) | Persistent transactional store for farmer profiles and AI audits. |

---

## 3. Step 1: Push Code to GitHub

The local Git repository has already been initialized and committed with all models, configurations, and `.gitignore` rules.

1. Open [GitHub](https://github.com) and click **"New repository"**.
2. Name it `agrivision-ai`.
3. Choose **Public** or **Private** (do not add a README, license, or `.gitignore` since they are already in the project).
4. Click **"Create repository"**.
5. In your local terminal, run the following commands:

```bash
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/agrivision-ai.git
git push -u origin main
```

> [!NOTE]
> All pretrained models (`crop_recommendation_rf.joblib`, `disease_efficientnet_b0.pt`, `yield_prediction_gbr.joblib`) are well under GitHub's 100MB file limit, so no Git LFS configuration is required.

---

## 4. Step 2: Create Cloud PostgreSQL Database (Supabase)

1. Go to [supabase.com](https://supabase.com) and sign in.
2. Click **"New Project"**.
3. Choose a project name (e.g. `agrivision-db`) and set a strong database password.
4. Select the region closest to your users (e.g., `South Asia (Mumbai)`).
5. Once created, go to **Project Settings** $\to$ **Database**.
6. Under **Connection parameters**, select the **URI** tab (or **Transaction Pooler** / **Session Pooler**).
7. Copy the connection string. It will look like:
   ```text
   postgresql://postgres.[project-ref]:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require
   ```

> [!TIP]
> **Zero-migration setup:** You do not need to manually run SQL scripts in Supabase! The AgriVision backend automatically runs `backend/src/db/migrations/001_initial_schema.sql` on first startup when it detects an empty database.

---

## 5. Step 3: Deploy Python ML Service on Render

1. Sign in to [dashboard.render.com](https://dashboard.render.com).
2. Click **"New +"** $\to$ **"Web Service"**.
3. Connect your `agrivision-ai` GitHub repository.
4. Configure the service settings:

| Setting | Value |
|---|---|
| **Name** | `agrivision-ml` |
| **Region** | Singapore / Frankfurt / Oregon |
| **Root Directory** | `ml-service` |
| **Runtime** | `Python 3` |
| **Build Command** | `pip install -r requirements.txt` |
| **Start Command** | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **Instance Type** | Free |

5. Under **Environment Variables**, add:
   - `PYTHON_VERSION`: `3.11.9`
   - `PYTHONUNBUFFERED`: `1`
   - `ML_SERVICE_TOKEN`: a long random string. Set the **same value** on the backend in Step 4. The ML service then rejects any `/api/*` call without the `X-Service-Token` header, so the public ML URL can't be used directly by other people.

   > **Memory:** the disease model uses PyTorch. The free instance has 512 MB RAM and may run out of memory when the model loads. If `/health` reports `degraded` or the service restarts, switch to the Starter instance.

   > **Shortcut:** `render.yaml` in the repo root is a Render Blueprint that creates both services and a shared, generated `ML_SERVICE_TOKEN`. Use **New + > Blueprint**, then fill in the variables marked `sync: false`.
6. Click **"Create Web Service"**.
7. Once deployment finishes, copy your public service URL (e.g., `https://agrivision-ml.onrender.com`). Verify by visiting `https://agrivision-ml.onrender.com/health`.

---

## 6. Step 4: Deploy Node.js Express Backend on Render

1. On the Render Dashboard, click **"New +"** $\to$ **"Web Service"**.
2. Select the same `agrivision-ai` repository.
3. Configure the backend settings:

| Setting | Value |
|---|---|
| **Name** | `agrivision-backend` |
| **Region** | Same region as ML service |
| **Root Directory** | `backend` |
| **Runtime** | `Node` |
| **Build Command** | `npm ci --omit=dev` |
| **Start Command** | `node src/server.js` |
| **Instance Type** | Free |

4. Under **Environment Variables**, add:

| Key | Value | Description |
|---|---|---|
| `NODE_ENV` | `production` | Enables production mode (strict secret, DB and CORS checks) |
| `JWT_SECRET` | *(Generate on Render, at least 32 characters)* | Token signing secret; startup fails if it's missing or short |
| `DATABASE_URL` | `postgresql://postgres...` *(from Step 2)* | Required in production; the embedded dev database is not used |
| `DB_SSL` | `true` | Required for Supabase / Neon |
| `ML_SERVICE_URL` | `https://agrivision-ml.onrender.com` *(from Step 3)* | Public ML URL (free Render services can't receive private-network traffic) |
| `ML_SERVICE_TOKEN` | *(same value as Step 3)* | Shared service secret |
| `CORS_ORIGIN` | `https://<your-app>.vercel.app` | Your frontend URL(s), comma separated. Don't use `*`. |
| `CORS_ORIGIN_REGEX` | *(optional)* `^https://agrivision-[a-z0-9-]+\.vercel\.app$` | Allows Vercel preview URLs |
| `ADMIN_EMAILS` | `you@example.com` | Accounts with these emails get the admin role. Users cannot choose a role at sign-up. |
| `DATA_GOV_IN_API_KEY` | *(optional, from data.gov.in)* | Live Agmarknet mandi prices. Without it, market pages say prices aren't configured. |
| `GEMINI_API_KEY` | *(optional)* | LLM for free-form chat answers; structured answers work without it |

   You don't need to set `PORT`: Render provides it.

5. Click **"Create Web Service"**.
6. When deployment finishes, copy the backend URL (e.g., `https://agrivision-backend.onrender.com`). Verify at `https://agrivision-backend.onrender.com/health`.

---

## 7. Step 5: Deploy React Frontend on Vercel

1. Go to [vercel.com](https://vercel.com) and sign in with GitHub.
2. Click **"Add New..."** $\to$ **"Project"**.
3. Import your `agrivision-ai` repository.
4. In the configuration screen:
   - **Framework Preset**: `Vite`
   - **Root Directory**: Click "Edit" and choose `frontend`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
5. Expand **Environment Variables** and add:

| Key | Value |
|---|---|
| `VITE_API_URL` | `https://agrivision-backend.onrender.com` *(from Step 4, no trailing slash)* |

6. Click **"Deploy"**.
7. In ~30 seconds, your site will be live at a public URL like:
   `https://agrivision-ai.vercel.app`

---

## 8. What works, and its limits

Know what the deployed system can and cannot do before showing it to farmers:

| Feature | Status |
|---|---|
| Weather, irrigation and spray advice | Live Open-Meteo data for the farm's saved coordinates. A farm without coordinates gets no weather. |
| Crop recommendation | Random-forest model. Inputs outside the training ranges are rejected, not guessed. Rainfall is growing-period rainfall, not annual. |
| Yield prediction | CatBoost model trained on the repository dataset. Only the listed crops, soils and irrigation types are supported. |
| Harvest window | Growing-degree-day phenology using real temperatures since sowing. |
| Fertilizer advice | STCR targeted-yield equations with generic constants for many crops. Doses are capped at agronomic ceilings, and a warning appears when a cap applies. Needs a soil test. |
| Disease detection | EfficientNet trained on PlantVillage, which is lab photos of single leaves. Field photos often return `LOW_CONFIDENCE`, and then no treatment is prescribed. |
| Pest identification | Classifier trained on IP102 (102 crop-pest species) using the disease model's EfficientNet-B0 features. On 22,619 held-out test photos it answers for 86% and gets the pest group right 90% of the time when it answers. Species exact: 70% (top 3: 85%). Uncertain photos get candidates only, with no spray advice. Unfamiliar photos (not a crop insect or plant) are declined. It cannot count insects, so ETL decisions need field scouting. Weakest groups: bollworm (37%) and mealybug (67%). IP102 is licensed for research use: retrain on a commercially licensed dataset before commercial use. Retrain with `python -m app.train.train_pest_classifier` (dataset in `data/raw/ip102`). |
| Weed detection | **Heuristic only**: an Excess-Green estimate of vegetation cover. It cannot tell weeds from crop. |
| Market prices | Need `DATA_GOV_IN_API_KEY`. The server checks Agmarknet every `MARKET_CHECK_MINUTES` (default 15) and downloads new prices when they are published. The 14-day outlook fills the last 30 days from Agmarknet's historical dataset on first use; it needs at least 8 days of records for that commodity. |
| Uploaded images | Stored on the backend's disk. On the free plan they are lost on every redeploy or restart. |
| Notifications | The bell shows urgent items from the farm copilot. The `notifications` table is not used yet. |

## 9. Verification checklist

Once deployed, open `https://agrivision-ai.vercel.app` on any smartphone (Chrome / Safari / Firefox):

- [ ] **Account Creation**: Register a new farmer account (`/register`). Token is stored in `localStorage`.
- [ ] **Farm Setup**: Add your farm with state, district and coordinates (use the GPS button), then add a soil test and an active crop (`/my-farms`).
- [ ] **Live Agrometeorology**: Check `/weather` — real-time Open-Meteo temperature and rain forecast should load for your GPS location.
- [ ] **Camera Image Diagnostic**: Open `/universal-scan` or `/farmer-assistant`, take a photo with your mobile camera, and upload for leaf pathology diagnosis.
- [ ] **AI Farmer Chatbot**: Tap the microphone button in `/farmer-assistant` to speak in Marathi, Hindi, or English.
- [ ] **Crop & Yield Advisory**: Test `/crop-recommendation` and `/yield-prediction` to confirm communication between Vercel $\to$ Render Backend $\to$ Render ML Service.

