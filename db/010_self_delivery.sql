-- Who delivered: a rider or the seller himself
alter table public.orders
  add column if not exists delivery_method text
  check (delivery_method in ('rider', 'self'));

-- Orders that already have a rider were rider deliveries
update public.orders
  set delivery_method = 'rider'
  where rider_id is not null and delivery_method is null;

-- Riders now mark their method when they take a job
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
    set rider_id = (select auth.uid()),
        delivery_method = 'rider'
    where id = p_order_id
      and status = 'accepted'
      and rider_id is null
      and delivery_address is not null;
  return found;
end;
$$;

revoke all on function public.claim_order(bigint) from public, anon;
grant execute on function public.claim_order(bigint) to authenticated;

-- A seller takes his own accepted order
create or replace function public.self_deliver(p_order_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'seller'
  ) then
    raise exception 'Only sellers can self-deliver orders';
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

revoke all on function public.self_deliver(bigint) from public, anon;
grant execute on function public.self_deliver(bigint) to authenticated;