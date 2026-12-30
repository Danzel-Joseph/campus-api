-- Reset ONLY the Settings (014) additions so you can re-run 014_settings.sql cleanly.
-- Does NOT delete users, profiles, listings, orders, order codes or photos.
-- Do NOT drop the whole project/database.

drop trigger if exists profiles_create_settings on public.profiles;
drop policy if exists "Users can update their own display name" on public.profiles;
drop function if exists public.create_user_settings();
drop function if exists public.available_jobs();
drop function if exists public.order_contact(bigint);
drop function if exists public.delete_my_account();

drop table if exists public.user_settings cascade;
drop table if exists public.support_reports cascade;

-- END OF RESET - now run the full db/014_settings.sql file.
