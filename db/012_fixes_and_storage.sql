-- Security, UX and setup fixes. Safe to run on both fresh and existing databases.

-- 1. Storage bucket and RLS policies for listing photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'listing-photos',
  'listing-photos',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view listing photos" on storage.objects;
create policy "Anyone can view listing photos"
  on storage.objects for select
  using (bucket_id = 'listing-photos');

drop policy if exists "Sellers can upload their own listing photos" on storage.objects;
create policy "Sellers can upload their own listing photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'seller'
    )
  );

drop policy if exists "Sellers can delete their own listing photos" on storage.objects;
create policy "Sellers can delete their own listing photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- 2. Keep requested_role private from anonymous visitors
revoke select on public.profiles from anon;
grant select (id, name, role, created_at) on public.profiles to anon;

-- 3. Tighten listing update policy to require seller role
drop policy if exists "Sellers can edit their own listings" on public.listings;
create policy "Sellers can edit their own listings"
  on public.listings for update
  to authenticated
  using (seller_id = (select auth.uid()))
  with check (
    seller_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'seller'
    )
  );

-- 4. Automatically create a buyer profile when a user signs up
-- (ensures email-confirmation signups never end up without a profile row)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_requested text;
begin
  v_name := nullif(btrim(new.raw_user_meta_data ->> 'name'), '');
  if v_name is null then
    v_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Campus User');
  end if;

  v_requested := new.raw_user_meta_data ->> 'requested_role';
  if v_requested not in ('seller', 'rider') then
    v_requested := null;
  end if;

  insert into public.profiles (id, name, role, requested_role)
  values (new.id, v_name, 'buyer', v_requested)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5. Require delivery_address on new orders so orders can always be claimed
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

-- 6. Stronger random 4-digit delivery code (no extra extensions required)
create or replace function public.create_order_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  b bytea;
  n bigint;
begin
  b := pg_catalog.decode(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 'hex');
  n := (pg_catalog.get_byte(b, 0)::bigint << 24)
     | (pg_catalog.get_byte(b, 1)::bigint << 16)
     | (pg_catalog.get_byte(b, 2)::bigint << 8)
     | pg_catalog.get_byte(b, 3)::bigint;

  insert into public.order_codes (order_id, code)
  values (new.id, pg_catalog.lpad((n % 10000)::text, 4, '0'));
  return new;
end;
$$;

-- 7. Support buyer order cancellation before a seller decides
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('placed', 'accepted', 'rejected', 'cancelled', 'picked_up', 'delivered'));

create or replace function public.handle_order_decision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'placed' and new.status = 'accepted' then
    update public.listings
      set stock = stock - new.quantity
      where id = new.listing_id and stock >= new.quantity;
    if not found then
      raise exception 'Not enough stock to accept this order';
    end if;
  elsif old.status = 'placed' and new.status in ('rejected', 'cancelled') then
    null;
  elsif old.status = 'accepted' and new.status = 'picked_up' then
    null;
  elsif old.status = 'picked_up' and new.status = 'delivered' then
    null;
  else
    if new.status in ('accepted', 'rejected', 'cancelled') then
      raise exception 'This order has already been decided';
    end if;
    raise exception 'That status change is not allowed';
  end if;
  return new;
end;
$$;

create or replace function public.cancel_order(p_order_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.orders
    set status = 'cancelled'
    where id = p_order_id
      and buyer_id = (select auth.uid())
      and status = 'placed';
  return found;
end;
$$;

revoke all on function public.cancel_order(bigint) from public, anon;
grant execute on function public.cancel_order(bigint) to authenticated;

-- 8. Admin-only helper to reset attempts on a locked delivery code (SQL Editor / service_role)
create or replace function public.reset_order_code_attempts(p_order_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.order_codes
    set attempts = 0
    where order_id = p_order_id;
  return found;
end;
$$;

revoke all on function public.reset_order_code_attempts(bigint) from public, anon, authenticated;

-- 9. Include delivery_address in available_jobs() so riders see where to deliver before claiming
drop function if exists public.available_jobs();
create function public.available_jobs()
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
      where r.id = (select auth.uid()) and r.role = 'rider'
    )
  order by o.created_at;
$$;

revoke all on function public.available_jobs() from public, anon;
grant execute on function public.available_jobs() to authenticated;
