-- Projects created since 30 May 2026 don't give the API roles access to new tables by themselves. The next migrations count
-- on it: every table has row level security, and what must stay closed is revoked there. So this has to run first.
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant execute on functions to anon, authenticated, service_role;
