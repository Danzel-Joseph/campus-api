alter table public.listings
  add column if not exists category text not null default 'Other'
  check (category in ('Food', 'Drinks', 'Books', 'Electronics', 'Fashion', 'Services', 'Other'));

update public.listings set category = 'Food'
  where title ilike any (array['%rice%', '%kenkey%', '%waakye%', '%jollof%']);
update public.listings set category = 'Drinks' where title ilike '%sobolo%';
update public.listings set category = 'Books' where title ilike '%textbook%';