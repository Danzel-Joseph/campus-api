-- Soft-remove: sellers hide items instead of deleting them,
-- so past orders keep their record.
alter table listings add column is_active boolean not null default true;