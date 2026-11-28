-- Foundation: extensions, private schema, shared trigger functions.
-- See docs/03-erd.md (conventions).

create extension if not exists pgcrypto with schema extensions;

-- Helpers used by RLS policies and triggers live here. The schema is not
-- exposed through the Data API.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- Keeps updated_at current on every update.
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Bumps version on every update, for optimistic locking. Callers compare
-- the version they read with the current one before they write.
create or replace function private.bump_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  return new;
end;
$$;

-- Blocks update and delete on append-only tables.
create or replace function private.forbid_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% is append-only', tg_table_name
    using errcode = 'insufficient_privilege';
end;
$$;
