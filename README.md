# NeuroGuard — Migraine Classification, ICHD-3 Safety & Forecasting Platform

Complete 5-step implementation:

1. **ML Classifier (`ml/`)**
   - Real 400-patient Migraine Symptom Dataset (`ml/data/migraine_symptom_classification.csv`, DOI: `10.12688/f1000research.23181.2`)
   - Drops constant column `Ataxia` (22 features used)
   - Stratified 80/20 split + SMOTE strictly inside training folds & 5-fold CV
   - Benchmarks Random Forest, XGBoost, SVM (RBF), and DNN (MLP)
   - Exports `ml/artifacts/best_model.pkl`, `benchmark_metrics.json`, plots, and `research_paper_summary.md`
   - FastAPI server (`ml/api.py`) ready for Render free tier (`ml/render.yaml`, `ml/Procfile`)

2. **ICHD-3 Hybrid Rule Engine (`ml/ichd3_engine.py` & `web/src/lib/ichd3Engine.ts`)**
   - Encodes core ICHD-3 boolean rules + Chronic Migraine (1.3) & Retinal Migraine (1.2.4)
   - Urgent red-flag screen (thunderclap onset, motor weakness, diplopia, reduced consciousness, fever/stiff neck)
   - Reconciles ML + rules transparently

3. **Supabase Backend (`supabase/`)**
   - `schema.sql`: `profiles`, `daily_logs`, `migraine_attacks`, `medication_logs`, `forecasts`, `app_events`, RLS policies, and `get_admin_dashboard_stats()` RPC
   - `seed_demo_data.sql`: 25 demo users across `en`, `ta`, `te`, `hi`, `es` + 30 days of logs
   - `set_admin.sql` & `SUPABASE_SETUP.md`

4. **Web App (`web/`)**
   - React + TypeScript + Tailwind + Recharts + i18next + jsPDF
   - Full 5-language locales (`en.json`, `ta.json`, `te.json`, `hi.json`, `es.json`) with language switcher on Login screen & navbar
   - Live Open-Meteo barometric pressure (`pressure_msl`, `Δ6h`, `Δ24h`), temp, humidity, and `pm2_5`
   - Adaptive 24–48h Forecaster (Days 1–13 Cold Start → Days 14+ Personalized)
   - Medication Safety Center: rolling 30-day MOH alerts (`≥10d` / `≥15d`) + live openFDA Drug Label API with local JSON fallback
   - Translated PDF Doctor Report export

5. **Admin Dashboard (`/admin`)**
   - Guarded by `role === 'admin'`
   - KPIs (Total Users, DAU, MAU, Attacks Logged, Drug Checks, PDF Exports), 30-day activity line chart, Preferred Language breakdown, and live API health pings.

## Quick Start

### 1. Run the FastAPI ML Server
```powershell
cd ml
python -m uvicorn api:app --reload --port 8000
```

### 2. Run the Web App
```powershell
cd web
npm run dev
```
Open `http://localhost:5173`. Demo Mode works immediately without `.env`; add `web/.env` with Supabase keys to enable live Google OAuth and persistent DB sync.
