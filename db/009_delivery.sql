-- Delivery: rider, delivery address, secret 4-digit code, new statuses,
-- a stricter order state machine, and four rider functions.

-- 1. Allow the new statuses
alter table public.orders drop constraint orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('placed', 'accepted', 'rejected', 'picked_up', 'delivered'));

-- 2. New columns
alter table public.orders
  add column rider_id uuid references public.profiles(id),
  add column delivery_address text
    check (delivery_address is null or char_length(delivery_address) between 3 and 200);

create index orders_rider_id_idx on public.orders (rider_id);

-- 3. Secret delivery codes live in their own table
create table public.order_codes (
  order_id bigint primary key references public.orders(id) on delete cascade,
  code text not null check (code ~ '^[0-9]{4}$'),
  attempts integer not null default 0
);
alter table public.order_codes enable row level security;

create policy "Buyers can view the code for their own orders"
  on public.order_codes for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and o.buyer_id = (select auth.uid())
    )
  );

revoke all on public.order_codes from anon, authenticated;
grant select (order_id, code) on public.order_codes to authenticated;

-- 4. Make a code automatically for every new order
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

create trigger orders_create_code
  after insert on public.orders
  for each row execute function public.create_order_code();

-- 5. New orders always start clean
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
  new.unit_price_ghs := l.price_ghs;
  new.status := 'placed';
  new.rider_id := null;
  new.delivery_address := nullif(btrim(new.delivery_address), '');
  return new;
end;
$$;

-- 6. One state machine for every status change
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
  elsif old.status = 'placed' and new.status = 'rejected' then
    null;
  elsif old.status = 'accepted' and new.status = 'picked_up' then
    null;
  elsif old.status = 'picked_up' and new.status = 'delivered' then
    null;
  else
    if new.status in ('accepted', 'rejected') then
      raise exception 'This order has already been decided';
    end if;
    raise exception 'That status change is not allowed';
  end if;
  return new;
end;
$$;

-- 7. Sellers may only accept or reject. Riders may see only their own jobs.
drop policy "Sellers can update their orders" on public.orders;

create policy "Sellers can decide their orders"
  on public.orders for update
  to authenticated
  using (
    exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_id = (select auth.uid())
    )
  )
  with check (
    status in ('accepted', 'rejected')
    and exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_id = (select auth.uid())
    )
  );

create policy "Riders can view their own deliveries"
  on public.orders for select
  to authenticated
  using (rider_id = (select auth.uid()));

-- 8. The four rider functions
create function public.available_jobs()
returns table (order_id bigint, title text, quantity integer, seller_name text, created_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  select o.id, l.title, o.quantity, p.name, o.created_at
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

create or replace function public.claim_order(p_order_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'rider'
  ) then
    raise exception 'Only riders can take deliveries';
  end if;

  update public.orders
    set rider_id = (select auth.uid())
    where id = p_order_id
      and status = 'accepted'
      and rider_id is null
      and delivery_address is not null;
  return found;
end;
$$;

create function public.mark_picked_up(p_order_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.orders
    set status = 'picked_up'
    where id = p_order_id
      and rider_id = (select auth.uid())
      and status = 'accepted';
  return found;
end;
$$;

create function public.confirm_delivery(p_order_id bigint, p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.order_codes%rowtype;
begin
  if not exists (
    select 1 from public.orders
    where id = p_order_id
      and rider_id = (select auth.uid())
      and status = 'picked_up'
  ) then
    return 'not_allowed';
  end if;

  select * into c from public.order_codes where order_id = p_order_id for update;
  if not found then
    return 'not_allowed';
  end if;
  if c.attempts >= 5 then
    return 'locked';
  end if;

  if p_code is null or c.code is distinct from btrim(p_code) then
    update public.order_codes set attempts = attempts + 1 where order_id = p_order_id;
    return 'wrong_code';
  end if;

  update public.orders set status = 'delivered' where id = p_order_id;
  return 'ok';
end;
$$;

-- 9. Only logged-in users may call the rider functions
revoke all on function public.available_jobs() from public, anon;
revoke all on function public.claim_order(bigint) from public, anon;
revoke all on function public.mark_picked_up(bigint) from public, anon;
revoke all on function public.confirm_delivery(bigint, text) from public, anon;
grant execute on function public.available_jobs() to authenticated;
grant execute on function public.claim_order(bigint) to authenticated;
grant execute on function public.mark_picked_up(bigint) to authenticated;
grant execute on function public.confirm_delivery(bigint, text) to authenticated;