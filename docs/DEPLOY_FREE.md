# Put AgriVision online for free (works with your PC off)

After these steps the website and the Android app run in the cloud, 24/7,
for $0. You need three free accounts. Sign in with your GitHub account where
offered; that makes the later steps one click.

| Part | Free host | What it runs |
|---|---|---|
| Database | Neon (neon.tech) | Users, farms, history |
| Backend + AI models | Render (render.com) | The API and the crop, yield, disease and pest models |
| Website | Vercel (vercel.com) | The pages you open on the phone |

Do the steps in this order: each one needs a link from the one before.

---

## Step 1: Database (Neon), about 3 minutes

1. Go to neon.tech and sign up.
2. Create a project. Name: `agrivision`. Region: Singapore (or Mumbai if listed).
3. On the project dashboard click **Connect** and copy the connection
   string. It starts with `postgresql://` and ends with `?sslmode=require`.
4. Keep it somewhere private (it contains a password). Never post it online.

## Step 2: Backend and AI models (Render), about 15 minutes (mostly waiting)

1. Go to render.com and sign up with GitHub.
2. Click **New**, then **Blueprint**, and pick the `agrivsion` repository.
   Render reads `render.yaml` and shows two services: `agrivision-ml` and
   `agrivision-backend`.
3. Fill in the three values it asks for:
   - `DATABASE_URL`: the Neon string from Step 1
   - `DATA_GOV_IN_API_KEY`: your data.gov.in key (in `backend/.env` on your PC)
   - `GEMINI_API_KEY`: your Gemini key (in `backend/.env` on your PC)
4. Click **Apply**. Wait until both services show **Live** (the AI service
   takes about 10 minutes the first time).
5. Check the two service links at the top of each service page. They should be
   `https://agrivision-ml.onrender.com` and `https://agrivision-backend.onrender.com`.
   If Render gave either a different name, tell Claude; the links must match.

The shared password between the two services (`ML_SERVICE_TOKEN`) is created
and filled in by Render automatically.

## Step 3: Website (Vercel), about 5 minutes

1. Go to vercel.com and sign up with GitHub (Hobby plan, free).
2. Click **Add New**, then **Project**, and import `agrivsion`.
3. Leave **Root Directory** as it is (the top folder) and click **Deploy**.
4. When it finishes you get a link like `https://agrivsion.vercel.app`.
   Open it, register an account, and try a feature.

## Step 4: Point the phone app at the new link

Send Claude the Vercel link. Claude updates the app's server link on GitHub;
the installed app picks it up the next time it opens. No reinstall needed.

## Optional: make yourself admin

After you have registered your own account on the new site, add
`ADMIN_EMAILS` = your email in Render (agrivision-backend, then **Environment**,
then **Save**). Register first, so nobody else can claim that email.

---

## What "free" means here

- **First open after a quiet spell is slow.** Each Render service sleeps after
  15 minutes without visitors and takes 30 to 60 seconds to wake. The backend
  wakes the AI service as soon as it starts. After that, it is fast.
- **750 free hours a month** are shared by both Render services. They only count
  while awake, so normal use stays well inside this.
- **Uploaded photos are not kept** after a restart. Results and history are kept
  in the database.
- **Updates are automatic.** Every push to GitHub redeploys the website (Vercel)
  and both Render services.
