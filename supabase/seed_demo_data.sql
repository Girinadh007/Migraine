-- =====================================================================
-- Seed Demo Data for Admin Dashboard (Step 5)
-- Populates 25 synthetic users across en, ta, te, hi, es + 30 days of
-- daily_logs, migraine_attacks, medication_logs, forecasts, app_events.
-- Safe to run multiple times (uses deterministic UUIDs + ON CONFLICT).
-- Run in Supabase Dashboard → SQL Editor (runs as postgres / service role).
-- =====================================================================

do $$
declare
  i int;
  d int;
  uid uuid;
  langs text[] := array['en','en','en','en','en','en','en','en','en','ta','ta','ta','ta','ta','te','te','te','te','hi','hi','hi','hi','es','es','es'];
  cities text[] := array['Chennai','Bengaluru','Hyderabad','Mumbai','Delhi','Coimbatore','Madurai','Visakhapatnam','Pune','Madrid'];
  lats double precision[] := array[13.0827,12.9716,17.3850,19.0760,28.6139,11.0168,9.9252,17.6868,18.5204,40.4168];
  lons double precision[] := array[80.2707,77.5946,78.4867,72.8777,77.2090,76.9558,78.1198,83.2185,73.8567,-3.7038];
  subtypes text[] := array[
    'Typical aura with migraine',
    'Typical aura with migraine',
    'Migraine without aura',
    'Migraine without aura',
    'Familial hemiplegic migraine',
    'Typical aura without migraine',
    'Basilar-type aura',
    'Chronic migraine',
    'Sporadic hemiplegic migraine'
  ];
  drug_names text[] := array['Sumatriptan','Rizatriptan','Ibuprofen','Naproxen','Paracetamol','Excedrin Migraine','Topiramate'];
  drug_classes text[] := array['triptan','triptan','nsaid','nsaid','simple_analgesic','combination','preventive'];
  ev_types text[] := array['login','daily_log','attack_logged','drug_check','pdf_export','classification_run','language_switch'];
  chosen_lang text;
  city_idx int;
  sub_idx int;
  drug_idx int;
  ev_idx int;
  log_dt date;
  ts timestamptz;
  risk int;
  p6 numeric(6,2);
  p24 numeric(6,2);
