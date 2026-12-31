-- =====================================================================
-- Promote your Google account to Admin (Step 3)
-- 1. Log in once in the web app using Google OAuth.
-- 2. Replace 'your-email@gmail.com' below and run in Supabase SQL Editor.
-- =====================================================================

update public.profiles
set role = 'admin', updated_at = now()
where email = 'your-email@gmail.com';

-- Verify:
select id, email, full_name, role, preferred_language
from public.profiles
where email = 'your-email@gmail.com';
