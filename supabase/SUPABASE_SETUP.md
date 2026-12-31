# Supabase Setup Guide (Step 3 & Step 5)

## 1. Create a Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a free project.
2. Under **Project Settings → API**, copy:
   - `Project URL` → `VITE_SUPABASE_URL`
   - `anon public key` → `VITE_SUPABASE_ANON_KEY`

## 2. Run the Schema & RLS Policies
1. Open **SQL Editor → New query**.
2. Paste the entire contents of [`schema.sql`](./schema.sql) and click **Run**.
3. This creates:
   - Tables: `profiles`, `daily_logs`, `migraine_attacks`, `medication_logs`, `forecasts`, `app_events`
   - Auto-profile trigger `on_auth_user_created`
   - Strict Row-Level Security (RLS) so normal users only access their own rows while `role = 'admin'` reads aggregates via `get_admin_dashboard_stats()` and read-only policies.

## 3. Enable Google OAuth
1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
2. Choose **Web application**.
3. Add **Authorized redirect URI** from Supabase:
   `https://<YOUR_PROJECT_REF>.supabase.co/auth/v1/callback`
4. Copy the generated **Client ID** and **Client Secret**.
5. In Supabase → **Authentication → Providers → Google**:
   - Enable Google
   - Paste Client ID and Client Secret
   - Click **Save**
6. In Supabase → **Authentication → URL Configuration**:
   - Set **Site URL** to `http://localhost:5173` (or your production URL)
   - Add `http://localhost:5173/**` to **Redirect URLs**

## 4. Seed Demo Data (25 Users + 30 Days of Logs)
1. In **SQL Editor → New query**, paste [`seed_demo_data.sql`](./seed_demo_data.sql) and click **Run**.
2. Confirm ~25 users across `en`, `ta`, `te`, `hi`, and `es` plus 30 days of activity appear.

## 5. Promote Your Account to Admin
1. Run the web app and sign in once with your Google account.
2. Open [`set_admin.sql`](./set_admin.sql), replace `'your-email@gmail.com'` with your Google email, and run it in the Supabase SQL Editor.
3. Refresh the web app — the `/admin` route will unlock automatically.

## 6. Configure Frontend `.env`
Create `web/.env` (see `web/.env.example`):
```env
VITE_SUPABASE_URL=https://<YOUR_PROJECT_REF>.supabase.co
VITE_SUPABASE_ANON_KEY=<YOUR_ANON_KEY>
VITE_ML_API_URL=http://localhost:8000
```
> **Note:** Even before configuring `.env`, the web app runs cleanly in **Demo Mode** with realistic 25-user seeded analytics, live Open-Meteo weather/air quality, live openFDA drug lookup, and the ICHD-3 Hybrid Rule Engine!
