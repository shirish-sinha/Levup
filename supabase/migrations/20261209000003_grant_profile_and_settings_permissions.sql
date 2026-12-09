-- Levup Milestone 2 Repair: Explicit GRANT privileges for authenticated users on profiles & user_settings
-- RLS policies from 20261208000001_initial_profiles_and_settings.sql enforce auth.uid() ownership.

grant usage on schema public to authenticated;
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update on table public.user_settings to authenticated;

notify pgrst, 'reload schema';
