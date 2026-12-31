-- =====================================================================
-- Remove ONLY the 25 synthetic demo users (when real testers begin!)
-- Leaves real Google-authenticated accounts untouched.
-- =====================================================================

delete from auth.users
where email like 'demo.user%@neuroguard.local';

-- Verify remaining real users:
select id, email, full_name, role, preferred_language, created_at
from public.profiles
order by created_at desc;
