-- 014: Account settings for buyers, sellers and riders.
-- START OF FILE - select all from this line to the END OF FILE line below.
-- Run this ENTIRE file in the Supabase SQL Editor after 001-012. Safe to re-run.
-- Press Ctrl+A (select all) then click Run / Ctrl+Enter.
-- Do NOT run with the cursor inside a function: that sends only half of a
-- function body and causes "42601: unterminated dollar-quoted string".

-- 1. Private settings: one row per user, read/write restricted by RLS to that user.
create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  phone text check (phone is null or char_length(btrim(phone)) between 6 and 30),
  show_phone_after_accept boolean not null default true,
  default_delivery_address text
    check (default_delivery_address is null or char_length(btrim(default_delivery_address)) between 3 and 200),
  self_delivery boolean not null default false,
  shop_closed boolean not null default false,
  rider_available boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

revoke all on public.user_settings from public, anon;
grant select, insert, update on public.user_settings to authenticated;

drop policy if exists "Users can view their own settings" on public.user_settings;
create policy "Users can view their own settings"
  on public.user_settings for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can create their own settings" on public.user_settings;
create policy "Users can create their own settings"
  on public.user_settings for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can edit their own settings" on public.user_settings;
create policy "Users can edit their own settings"
  on public.user_settings for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 2. Give every profile its own settings row (new signups and existing users).
create or replace function public.create_user_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists profiles_create_settings on public.profiles;
create trigger profiles_create_settings
  after insert on public.profiles
  for each row execute function public.create_user_settings();

insert into public.user_settings (user_id)
select id from public.profiles
on conflict (user_id) do nothing;

-- 3. Display name can be changed by its owner; role can never be changed by users.
revoke update on public.profiles from anon, authenticated;
grant update (name) on public.profiles to authenticated;

