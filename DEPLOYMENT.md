# AcuVision AI — Free-Tier Production Deployment Guide

This project runs on a **₹0 Free Tier** stack:
- **Frontend (React + Vite)** → **Vercel** (`https://acu-vision-ai.vercel.app`)
- **Backend (Express + FFmpeg + Gemini + Web Push + Telegram)** → **Render Docker** (`https://acuvision-ai-dn2m.onrender.com`)
- **Database & Snapshot Storage** → **Supabase Postgres + Storage**

---

## Step 1: Initialize Supabase (`AcuVision-AI` project)
1. Open your **AcuVision-AI** project in Supabase → **SQL Editor → New Query**.
2. Paste the full contents of [`supabase/migrations/001_production_schema.sql`](supabase/migrations/001_production_schema.sql) and click **Run**.
   - This creates all 15 tables with strict Row-Level Security (RLS), indexes, the private `snapshots` Storage bucket, and the 7-day cleanup function.
3. Go to **Project Settings → API** and copy:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public** key
   - **service_role** key *(keep secret — Render backend only!)*

---

## Step 2: Configure Render Backend Environment Variables
In Render → your `acuvision-ai-dn2m` service → **Environment**:
- `GEMINI_API_KEY` = your Google Gemini API key
- `GEMINI_MODEL` = `gemini-3.5-flash-lite`
- `SUPABASE_URL` = your Supabase Project URL
- `SUPABASE_SERVICE_ROLE_KEY` = your Supabase `service_role` key
- `AUTH_SECRET` = 64-char random hex secret
- `VAULT_SECRET_KEY` = 64-char random hex secret
- `CORS_ORIGINS` = `https://acu-vision-ai.vercel.app`
- `APP_URL` = `https://acu-vision-ai.vercel.app`

Verify `/api/health` shows `"status": "healthy"`, `"storageMode": "supabase"`, `"ffmpegAvailable": true`, and `"geminiConfigured": true`.

---

## Step 3: Configure Vercel Frontend Environment Variables
In Vercel → **Settings → Environment Variables**:
- `VITE_API_BASE_URL` = `https://acuvision-ai-dn2m.onrender.com`
- `VITE_SUPABASE_URL` = your Supabase Project URL
- `VITE_SUPABASE_ANON_KEY` = your Supabase `anon` key

Redeploy Vercel so Vite embeds the variables into the bundle.

---

## Step 4: Optional — On-Site Edge Agent (`edge_agent.py`)
Download the Edge Agent ZIP directly from **Cameras & Alerts** in the app (or run `edge_agent.py` from the repo):
```bash
pip install -r requirements.txt
cp agent_config.example.json agent_config.json
python edge_agent.py --server https://acuvision-ai-dn2m.onrender.com
```
