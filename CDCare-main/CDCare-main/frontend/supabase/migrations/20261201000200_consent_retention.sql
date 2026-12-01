-- Launch gates (D-11): privacy notice, Terms, consent and retention.
-- All legal text is DRAFT until the owner and an adviser approve it
-- (OD-06, OD-14, OD-22, OD-28, OD-38).
--
-- legal_documents: which version of each document is current. The
-- text itself lives in git (src/lib/legal/), keyed by version, so a
-- change of wording is a new version that workers accept again.
--
-- consent_records: one row per worker, document and version accepted.
-- Withdrawal sets withdrawn_at; rows are never deleted by the app.
--
-- Enforcement: a worker without a live acceptance of every current
-- required document cannot save profile details, start an
-- application, save intake answers, upload a file or submit. The app
-- server checks first; the triggers below repeat the rule in the
-- database (CD403 consent_required).

-- Documents ---------------------------------------------------------------

create table public.legal_documents (
  kind text not null,
  version text not null,
  status text not null default 'draft',
  required boolean not null default true,
  is_current boolean not null default false,
  published_at timestamptz not null default now(),
  primary key (kind, version),
  constraint legal_documents_kind_values check (kind in (
    'privacy_notice', 'terms', 'processing_consent')),
  constraint legal_documents_status_values check (status in (
    'draft', 'approved', 'retired')),
  constraint legal_documents_retired_not_current
    check (status <> 'retired' or not is_current),
  constraint legal_documents_version_format
    check (version ~ '^[a-z0-9][a-z0-9.-]{2,39}$')
);

create unique index legal_documents_one_current
  on public.legal_documents (kind) where is_current;

-- Current DRAFT versions. Must match src/lib/legal/versions.ts.
insert into public.legal_documents (kind, version, status, is_current)
values
  ('privacy_notice', '2026-12-01-draft', 'draft', true),
  ('terms', '2026-12-01-draft', 'draft', true),
  ('processing_consent', '2026-12-01-draft', 'draft', true);

-- Consent records ---------------------------------------------------------

create table public.consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id)
    on delete cascade,
  kind text not null,
  version text not null,
  accepted_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  foreign key (kind, version)
    references public.legal_documents (kind, version),
  constraint consent_records_withdrawn_after
    check (withdrawn_at is null or withdrawn_at >= accepted_at)
);

-- One live acceptance per document version; history stays.
create unique index consent_records_one_live
  on public.consent_records (user_id, kind, version)
  where withdrawn_at is null;

create index consent_records_user
  on public.consent_records (user_id, accepted_at desc);

-- Reads: anyone may see which versions are current (public pages).
-- Workers see their own consent rows. Writes only through the
-- functions below. No staff policy: Ops does not need consent history
-- for review; the DPO reads it with the service role (OD-14).
revoke all on public.legal_documents from anon, authenticated;
revoke all on public.consent_records from anon, authenticated;
grant select on public.legal_documents to anon, authenticated;
grant select on public.consent_records to authenticated;

alter table public.legal_documents enable row level security;
alter table public.consent_records enable row level security;

create policy legal_documents_read on public.legal_documents
  for select to anon, authenticated
  using (true);

create policy consent_records_select_self on public.consent_records
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Check ----------------------------------------------------------------------

-- True when the user holds a live acceptance of every current required
-- document. Security definer so triggers can call it from any role.
create or replace function private.has_current_consent(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.legal_documents d
    where d.is_current and d.required
      and not exists (
        select 1 from public.consent_records c
        where c.user_id = p_uid and c.kind = d.kind
          and c.version = d.version and c.withdrawn_at is null
      )
  );
$$;

-- Trigger body: refuses worker writes without consent. Service role,
-- seed and migrations (no auth.uid()) and staff are not workers here.
create or replace function private.require_worker_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is not null and private.is_worker(uid)
    and not private.has_current_consent(uid) then
    perform private.fail('CD403', 'consent_required');
  end if;
  return new;
end;
$$;

create trigger worker_profiles_consent
  before insert or update on public.worker_profiles
  for each row execute function private.require_worker_consent();

create trigger worker_passport_details_consent
  before insert or update on public.worker_passport_details
  for each row execute function private.require_worker_consent();

create trigger applications_consent
  before insert on public.applications
  for each row execute function private.require_worker_consent();

create trigger eligibility_records_consent
  before insert or update on public.eligibility_records
  for each row execute function private.require_worker_consent();

create trigger credential_files_consent
  before insert on public.credential_files
  for each row execute function private.require_worker_consent();

create trigger submissions_consent
  before insert on public.submissions
  for each row execute function private.require_worker_consent();

revoke all on function private.has_current_consent(uuid),
  private.require_worker_consent()
  from public, anon, authenticated;
grant execute on function private.has_current_consent(uuid)
  to service_role;

-- Accept and withdraw -------------------------------------------------------

