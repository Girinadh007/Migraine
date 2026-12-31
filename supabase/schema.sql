-- =====================================================================
-- NeuroGuard Migraine Platform — Supabase Schema + RLS Policies (Step 3)
-- Run this entire file in Supabase Dashboard → SQL Editor → New query.
-- =====================================================================

create extension if not exists pgcrypto;

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text unique not null,
  full_name text,
  avatar_url text,
  role text not null default 'user' check (role in ('user', 'admin')),
  preferred_language text not null default 'en' check (preferred_language in ('en', 'ta', 'te', 'hi', 'es')),
  city_name text default 'Chennai',
  city_lat double precision default 13.0827,
  city_lon double precision default 80.2707,
  classified_subtype text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. DAILY LOGS (sleep, stress, hydration, weather context)
create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  log_date date not null default current_date,
  sleep_hours numeric(4,2) not null check (sleep_hours between 0 and 24),
  stress_level int not null check (stress_level between 1 and 10),
  hydration_liters numeric(4,2) not null check (hydration_liters between 0 and 15),
  caffeine_cups int not null default 0 check (caffeine_cups between 0 and 20),
  pressure_msl numeric(6,2),
  pressure_delta_6h numeric(6,2),
  pressure_delta_24h numeric(6,2),
  temperature_c numeric(5,2),
  humidity_pct numeric(5,2),
  pm2_5 numeric(6,2),
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, log_date)
);

-- 3. MIGRAINE ATTACKS (ML + ICHD-3 hybrid classifications)
create table if not exists public.migraine_attacks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now(),
  duration_hours numeric(5,2) not null check (duration_hours >= 0),
  intensity int not null check (intensity between 0 and 3),
  ml_subtype text,
  ml_confidence numeric(5,4),
  ichd3_subtype text,
  ichd3_code text,
  hybrid_status text check (hybrid_status in ('agreed', 'rule_override', 'review_mismatch', 'urgent_referral')),
  red_flags jsonb not null default '[]'::jsonb,
  symptoms_json jsonb not null default '{}'::jsonb,
  triggers jsonb not null default '[]'::jsonb,
  notes text,
  created_at timestamptz not null default now()
);

-- 4. MEDICATION LOGS (rolling 30-day MOH tracking)
create table if not exists public.medication_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  taken_date date not null default current_date,
  drug_name text not null,
  drug_class text not null check (drug_class in (
    'triptan',
    'ergot',
    'opioid',
    'combination',
    'nsaid',
    'simple_analgesic',
    'preventive'
  )),
  dose_mg numeric(7,2),
  notes text,
  created_at timestamptz not null default now()
);

-- 5. FORECASTS (24-48h adaptive risk scores)
create table if not exists public.forecasts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  forecast_date date not null default current_date,
  mode text not null check (mode in ('cold_start', 'personalized')),
  risk_score int not null check (risk_score between 0 and 100),
  top_triggers jsonb not null default '[]'::jsonb,
  pressure_delta_6h numeric(6,2),
  pressure_delta_24h numeric(6,2),
  pm2_5 numeric(6,2),
  created_at timestamptz not null default now(),
  unique (user_id, forecast_date)
);

-- 6. APP EVENTS (analytics for Admin Dashboard)
create table if not exists public.app_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  event_type text not null check (event_type in (
    'login',
    'language_switch',
    'attack_logged',
    'daily_log',
    'drug_check',
    'pdf_export',
    'classification_run'
  )),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Indexes for snappy dashboard queries
create index if not exists idx_daily_logs_user_date on public.daily_logs (user_id, log_date desc);
create index if not exists idx_attacks_user_started on public.migraine_attacks (user_id, started_at desc);
create index if not exists idx_meds_user_date on public.medication_logs (user_id, taken_date desc);
create index if not exists idx_forecasts_user_date on public.forecasts (user_id, forecast_date desc);
create index if not exists idx_events_type_created on public.app_events (event_type, created_at desc);
create index if not exists idx_events_created on public.app_events (created_at desc);

-- =====================================================================
-- HELPER FUNCTION: Check if current authenticated user is admin
-- (SECURITY DEFINER prevents infinite recursion inside RLS policies)
-- =====================================================================
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- =====================================================================
-- AUTO-CREATE PROFILE ON GOOGLE / AUTH SIGNUP
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, preferred_language)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, 'User'), '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url',
    coalesce(new.raw_user_meta_data ->> 'preferred_language', 'en')
  )
  on conflict (id) do update
  set
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- =====================================================================
-- ENABLE ROW-LEVEL SECURITY (RLS) ON ALL TABLES
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.daily_logs enable row level security;
alter table public.migraine_attacks enable row level security;
alter table public.medication_logs enable row level security;
alter table public.forecasts enable row level security;
alter table public.app_events enable row level security;

