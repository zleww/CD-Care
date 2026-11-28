-- Configuration: professions, destinations, document types and the
-- versioned requirement sets per profession x destination.
-- Which documents a set requires is data (OD-01, OD-10), never code.

create table public.professions (
  code text primary key,
  label text not null,
  active boolean not null default true,
  constraint professions_code_format check (code ~ '^[a-z_]{2,32}$')
);

create table public.destinations (
  code text primary key,
  label text not null,
  active boolean not null default true,
  constraint destinations_code_format check (code ~ '^[A-Z]{2}$')
);

-- Decided reference data (D-02, D-03). Allied is a future profession.
-- "Middle East" stays one destination until OD-11 is decided.
insert into public.professions (code, label, active) values
  ('nurse', 'Registered Nurse', true),
  ('caregiver', 'Caregiver', true),
  ('student', 'Student', true),
  ('allied', 'Allied Health', false);

insert into public.destinations (code, label) values
  ('DE', 'Germany'),
  ('GB', 'United Kingdom'),
  ('US', 'United States'),
  ('AU', 'Australia'),
  ('JP', 'Japan'),
  ('ME', 'Middle East');

create table public.document_types (
  code text primary key,
  label text not null,
  allowed_mime text[] not null
    default array['application/pdf', 'image/jpeg', 'image/png'],
  max_bytes integer not null default 5242880,
  default_validity_months integer,
  is_identity boolean not null default false,
  active boolean not null default true,
  constraint document_types_code_format
    check (code ~ '^[a-z0-9_]{2,48}$'),
  constraint document_types_max_bytes
    check (max_bytes between 1 and 20971520),
  constraint document_types_validity
    check (default_validity_months > 0),
  constraint document_types_mime_not_empty
    check (cardinality(allowed_mime) > 0)
);

create table public.requirement_sets (
  id uuid primary key default gen_random_uuid(),
  profession text not null references public.professions (code),
  destination text not null references public.destinations (code),
  version integer not null,
  status text not null default 'draft',
  published_at timestamptz,
  published_by uuid references public.profiles (id),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint requirement_sets_status_values
    check (status in ('draft', 'published', 'retired')),
  constraint requirement_sets_version_positive check (version > 0),
  constraint requirement_sets_published_fields check (
    status = 'draft' or published_at is not null),
  constraint requirement_sets_unique_version
    unique (profession, destination, version)
);

-- At most one published set per profession x destination.
create unique index requirement_sets_one_published
  on public.requirement_sets (profession, destination)
  where status = 'published';

create trigger requirement_sets_updated_at
  before update on public.requirement_sets
  for each row execute function private.set_updated_at();

create table public.requirement_items (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.requirement_sets (id)
    on delete cascade,
  document_type text not null references public.document_types (code),
  stage text not null default 'credentials',
  is_required boolean not null default true,
  needs_translation boolean not null default false,
  validity_months integer,
  min_issue_age_days integer,
  level smallint not null default 1,
  sort_order integer not null default 0,
  worker_hint text,
  constraint requirement_items_stage_values
    check (stage in ('intake', 'credentials')),
  constraint requirement_items_level_values check (level in (1, 2)),
  constraint requirement_items_validity check (validity_months > 0),
  constraint requirement_items_issue_age
    check (min_issue_age_days >= 0),
  constraint requirement_items_unique_type unique (set_id, document_type)
);

create index requirement_items_set_order
  on public.requirement_items (set_id, sort_order);

-- Published and retired sets are frozen: applications point at them and
-- past reviews must stay explainable. The only allowed change is
-- published -> retired.
create or replace function private.guard_requirement_set()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'only draft requirement sets can be deleted'
        using errcode = 'check_violation';
    end if;
    return old;
  end if;

  if old.status = 'draft' then
    return new;
  end if;

  if old.status = 'published' and new.status = 'retired'
     and (to_jsonb(new) - array['status', 'updated_at'])
       = (to_jsonb(old) - array['status', 'updated_at']) then
    return new;
  end if;

  raise exception 'requirement set % is % and cannot change',
    old.id, old.status
    using errcode = 'check_violation';
end;
$$;

create trigger requirement_sets_guard
  before update or delete on public.requirement_sets
  for each row execute function private.guard_requirement_set();

-- Items can change only while their set is a draft.
create or replace function private.guard_requirement_item()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  set_status text;
begin
  select s.status into set_status
  from public.requirement_sets s
  where s.id = coalesce(new.set_id, old.set_id);

  -- Missing set means a cascade delete of a draft set.
  if set_status is not null and set_status <> 'draft' then
    raise exception 'items of a % requirement set cannot change',
      set_status
      using errcode = 'check_violation';
  end if;

  if tg_op = 'UPDATE' and new.set_id <> old.set_id then
    raise exception 'items cannot move between sets'
      using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger requirement_items_guard
  before insert or update or delete on public.requirement_items
  for each row execute function private.guard_requirement_item();
