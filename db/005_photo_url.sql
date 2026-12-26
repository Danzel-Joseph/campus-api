-- Kept for older databases created before photo_url was in 001_tables.sql.
-- Safe to run on a database that already has the column.
alter table public.listings
  add column if not exists photo_url text;
