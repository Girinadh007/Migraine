-- =====================================================================
-- Enable Supabase Realtime for Live Admin Statistics
-- Run this once in Supabase Dashboard → SQL Editor.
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
