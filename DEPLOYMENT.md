# AcuVision AI — Live Deployment Guide (Vercel Frontend + Docker Backend)

This project is configured for **Option B (Split Deployment)**:
- **Frontend (React + Vite)** → **Vercel** (`vercel.json`)
- **Backend (Express API + 24/7 Cloud Anomaly Engine + FFmpeg RTSP Streamer)** → **Docker** (`Dockerfile`)

Only three manual items are needed from you to go live:
1. A **Docker host/account** (Docker Hub + Railway, Render, Fly.io, Google Cloud Run, or a VPS)
2. A **Vercel account**
3. Your **`GEMINI_API_KEY`**

---

## Step 1: Deploy the Docker Backend (with FFmpeg)

### Build & Push to Docker Hub (or deploy directly from this repo's `Dockerfile`)
```bash
docker login
docker build -t YOUR_DOCKERHUB_USER/acuvision-backend:latest .
docker push YOUR_DOCKERHUB_USER/acuvision-backend:latest
```

Or run locally with Docker Compose:
```bash
GEMINI_API_KEY=your_key docker compose up --build -d
```

### Required Environment Variables on your Docker Host
Set these on Railway / Render / Fly.io / Cloud Run / VPS:
- `GEMINI_API_KEY` = your Google Gemini API key
- `AUTH_SECRET` = any random 32+ character string (keeps login sessions valid across restarts)
- `VAULT_SECRET_KEY` = any random 32+ character string (encrypts NVR credentials)
- `CORS_ORIGINS` = `https://your-vercel-app.vercel.app` (can be added right after Step 2; `*.vercel.app` origins are also allowed automatically)

> **Persistent Data:** Mount a persistent volume to `/app/data` so `acuvision-store.json`, `control-plane.json`, and `snapshots/` survive container restarts.

Verify the live backend after deploy by opening:
`https://YOUR_BACKEND_URL/api/health`
You should see `"status": "healthy"`, `"ffmpegAvailable": true`, and `"geminiConfigured": true`.

---

## Step 2: Deploy the Frontend on Vercel

1. Log in to Vercel CLI or connect this GitHub repo in the Vercel Dashboard:
   ```bash
   npx vercel login
   ```
2. Add the environment variable in Vercel (**Project Settings → Environment Variables**, or via CLI):
   - `VITE_API_BASE_URL` = `https://YOUR_BACKEND_URL` *(no trailing slash)*
3. Deploy to production:
   ```bash
   npx vercel --prod
   ```

---

## Step 3: Optional — On-Site Local Camera Bridge (`edge_agent.py`)
If your CCTV DVR/NVR is behind a shop Wi-Fi router without port forwarding (`192.168.x.x`), run `edge_agent.py` on an on-site Windows/Linux PC and point its server URL to `https://YOUR_BACKEND_URL`.