-- Records acceptance of the versions the worker was shown. If any
-- current version differs (the text changed while they read it), the
-- call fails with consent_outdated and nothing is written.
create or replace function public.consent_accept(
  p_privacy_notice text, p_terms text, p_processing text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  shown jsonb := jsonb_build_object(
    'privacy_notice', p_privacy_notice,
    'terms', p_terms,
    'processing_consent', p_processing);
  d record;
  added text[] := '{}';
begin
  if not private.is_worker(uid) then
    perform private.fail('CD403', 'workers_only');
  end if;
  for d in
    select kind, version from public.legal_documents
    where is_current order by kind
  loop
    if (shown ->> d.kind) is distinct from d.version then
      perform private.fail('CD409', 'consent_outdated');
    end if;
  end loop;

  for d in
    select kind, version from public.legal_documents
    where is_current order by kind
  loop
    insert into public.consent_records (user_id, kind, version)
    values (uid, d.kind, d.version)
    on conflict (user_id, kind, version) where withdrawn_at is null
    do nothing;
    if found then
      added := added || (d.kind || ':' || d.version);
    end if;
  end loop;

  if cardinality(added) > 0 then
    perform private.audit(uid, 'worker', 'consent.accepted',
      'profile', uid, jsonb_build_object('documents', added));
  end if;
  return (
    select max(accepted_at) from public.consent_records
    where user_id = uid and withdrawn_at is null);
end;
$$;

-- Withdraws every live acceptance. Already submitted applications are
-- not deleted here; what happens to them follows the retention rules
-- and the deletion procedure (OD-06, OD-46). New processing stops.
create or replace function public.consent_withdraw()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  n integer;
begin
  if not private.is_worker(uid) then
    perform private.fail('CD403', 'workers_only');
  end if;
  update public.consent_records
    set withdrawn_at = now()
    where user_id = uid and withdrawn_at is null;
  get diagnostics n = row_count;
  if n > 0 then
    perform private.audit(uid, 'worker', 'consent.withdrawn',
      'profile', uid, jsonb_build_object('records', n));
  end if;
  return n;
end;
$$;

revoke all on function public.consent_accept(text, text, text)
  from public, anon;
revoke all on function public.consent_withdraw() from public, anon;
grant execute on function public.consent_accept(text, text, text)
  to authenticated;
grant execute on function public.consent_withdraw() to authenticated;

-- Retention (OD-06, DRAFT) --------------------------------------------------
-- Periods are data, not code. Nothing is deleted automatically yet:
-- retention_report() only counts what is past its period, so the
-- owner can review before a purge job is approved.

create table private.retention_rules (
  data_class text primary key,
  keep_for interval not null,
  starts_from text not null,
  action text not null,
  status text not null default 'draft',
  constraint retention_rules_action_values
    check (action in ('delete', 'review')),
  constraint retention_rules_status_values
    check (status in ('draft', 'approved')),
  constraint retention_rules_positive check (keep_for > interval '0')
);

-- Must match src/lib/legal/retention.ts (the privacy notice).
insert into private.retention_rules
  (data_class, keep_for, starts_from, action)
values
  ('failed_uploads', interval '30 days', 'upload_started', 'delete'),
  ('notifications', interval '1 year', 'created', 'delete'),
  ('closed_applications', interval '5 years', 'application_closed',
    'review'),
  ('inactive_accounts', interval '2 years', 'last_activity',
    'review'),
  ('audit_events', interval '7 years', 'event', 'review'),
  ('consent_records', interval '7 years', 'withdrawn', 'review');

revoke all on private.retention_rules from public, anon, authenticated;

-- Read-only count of records past their period. Service role only.
create or replace function public.retention_report()
returns table (data_class text, keep_for interval, action text,
  status text, due bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select r.data_class, r.keep_for, r.action, r.status,
    case r.data_class
      when 'failed_uploads' then (
        select count(*) from public.credential_files f
        where f.upload_state <> 'uploaded'
          and f.initiated_at < now() - r.keep_for)
      when 'notifications' then (
        select count(*) from public.notifications n
        where n.created_at < now() - r.keep_for)
      when 'closed_applications' then (
        select count(*) from public.applications a
        where a.status in ('withdrawn', 'rejected')
          and a.updated_at < now() - r.keep_for)
      when 'inactive_accounts' then (
        select count(*) from public.profiles p
        where p.updated_at < now() - r.keep_for
          and not exists (
            select 1 from public.applications a
            where a.worker_id = p.id
              and a.updated_at >= now() - r.keep_for))
      when 'audit_events' then (
        select count(*) from public.audit_events e
        where e.occurred_at < now() - r.keep_for)
      when 'consent_records' then (
        select count(*) from public.consent_records c
        where c.withdrawn_at < now() - r.keep_for)
    end
  from private.retention_rules r
  order by r.data_class;
$$;

revoke all on function public.retention_report()
  from public, anon, authenticated;
grant execute on function public.retention_report() to service_role;
