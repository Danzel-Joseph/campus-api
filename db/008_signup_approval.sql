-- Sign-up approval: new accounts are always buyers.
-- A person who asks to be a seller or rider is recorded in requested_role,
-- and the admin approves them by changing role in the Table Editor.

alter table public.profiles
  add column requested_role text
  check (requested_role is null or requested_role in ('seller', 'rider'));

drop policy "Users can create their own profile" on public.profiles;

create policy "Users can create their own buyer profile"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()) and role = 'buyer');