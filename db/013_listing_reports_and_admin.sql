-- Listing safety reports and admin moderation protected by Row Level Security.
-- Safe to run on both fresh (001-012) and existing databases.

-- 1. Allow 'admin' role on profiles (users still cannot self-assign admin;
-- promote your own account in the Supabase Table Editor).
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('buyer', 'seller', 'rider', 'admin'));

-- 2. Helper function to check whether the current user is an admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 3. Table for user reports on listings
create table if not exists public.listing_reports (
  id bigint generated always as identity primary key,
  listing_id bigint not null references public.listings(id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  reason text not null
    check (reason in ('person', 'prohibited', 'scam', 'misleading', 'other')),
  details text
    check (details is null or char_length(details) <= 300),
  status text not null default 'open'
    check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now(),
  unique (listing_id, reporter_id)
);

create index if not exists listing_reports_status_idx
  on public.listing_reports (status, created_at desc);
create index if not exists listing_reports_listing_id_idx
  on public.listing_reports (listing_id);

alter table public.listing_reports enable row level security;

revoke all on public.listing_reports from public, anon;
grant select on public.listing_reports to authenticated;
grant insert (listing_id, reporter_id, reason, details) on public.listing_reports to authenticated;
grant update (status) on public.listing_reports to authenticated;

drop policy if exists "Users can report active listings" on public.listing_reports;
create policy "Users can report active listings"
  on public.listing_reports for insert
  to authenticated
  with check (
    reporter_id = (select auth.uid())
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.is_active = true
        and l.seller_id <> (select auth.uid())
    )
  );

drop policy if exists "Users see own reports and admins see all" on public.listing_reports;
create policy "Users see own reports and admins see all"
  on public.listing_reports for select
  to authenticated
  using (
    reporter_id = (select auth.uid())
    or public.is_admin()
  );

drop policy if exists "Admins can update report status" on public.listing_reports;
create policy "Admins can update report status"
  on public.listing_reports for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Allow admins to hide/restore or delete any listing (and clean up photos)
drop policy if exists "Admins can update any listing" on public.listings;
create policy "Admins can update any listing"
  on public.listings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete any listing" on public.listings;
create policy "Admins can delete any listing"
  on public.listings for delete
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can delete listing photos" on storage.objects;
create policy "Admins can delete listing photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'listing-photos'
    and public.is_admin()
  );

-- 5. Atomic admin moderation functions
create or replace function public.admin_hide_listing(p_listing_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can hide listings';
  end if;

  update public.listings
    set is_active = false,
        stock = 0
    where id = p_listing_id;

  if not found then
    return false;
  end if;

  update public.listing_reports
    set status = 'actioned'
    where listing_id = p_listing_id and status = 'open';

  return true;
end;
$$;

create or replace function public.admin_dismiss_report(p_report_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can dismiss reports';
  end if;

  update public.listing_reports
    set status = 'dismissed'
    where id = p_report_id and status = 'open';

  return found;
end;
$$;

create or replace function public.admin_delete_listing(p_listing_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can delete listings';
  end if;

  if exists (select 1 from public.orders where listing_id = p_listing_id) then
    raise exception 'This listing has past orders. Hide it instead.';
  end if;

  delete from public.listings where id = p_listing_id;
  return found;
end;
$$;

revoke all on function public.admin_hide_listing(bigint) from public, anon;
revoke all on function public.admin_dismiss_report(bigint) from public, anon;
revoke all on function public.admin_delete_listing(bigint) from public, anon;
grant execute on function public.admin_hide_listing(bigint) to authenticated;
grant execute on function public.admin_dismiss_report(bigint) to authenticated;
grant execute on function public.admin_delete_listing(bigint) to authenticated;