begin
  for i in 1..25 loop
    uid := ('00000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid;
    chosen_lang := langs[i];
    city_idx := ((i - 1) % array_length(cities, 1)) + 1;
    sub_idx := ((i - 1) % array_length(subtypes, 1)) + 1;

    -- Insert synthetic auth user so FK profiles.id → auth.users(id) succeeds
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at
    )
    values (
      uid,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'demo.user' || i || '@neuroguard.local',
      crypt('DemoOnly!NotForLogin', gen_salt('bf')),
      now() - ((35 - i) || ' days')::interval,
      '{"provider":"google","providers":["google"]}'::jsonb,
      jsonb_build_object(
        'full_name', 'Demo Patient ' || lpad(i::text, 2, '0'),
        'preferred_language', chosen_lang
      ),
      now() - ((35 - i) || ' days')::interval,
      now()
    )
    on conflict (id) do nothing;

    -- Upsert profile
    insert into public.profiles (
      id, email, full_name, role, preferred_language,
      city_name, city_lat, city_lon, classified_subtype, created_at
    )
    values (
      uid,
      'demo.user' || i || '@neuroguard.local',
      'Demo Patient ' || lpad(i::text, 2, '0'),
      'user',
      chosen_lang,
      cities[city_idx],
      lats[city_idx],
      lons[city_idx],
      subtypes[sub_idx],
      now() - ((35 - i) || ' days')::interval
    )
    on conflict (id) do update
    set
      preferred_language = excluded.preferred_language,
      classified_subtype = excluded.classified_subtype;

    -- 30 days of logs, forecasts, attacks, meds & events
    for d in 0..29 loop
      log_dt := current_date - d;
      ts := log_dt::timestamptz + ((7 + ((i + d) % 14)) || ' hours')::interval;
      p6 := round(((random() * 10) - 5.5)::numeric, 2);
      p24 := round(((random() * 16) - 9.0)::numeric, 2);
      risk := least(96, greatest(12, round((42 + abs(least(p24, 0)) * 4 + (random() * 24 - 10)))::int));

      -- Daily log (~78% adherence)
      if random() < 0.78 then
        insert into public.daily_logs (
          user_id, log_date, sleep_hours, stress_level, hydration_liters,
          caffeine_cups, pressure_msl, pressure_delta_6h, pressure_delta_24h,
          temperature_c, humidity_pct, pm2_5
        )
        values (
          uid,
          log_dt,
          round((5.0 + random() * 3.8)::numeric, 1),
          1 + floor(random() * 9)::int,
          round((1.0 + random() * 2.5)::numeric, 1),
          floor(random() * 5)::int,
          round((1006 + random() * 14)::numeric, 1),
          p6,
          p24,
          round((22 + random() * 13)::numeric, 1),
          round((42 + random() * 44)::numeric, 0),
          round((14 + random() * 68)::numeric, 1)
        )
        on conflict (user_id, log_date) do nothing;

        insert into public.forecasts (
          user_id, forecast_date, mode, risk_score, top_triggers,
          pressure_delta_6h, pressure_delta_24h, pm2_5
        )
        values (
          uid,
          log_dt,
          case when d < 16 and i <= 18 then 'personalized' else 'cold_start' end,
          risk,
          jsonb_build_array('Barometric pressure drop', 'Sleep deficit', 'Elevated stress'),
          p6,
          p24,
          round((14 + random() * 68)::numeric, 1)
        )
        on conflict (user_id, forecast_date) do nothing;

        -- Daily login + daily_log event
        insert into public.app_events (user_id, event_type, metadata, created_at)
        values (uid, 'login', jsonb_build_object('lang', chosen_lang), ts);

        insert into public.app_events (user_id, event_type, metadata, created_at)
        values (uid, 'daily_log', jsonb_build_object('risk', risk), ts + interval '5 minutes');
      end if;

      -- Migraine attack (~14% chance per day)
      if random() < 0.14 then
        insert into public.migraine_attacks (
          user_id, started_at, duration_hours, intensity,
          ml_subtype, ml_confidence, ichd3_subtype, ichd3_code,
          hybrid_status, triggers, notes
        )
        values (
          uid,
          ts + interval '2 hours',
          round((4 + random() * 26)::numeric, 1),
          1 + floor(random() * 3)::int,
          subtypes[sub_idx],
          round((0.72 + random() * 0.25)::numeric, 4),
          subtypes[sub_idx],
          case
            when subtypes[sub_idx] = 'Migraine without aura' then 'ICHD-3 1.1'
            when subtypes[sub_idx] = 'Chronic migraine' then 'ICHD-3 1.3'
            when subtypes[sub_idx] = 'Basilar-type aura' then 'ICHD-3 1.2.2'
            else 'ICHD-3 1.2.1.1'
          end,
          case when random() < 0.82 then 'agreed' else 'review_mismatch' end,
          jsonb_build_array('Pressure drop', 'Poor sleep'),
          'Demo seeded attack entry'
        );

        insert into public.app_events (user_id, event_type, metadata, created_at)
        values (uid, 'attack_logged', jsonb_build_object('subtype', subtypes[sub_idx]), ts + interval '2 hours');

        -- Log corresponding medication
        drug_idx := 1 + floor(random() * array_length(drug_names, 1))::int;
        insert into public.medication_logs (user_id, taken_date, drug_name, drug_class, dose_mg)
        values (
          uid,
          log_dt,
          drug_names[drug_idx],
          drug_classes[drug_idx],
          case when drug_classes[drug_idx] = 'triptan' then 50 else 400 end
        );
      end if;

      -- Occasional drug checks, classifications, PDF exports, language switches
      if random() < 0.22 then
        ev_idx := 4 + floor(random() * 4)::int; -- drug_check..language_switch
        insert into public.app_events (user_id, event_type, metadata, created_at)
        values (
          uid,
          ev_types[ev_idx],
          jsonb_build_object('lang', chosen_lang, 'seeded', true),
          ts + interval '3 hours'
        );
      end if;
    end loop;
  end loop;
end $$;

-- Quick verification summary
select
  (select count(*) from public.profiles) as total_users,
  (select count(*) from public.daily_logs) as total_daily_logs,
  (select count(*) from public.migraine_attacks) as total_attacks,
  (select count(*) from public.medication_logs) as total_med_logs,
  (select count(*) from public.app_events) as total_events;
