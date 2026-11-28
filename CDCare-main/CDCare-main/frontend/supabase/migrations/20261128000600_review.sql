-- Review: cases, assignments and append-only decisions shared by intake
-- and credential review. Worker-facing reasons and internal notes are
-- separate columns with separate read paths.

create table public.review_cases (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id),
  case_kind text not null,
  status text not null default 'open',
  priority smallint not null default 3,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  constraint review_cases_kind_values
    check (case_kind in ('intake', 'credentials')),
  constraint review_cases_status_values
    check (status in ('open', 'waiting_on_worker', 'closed')),
  constraint review_cases_priority check (priority between 1 and 5),
  constraint review_cases_closed_at
    check ((status = 'closed') = (closed_at is not null))
);

-- One live case per application and kind.
create unique index review_cases_one_live
  on public.review_cases (application_id, case_kind)
  where status <> 'closed';
create index review_cases_queue
  on public.review_cases (status, priority, opened_at);

create trigger review_cases_updated_at
  before update on public.review_cases
  for each row execute function private.set_updated_at();
create trigger review_cases_version
  before update on public.review_cases
  for each row execute function private.bump_version();

create table public.review_assignments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.review_cases (id),
  reviewer_id uuid not null references public.profiles (id),
  assigned_by uuid not null references public.profiles (id),
  assigned_at timestamptz not null default now(),
  unassigned_at timestamptz,
  constraint review_assignments_dates
    check (unassigned_at is null or unassigned_at >= assigned_at)
);

-- One active reviewer per case.
create unique index review_assignments_one_active
  on public.review_assignments (case_id) where unassigned_at is null;
create index review_assignments_reviewer
  on public.review_assignments (reviewer_id) where unassigned_at is null;

-- Only ops staff with an active membership can be assigned.
create or replace function private.guard_review_assignment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.memberships m
    where m.user_id = new.reviewer_id
      and m.role in ('ops_reviewer', 'ops_admin')
      and m.revoked_at is null
  ) then
    raise exception 'assignee is not active ops staff'
      using errcode = 'check_violation';
  end if;

  if tg_op = 'UPDATE' and (
       new.case_id <> old.case_id
       or new.reviewer_id <> old.reviewer_id
       or old.unassigned_at is not null) then
    raise exception 'an assignment can only be ended once'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger review_assignments_guard
  before insert or update on public.review_assignments
  for each row execute function private.guard_review_assignment();

create table public.review_decisions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.review_cases (id),
  credential_id uuid references public.credentials (id),
  credential_file_id uuid references public.credential_files (id),
  decision text not null,
  worker_reason text,
  internal_note text,
  reviewer_id uuid not null references public.profiles (id),
  idempotency_key text not null,
  decided_at timestamptz not null default now(),
  expires_at timestamptz,
  constraint review_decisions_values check (decision in (
    'approve', 'reject', 'request_info',
    'verify', 'request_resubmission')),
  -- A credential decision always names the exact file version.
  constraint review_decisions_file_needed check (
    credential_id is null or credential_file_id is not null),
  constraint review_decisions_reason_needed check (
    decision not in ('reject', 'request_info', 'request_resubmission')
    or nullif(btrim(worker_reason), '') is not null),
  constraint review_decisions_unique_key
    unique (reviewer_id, idempotency_key)
);

create index review_decisions_case
  on public.review_decisions (case_id, decided_at);
create index review_decisions_credential
  on public.review_decisions (credential_id, decided_at);

-- Decision values depend on the case kind, and a credential decision
-- must point at a file of that credential on the case's application.
create or replace function private.guard_review_decision()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  c record;
begin
  select rc.case_kind, rc.application_id into c
  from public.review_cases rc where rc.id = new.case_id;

  if c.case_kind = 'intake' and (
       new.decision not in ('approve', 'reject', 'request_info')
       or new.credential_id is not null) then
    raise exception 'invalid intake decision'
      using errcode = 'check_violation';
  end if;

  if c.case_kind = 'credentials' then
    if new.decision not in ('verify', 'reject', 'request_resubmission')
       or new.credential_id is null then
      raise exception 'invalid credential decision'
        using errcode = 'check_violation';
    end if;
    if not exists (
      select 1
      from public.credential_files f
      join public.credentials cr on cr.id = f.credential_id
      where f.id = new.credential_file_id
        and cr.id = new.credential_id
        and cr.application_id = c.application_id
    ) then
      raise exception 'file does not belong to this case'
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

create trigger review_decisions_guard
  before insert on public.review_decisions
  for each row execute function private.guard_review_decision();
create trigger review_decisions_append_only
  before update or delete on public.review_decisions
  for each row execute function private.forbid_change();
