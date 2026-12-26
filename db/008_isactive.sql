-- Soft-remove: sellers hide items instead of deleting them,
-- so past orders keep their record.
alter table public.listings
  add column if not exists is_active boolean not null default true;