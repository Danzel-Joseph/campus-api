-- When the admin sets role to the role that was requested,
-- clear requested_role so the person is no longer shown as pending.
create or replace function public.clear_requested_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role = old.requested_role then
    new.requested_role := null;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_clear_request on public.profiles;
create trigger profiles_clear_request
  before update of role on public.profiles
  for each row execute function public.clear_requested_role();

update public.profiles set requested_role = null where role = requested_role;