-- PROFILES policies
drop policy if exists "Users read own profile or admin reads all" on public.profiles;
create policy "Users read own profile or admin reads all"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id and role = 'user');

drop policy if exists "Users update own profile without escalating role" on public.profiles;
create policy "Users update own profile without escalating role"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

-- DAILY LOGS policies
drop policy if exists "Users manage own daily_logs" on public.daily_logs;
create policy "Users manage own daily_logs"
  on public.daily_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Admins read daily_logs" on public.daily_logs;
create policy "Admins read daily_logs"
  on public.daily_logs for select
  using (public.is_admin());

-- MIGRAINE ATTACKS policies
drop policy if exists "Users manage own migraine_attacks" on public.migraine_attacks;
create policy "Users manage own migraine_attacks"
  on public.migraine_attacks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Admins read migraine_attacks" on public.migraine_attacks;
create policy "Admins read migraine_attacks"
  on public.migraine_attacks for select
  using (public.is_admin());

-- MEDICATION LOGS policies
drop policy if exists "Users manage own medication_logs" on public.medication_logs;
create policy "Users manage own medication_logs"
  on public.medication_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Admins read medication_logs" on public.medication_logs;
create policy "Admins read medication_logs"
  on public.medication_logs for select
  using (public.is_admin());

-- FORECASTS policies
drop policy if exists "Users manage own forecasts" on public.forecasts;
create policy "Users manage own forecasts"
  on public.forecasts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Admins read forecasts" on public.forecasts;
create policy "Admins read forecasts"
  on public.forecasts for select
  using (public.is_admin());

-- APP EVENTS policies
drop policy if exists "Users insert own app_events" on public.app_events;
create policy "Users insert own app_events"
  on public.app_events for insert
  with check (auth.uid() = user_id or user_id is null);

drop policy if exists "Users read own app_events or admin reads all" on public.app_events;
create policy "Users read own app_events or admin reads all"
  on public.app_events for select
  using (auth.uid() = user_id or public.is_admin());

-- =====================================================================
-- ADMIN AGGREGATED METRICS RPC (strictly guarded by is_admin())
-- =====================================================================
create or replace function public.get_admin_dashboard_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required';
  end if;

  select jsonb_build_object(
    'total_users', (select count(*) from public.profiles),
    'dau', (
      select count(distinct user_id)
      from public.app_events
      where created_at >= now() - interval '24 hours'
        and user_id is not null
    ),
    'mau', (
      select count(distinct user_id)
      from public.app_events
      where created_at >= now() - interval '30 days'
        and user_id is not null
    ),
    'attacks_logged', (select count(*) from public.migraine_attacks),
    'drug_checks', (select count(*) from public.app_events where event_type = 'drug_check'),
    'pdf_exports', (select count(*) from public.app_events where event_type = 'pdf_export'),
    'languages', (
      select coalesce(jsonb_agg(jsonb_build_object('language', preferred_language, 'count', cnt)), '[]'::jsonb)
      from (
        select preferred_language, count(*) as cnt
        from public.profiles
        group by preferred_language
        order by cnt desc
      ) l
    ),
    'daily_activity', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'date', to_char(d.day, 'YYYY-MM-DD'),
        'active_users', coalesce(ev.active_users, 0),
        'attacks', coalesce(atk.attacks, 0),
        'events', coalesce(ev.total_events, 0)
      ) order by d.day), '[]'::jsonb)
      from generate_series(current_date - interval '29 days', current_date, interval '1 day') as d(day)
      left join (
        select date_trunc('day', created_at)::date as day,
               count(distinct user_id) as active_users,
               count(*) as total_events
        from public.app_events
        where created_at >= current_date - interval '29 days'
        group by 1
      ) ev on ev.day = d.day::date
      left join (
        select date_trunc('day', started_at)::date as day,
               count(*) as attacks
        from public.migraine_attacks
        where started_at >= current_date - interval '29 days'
        group by 1
      ) atk on atk.day = d.day::date
    )
  ) into result;

  return result;
end;
$$;

-- =====================================================================
-- ENABLE SUPABASE REALTIME FOR LIVE ADMIN DASHBOARD UPDATES
-- =====================================================================
do $$
declare
  tbl text;
  tables text[] := array['profiles', 'app_events', 'migraine_attacks', 'daily_logs', 'medication_logs'];
begin
  foreach tbl in array tables loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
