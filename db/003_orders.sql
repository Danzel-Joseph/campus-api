create table public.orders (
  id bigint generated always as identity primary key,
  buyer_id uuid not null default auth.uid() references public.profiles(id),
  listing_id bigint not null references public.listings(id),
  quantity integer not null check (quantity > 0),
  unit_price_ghs numeric(10,2) not null default 0,
  status text not null default 'placed'
    check (status in ('placed', 'accepted', 'rejected')),
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;

create function public.set_order_price()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  l public.listings%rowtype;
begin
  select * into l from public.listings where id = new.listing_id;
  if not found then
    raise exception 'Listing not found';
  end if;
  if new.quantity > l.stock then
    raise exception 'Not enough stock';
  end if;
  new.unit_price_ghs := l.price_ghs;
  return new;
end;
$$;

create trigger orders_set_price
  before insert on public.orders
  for each row execute function public.set_order_price();

create policy "Buyers can place orders"
  on public.orders for insert
  to authenticated
  with check (
    buyer_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'buyer'
    )
  );

create policy "Buyers and sellers can view their orders"
  on public.orders for select
  to authenticated
  using (
    buyer_id = (select auth.uid())
    or exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_id = (select auth.uid())
    )
  );

create policy "Sellers can update their orders"
  on public.orders for update
  to authenticated
  using (
    exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_id = (select auth.uid())
    )
  );

revoke update on public.orders from anon, authenticated;
grant update (status) on public.orders to authenticated;