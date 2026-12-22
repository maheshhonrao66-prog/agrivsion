# Put AgriVision online for free (works with your PC off)

After these steps the website and the Android app run in the cloud, 24/7,
for $0. You need four free accounts. Sign in to each with your GitHub
account where offered; that makes the later steps one click.

| Part | Free host | What it runs |
|---|---|---|
| Database | Neon (neon.tech) | Users, farms, history |
| AI models | Hugging Face Spaces (huggingface.co) | Crop, yield, disease, pest models |
| Backend | Render (render.com) | The API the app talks to |
| Website | Vercel (vercel.com) | The pages you open on the phone |

Do the steps in this order: each one needs a link from the one before.

---

## Step 1: Database (Neon), about 3 minutes

1. Go to neon.tech and sign up.
2. Create a project. Name: `agrivision`. Region: the one closest to Singapore or Mumbai.
3. On the project dashboard click **Connect** and copy the connection
   string. It starts with `postgresql://` and ends with `?sslmode=require`.
4. Keep it somewhere private (it contains a password). Never post it online.

## Step 2: AI models (Hugging Face Space), about 15 minutes (mostly waiting)

1. Go to huggingface.co and sign up.
2. Click your picture, then **New Space**.
   - Space name: `agrivision-ml`
   - SDK: **Docker**, then **Blank**
   - Hardware: **CPU basic (free)**
   - Visibility: **Public**
   - Click **Create Space**.
3. Open the **Files** tab, then **Add file**, then **Upload files**. Upload
   both files from this project's folder `deploy/huggingface-space/`:
   `Dockerfile` and `README.md`. Click **Commit**.
4. The Space starts building (about 10 minutes the first time). When the
   status says **Running**, your AI link is:

   `https://<your-hf-username>-agrivision-ml.hf.space`

   Open that link with `/health` on the end; you should see `"status"`.

## Step 3: Backend (Render), about 10 minutes

1. Go to render.com and sign up with GitHub.
2. Click **New**, then **Blueprint**, and pick the `agrivsion` repository.
   Render reads `render.yaml` and shows one service, `agrivision-backend`.
3. Fill in the values it asks for:
   - `DATABASE_URL`: the Neon string from Step 1
   - `ML_SERVICE_URL`: the Hugging Face link from Step 2 (without `/health`)
   - `DATA_GOV_IN_API_KEY`: your data.gov.in key (in `backend/.env` on your PC)
   - `GEMINI_API_KEY`: your Gemini key (in `backend/.env` on your PC)
4. Click **Apply**. Wait until the service shows **Live**.
5. Note the service link at the top, e.g. `https://agrivision-backend.onrender.com`.
   If Render gave a different name, tell Claude; the website must point to it.
6. Link the backend and the AI Space with their shared password:
   - In Render, open the service, then **Environment**, and copy the value of `ML_SERVICE_TOKEN`.
   - In the Hugging Face Space, open **Settings**, then **Variables and secrets**,
     then **New secret**. Name `ML_SERVICE_TOKEN`, value: what you copied.
   - The Space restarts by itself.

## Step 4: Website (Vercel), about 5 minutes

1. Go to vercel.com and sign up with GitHub.
2. Click **Add New**, then **Project**, and import `agrivsion`.
3. Leave **Root Directory** as it is (the top folder) and click **Deploy**.
4. When it finishes you get a link like `https://agrivsion.vercel.app`.
   Open it, register an account, and try a feature.

## Step 5: Point the phone app at the new link

Send Claude the Vercel link (and the Render link if it is not
`agrivision-backend.onrender.com`). Claude updates the app's server link on
GitHub; the installed app picks it up the next time it opens. No reinstall needed.

## Optional: make yourself admin

After you have registered your own account on the new site, add
`ADMIN_EMAILS` = your email in Render, then **Environment**, then **Save**. Register first, so
nobody else can claim that email.

---

## What "free" means here

- **First open after a quiet spell is slow.** The backend sleeps after 15 minutes
  without visitors and takes 30 to 60 seconds to wake. The AI Space sleeps after
  2 days without use and takes a few minutes to wake. After that, it is fast.
- **Uploaded photos are not kept** after the backend restarts. Results and history
  are kept in the database.
- **Updates are automatic.** Every push to GitHub redeploys the website (Vercel) and
  the backend (Render). For the AI Space, open it and click **Restart** (or
  **Settings**, then **Factory rebuild**) to pick up model changes.