drop policy if exists "Users can update their own display name" on public.profiles;
create policy "Users can update their own display name"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- 4. Phone numbers are shared only for accepted (or later) orders,
--    and only if the phone owner left "show phone after acceptance" on.
create or replace function public.order_contact(p_order_id bigint)
returns table (buyer_phone text, seller_phone text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
  uid uuid := (select auth.uid());
  seller_uid uuid;
begin
  if uid is null then
    raise exception 'Log in to view contact details';
  end if;

  select * into o from public.orders where id = p_order_id;
  if not found then
    raise exception 'Order not found';
  end if;

  if o.status not in ('accepted', 'picked_up', 'delivered') then
    return;
  end if;

  select l.seller_id into seller_uid
  from public.listings l where l.id = o.listing_id;

  if not (o.buyer_id = uid or o.rider_id = uid or seller_uid = uid) then
    raise exception 'This order is not yours';
  end if;

  buyer_phone := case
    when exists (
      select 1 from public.user_settings s
      where s.user_id = o.buyer_id and s.show_phone_after_accept and s.phone is not null
    ) then (select s.phone from public.user_settings s where s.user_id = o.buyer_id)
    else null
  end;

  seller_phone := case
    when exists (
      select 1 from public.user_settings s
      where s.user_id = seller_uid and s.show_phone_after_accept and s.phone is not null
    ) then (select s.phone from public.user_settings s where s.user_id = seller_uid)
    else null
  end;

  return next;
end;
$$;

revoke all on function public.order_contact(bigint) from public, anon;
grant execute on function public.order_contact(bigint) to authenticated;

-- 5. A closed shop stops new orders (existing orders are unaffected).
create or replace function public.set_order_price()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  l public.listings%rowtype;
begin
  select * into l from public.listings where id = new.listing_id;
  if not found or not l.is_active then
    raise exception 'Listing not found';
  end if;
  if exists (
    select 1 from public.user_settings s
    where s.user_id = l.seller_id and s.shop_closed = true
  ) then
    raise exception 'This shop is closed for new orders';
  end if;
  if new.quantity > l.stock then
    raise exception 'Not enough stock';
  end if;
  new.delivery_address := nullif(btrim(new.delivery_address), '');
  if new.delivery_address is null then
    raise exception 'Please enter a delivery location';
  end if;
  new.unit_price_ghs := l.price_ghs;
  new.status := 'placed';
  new.rider_id := null;
  return new;
end;
$$;

-- 6. Riders marked unavailable do not see or take new jobs.
create or replace function public.available_jobs()
returns table (
  order_id bigint,
  title text,
  quantity integer,
  seller_name text,
  delivery_address text,
  created_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  select o.id, l.title, o.quantity, p.name, o.delivery_address, o.created_at
  from public.orders o
  join public.listings l on l.id = o.listing_id
  join public.profiles p on p.id = l.seller_id
  where o.status = 'accepted'
    and o.rider_id is null
    and o.delivery_address is not null
    and exists (
      select 1 from public.profiles r
      join public.user_settings s on s.user_id = r.id
      where r.id = (select auth.uid())
        and r.role = 'rider'
        and s.rider_available = true
    )
  order by o.created_at;
$$;

create or replace function public.claim_order(p_order_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p
    join public.user_settings s on s.user_id = p.id
    where p.id = (select auth.uid())
      and p.role = 'rider'
      and s.rider_available = true
  ) then
    raise exception 'You are marked unavailable for deliveries';
  end if;

  update public.orders
    set rider_id = (select auth.uid()),
        delivery_method = 'rider'
    where id = p_order_id
      and status = 'accepted'
      and rider_id is null
      and delivery_address is not null;
  return found;
end;
$$;

-- 7. Self-delivery follows the seller's setting.
create or replace function public.self_deliver(p_order_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p
    join public.user_settings s on s.user_id = p.id
    where p.id = (select auth.uid())
      and p.role = 'seller'
      and s.self_delivery = true
  ) then
    raise exception 'Self-delivery is turned off in your settings';
  end if;

  update public.orders o
    set rider_id = (select auth.uid()),
        delivery_method = 'self'
    where o.id = p_order_id
      and o.status = 'accepted'
      and o.rider_id is null
      and o.delivery_address is not null
      and exists (
        select 1 from public.listings l
        where l.id = o.listing_id and l.seller_id = (select auth.uid())
      );
  return found;
end;
$$;

revoke all on function public.available_jobs() from public, anon;
revoke all on function public.claim_order(bigint) from public, anon;
revoke all on function public.self_deliver(bigint) from public, anon;
grant execute on function public.available_jobs() to authenticated;
grant execute on function public.claim_order(bigint) to authenticated;
grant execute on function public.self_deliver(bigint) to authenticated;

-- 8. Delete own account, but never while any order is still pending.
create or replace function public.delete_my_account()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Log in to delete your account';
  end if;

  if exists (
    select 1 from public.orders o
    join public.listings l on l.id = o.listing_id
    where o.status in ('placed', 'accepted', 'picked_up')
      and (o.buyer_id = uid or l.seller_id = uid or o.rider_id = uid)
  ) then
    raise exception 'You cannot delete your account while orders are pending';
  end if;

  -- Past order records are kept for history; ask an admin to remove them.
  if exists (select 1 from public.orders o where o.buyer_id = uid)
    or exists (select 1 from public.orders o where o.rider_id = uid)
    or exists (
      select 1 from public.listings l
      where l.seller_id = uid
        and exists (select 1 from public.orders o where o.listing_id = l.id)
    ) then
    raise exception 'Your account has past order records; contact an admin to delete it';
  end if;

  delete from public.listings where seller_id = uid;
  delete from auth.users where id = uid;
  return found;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 9. "Report a problem" messages from the Settings page.
create table if not exists public.support_reports (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 5 and 1000),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

alter table public.support_reports enable row level security;

revoke all on public.support_reports from public, anon;
grant select, insert on public.support_reports to authenticated;

drop policy if exists "Users see their own problem reports" on public.support_reports;
create policy "Users see their own problem reports"
  on public.support_reports for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can report a problem" on public.support_reports;
create policy "Users can report a problem"
  on public.support_reports for insert
  to authenticated
  with check (user_id = (select auth.uid()));

-- END OF FILE - the last line above must be included in the selection.
