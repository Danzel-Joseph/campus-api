create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null check (role in ('buyer', 'seller', 'rider')),
  created_at timestamptz not null default now()
);

create table public.listings (
  id bigint generated always as identity primary key,
  seller_id uuid not null references public.profiles(id),
  title text not null,
  price_ghs numeric(10,2) not null check (price_ghs >= 0),
  stock integer not null default 1 check (stock >= 0),
  photo_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.listings enable row level security;