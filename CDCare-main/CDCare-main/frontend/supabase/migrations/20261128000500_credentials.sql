-- Credentials: the logical document per requirement, its file versions
-- and submissions. File processing state (upload_state, scan_state) and
-- review outcome are separate: a failed scan never rejects a credential.

create table public.credentials (
  id uuid primary key default gen_random_uuid(),
  application_requirement_id uuid not null unique
    references public.application_requirements (id) on delete cascade,
  application_id uuid not null
    references public.applications (id) on delete cascade,
  -- Denormalised owner, so RLS and storage paths need no joins.
  worker_id uuid not null references public.worker_profiles (user_id),
  current_file_id uuid,
  review_outcome text not null default 'not_submitted',
  worker_reason text,
  verified_at timestamptz,
  expires_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint credentials_outcome_values check (review_outcome in (
    'not_submitted', 'pending_review', 'verified', 'rejected',
    'resubmission_requested', 'expired')),
  constraint credentials_reason_needed check (
    review_outcome not in ('rejected', 'resubmission_requested')
    or nullif(btrim(worker_reason), '') is not null),
  constraint credentials_verified_at check (
    review_outcome not in ('verified', 'expired')
    or verified_at is not null)
);

create index credentials_worker on public.credentials (worker_id);
create index credentials_application on public.credentials (application_id);
create index credentials_pending on public.credentials (review_outcome)
  where review_outcome = 'pending_review';

create trigger credentials_updated_at
  before update on public.credentials
  for each row execute function private.set_updated_at();
create trigger credentials_version
  before update on public.credentials
  for each row execute function private.bump_version();

-- The credential must belong to the same application and worker as its
-- requirement.
create or replace function private.guard_credential()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  app record;
begin
  select a.id, a.worker_id into app
  from public.application_requirements ar
  join public.applications a on a.id = ar.application_id
  where ar.id = new.application_requirement_id;

  if app.id is distinct from new.application_id
     or app.worker_id is distinct from new.worker_id then
    raise exception 'credential does not match its requirement'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger credentials_guard
  before insert or update on public.credentials
  for each row execute function private.guard_credential();

create table public.credential_files (
  id uuid primary key default gen_random_uuid(),
  credential_id uuid not null
    references public.credentials (id) on delete cascade,
  version_no integer not null,
  storage_path text not null unique,
  original_name text not null,
  mime text not null,
  size_bytes integer not null,
  sha256 char(64),
  upload_state text not null default 'initiated',
  scan_state text not null default 'not_scanned',
  scan_attempts smallint not null default 0,
  uploaded_by uuid not null references public.profiles (id),
  idempotency_key text not null,
  initiated_at timestamptz not null default now(),
  completed_at timestamptz,
  superseded_at timestamptz,
  constraint credential_files_unique_version
    unique (credential_id, version_no),
  constraint credential_files_unique_key
    unique (uploaded_by, idempotency_key),
  constraint credential_files_upload_values check (upload_state in (
    'initiated', 'uploaded', 'failed', 'expired')),
  constraint credential_files_scan_values check (scan_state in (
    'not_scanned', 'pending', 'clean', 'infected', 'error')),
  -- Only uploaded bytes can be scanned.
  constraint credential_files_scan_needs_upload check (
    upload_state = 'uploaded' or scan_state = 'not_scanned'),
  constraint credential_files_completed check (
    upload_state = 'initiated' or completed_at is not null),
  constraint credential_files_size check (size_bytes > 0),
  constraint credential_files_sha check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint credential_files_version_positive check (version_no > 0),
  constraint credential_files_scan_attempts check (scan_attempts >= 0),
  constraint credential_files_name_len
    check (char_length(original_name) between 1 and 255)
);

create index credential_files_latest
  on public.credential_files (credential_id, version_no desc);
create index credential_files_scan_pending
  on public.credential_files (scan_state) where scan_state = 'pending';

alter table public.credentials
  add constraint credentials_current_file_fk
  foreign key (current_file_id) references public.credential_files (id);

-- Path must be {worker_id}/{credential_id}/{file_id}; type and size must
-- fit the document type's allow-list.
create or replace function private.guard_credential_file()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  cred record;
begin
  select c.worker_id, dt.allowed_mime, dt.max_bytes into cred
  from public.credentials c
  join public.application_requirements ar
    on ar.id = c.application_requirement_id
  join public.document_types dt on dt.code = ar.document_type
  where c.id = new.credential_id;

  if new.storage_path <> cred.worker_id || '/' || new.credential_id
       || '/' || new.id then
    raise exception 'storage path does not match credential'
      using errcode = 'check_violation';
  end if;
  if not new.mime = any (cred.allowed_mime) then
    raise exception 'file type % not allowed', new.mime
      using errcode = 'check_violation';
  end if;
  if new.size_bytes > cred.max_bytes then
    raise exception 'file is larger than % bytes', cred.max_bytes
      using errcode = 'check_violation';
  end if;

  if tg_op = 'UPDATE' and (
       new.credential_id <> old.credential_id
       or new.version_no <> old.version_no
       or new.storage_path <> old.storage_path
       or new.uploaded_by <> old.uploaded_by) then
    raise exception 'file identity cannot change'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger credential_files_guard
  before insert or update on public.credential_files
  for each row execute function private.guard_credential_file();

-- One row per "send to Ops" action: what exactly was sent, and retry
-- safety through the idempotency key.
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.applications (id) on delete cascade,
  kind text not null,
  file_ids uuid[] not null default '{}',
  submitted_by uuid not null references public.profiles (id),
  idempotency_key text not null,
  submitted_at timestamptz not null default now(),
  constraint submissions_kind_values
    check (kind in ('intake', 'credentials', 'resubmission')),
  constraint submissions_unique_key
    unique (application_id, idempotency_key)
);

create trigger submissions_append_only
  before update or delete on public.submissions
  for each row execute function private.forbid_change();
