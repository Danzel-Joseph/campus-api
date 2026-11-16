-- Adds the photo column used by web/app.js and web/sell.js.
-- Safe to run on a database that already has the column.
alter table public.listings
  add column if not exists photo_url text;
