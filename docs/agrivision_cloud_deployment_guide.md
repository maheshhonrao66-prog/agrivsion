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
| **Build Command** | `npm install` |
| **Start Command** | `node src/server.js` |
| **Instance Type** | Free |

4. Under **Environment Variables**, add:

| Key | Value | Description |
|---|---|---|
| `NODE_ENV` | `production` | Enables production mode |
| `PORT` | `5000` | Port handled by server |
| `JWT_SECRET` | *(Click "Generate" on Render or paste 64 random characters)* | Token signing secret |
| `DATABASE_URL` | `postgresql://postgres...` *(from Step 2)* | Supabase connection string |
| `ML_SERVICE_URL` | `https://agrivision-ml.onrender.com` *(from Step 3)* | Link to deployed ML service |
| `CORS_ORIGIN` | `*` | Allows requests from Vercel |
| `WEATHER_API_BASE_URL` | `https://api.open-meteo.com/v1` | Live weather API |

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

## 8. Mobile & Field Verification Checklist

Once deployed, open `https://agrivision-ai.vercel.app` on any smartphone (Chrome / Safari / Firefox):

- [ ] **Account Creation**: Register a new farmer account (`/register`). Token is stored in `localStorage`.
- [ ] **Farm Setup**: Add your farm with geographical coordinates and soil data (`/my-farms`).
- [ ] **Live Agrometeorology**: Check `/weather` — real-time Open-Meteo temperature and rain forecast should load for your GPS location.
- [ ] **Camera Image Diagnostic**: Open `/universal-scan` or `/farmer-assistant`, take a photo with your mobile camera, and upload for leaf pathology diagnosis.
- [ ] **AI Farmer Chatbot**: Tap the microphone button in `/farmer-assistant` to speak in Marathi, Hindi, or English.
- [ ] **Crop & Yield Advisory**: Test `/crop-recommendation` and `/yield-prediction` to confirm communication between Vercel $\to$ Render Backend $\to$ Render ML Service.
