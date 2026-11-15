create function public.handle_order_decision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'placed' then
    raise exception 'This order has already been decided';
  end if;

  if new.status = 'accepted' then
    update public.listings
      set stock = stock - new.quantity
      where id = new.listing_id and stock >= new.quantity;
    if not found then
      raise exception 'Not enough stock to accept this order';
    end if;
  end if;

  return new;
end;
$$;

create trigger orders_decision
  before update of status on public.orders
  for each row execute function public.handle_order_decision();