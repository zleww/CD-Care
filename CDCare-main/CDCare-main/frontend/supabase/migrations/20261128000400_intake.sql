-- Intake: applications, eligibility answers and the checklist snapshot.
-- Stage, status and review outcome are separate fields
-- (docs/05-status-transitions.md).

create sequence public.application_ref_seq;

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  public_ref text not null unique default (
    'CD-' || to_char(now(), 'YY') || '-'
    || lpad(nextval('public.application_ref_seq')::text, 6, '0')),
  worker_id uuid not null references public.worker_profiles (user_id),
  profession text not null references public.professions (code),
  destination text not null references public.destinations (code),
  source text not null default 'direct',
  source_ref text,
  requirement_set_id uuid not null
    references public.requirement_sets (id),
  stage text not null default 'intake',
  status text not null default 'draft',
  verification_level smallint not null default 0,
  verification_expires_at timestamptz,
  submitted_at timestamptz,
  decided_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint applications_source_values
    check (source in ('direct', 'cohort', 'referral')),
  constraint applications_stage_status check (
    (stage = 'intake' and status in (
      'draft', 'submitted', 'in_review', 'action_required',
      'approved', 'rejected', 'withdrawn'))
    or (stage = 'credentials' and status in (
      'draft', 'submitted', 'in_review', 'action_required',
      'verified', 'rejected', 'withdrawn'))),
  constraint applications_level_values
    check (verification_level in (0, 1, 2)),
  constraint applications_level_expiry check (
    (verification_level = 0) = (verification_expires_at is null)),
  constraint applications_source_ref_len
    check (char_length(source_ref) <= 64)
);

-- One live application per worker x profession x destination (OD-09).
create unique index applications_one_live
  on public.applications (worker_id, profession, destination)
  where status not in ('withdrawn', 'rejected');
create index applications_worker on public.applications (worker_id);
create index applications_queue
  on public.applications (stage, status, submitted_at);

create trigger applications_updated_at
  before update on public.applications
  for each row execute function private.set_updated_at();
create trigger applications_version
  before update on public.applications
  for each row execute function private.bump_version();

-- The requirement set is frozen at creation, must be published, and
-- must match the application's profession and destination. Owner and
-- target never change.
create or replace function private.guard_application()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  rs record;
begin
  if tg_op = 'INSERT' then
    select s.profession, s.destination, s.status into rs
    from public.requirement_sets s where s.id = new.requirement_set_id;

    if rs.status is distinct from 'published' then
      raise exception 'requirement set is not published'
        using errcode = 'check_violation';
    end if;
    if rs.profession <> new.profession
       or rs.destination <> new.destination then
      raise exception 'requirement set does not match application'
        using errcode = 'check_violation';
    end if;
    return new;
  end if;

  if new.worker_id <> old.worker_id
     or new.profession <> old.profession
     or new.destination <> old.destination
     or new.requirement_set_id <> old.requirement_set_id
     or new.public_ref <> old.public_ref then
    raise exception 'application owner, target and rules are fixed'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger applications_guard
  before insert or update on public.applications
  for each row execute function private.guard_application();

create table public.eligibility_records (
  application_id uuid primary key
    references public.applications (id) on delete cascade,
  license_status text not null default 'none',
  license_number text,
  license_expires_on date,
  years_experience numeric(4, 1) not null default 0,
  current_employer text,
  english_level text not null default 'unknown',
  english_evidence text not null default 'self_reported',
  willing_to_relocate boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint eligibility_license_status check (
    license_status in ('licensed', 'pending_board', 'none')),
  constraint eligibility_license_number check (
    license_status = 'licensed' or license_number is null),
  constraint eligibility_years check (years_experience between 0 and 60),
  constraint eligibility_english_level check (english_level in (
    'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'unknown')),
  constraint eligibility_english_evidence
    check (english_evidence in ('test', 'self_reported'))
);

create trigger eligibility_records_updated_at
  before update on public.eligibility_records
  for each row execute function private.set_updated_at();

-- Copy of the requirement items at checklist generation, so later rule
-- changes do not alter the review context.
create table public.application_requirements (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.applications (id) on delete cascade,
  requirement_item_id uuid not null
    references public.requirement_items (id),
  document_type text not null references public.document_types (code),
  stage text not null,
  is_required boolean not null,
  needs_translation boolean not null,
  validity_months integer,
  level smallint not null,
  sort_order integer not null,
  created_at timestamptz not null default now(),
  constraint application_requirements_unique_item
    unique (application_id, requirement_item_id),
  constraint application_requirements_stage
    check (stage in ('intake', 'credentials')),
  constraint application_requirements_level check (level in (1, 2))
);

create index application_requirements_app_order
  on public.application_requirements (application_id, sort_order);
