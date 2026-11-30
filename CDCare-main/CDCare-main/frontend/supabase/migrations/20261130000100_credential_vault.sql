-- Credential vault (session 5): private uploads, file versions and the
-- credentials submit. docs/05-status-transitions.md sections 1b, 2, 3.
--
-- Upload flow:
--   1. vault_initiate_upload: owner, item open, type and size allowed.
--      Creates the credential (first time) and a credential_files row
--      in 'initiated'. The app server then signs a one-time upload URL
--      for exactly that storage path.
--   2. The browser uploads the bytes straight to Storage. The storage
--      insert policy only accepts a path that has a fresh 'initiated'
--      row owned by the caller. There is no update or delete policy, so
--      an object can never be replaced after it is written.
--   3. vault_complete_upload: the app server has read the object back,
--      checked its leading bytes and hashed it. This function checks
--      the object exists and that Storage's own size and type match the
--      declared ones, then marks the file 'uploaded', scan 'pending',
--      and makes it the credential's current file. Any mismatch marks
--      the file 'failed' and returns that state (no exception, so the
--      failure is recorded).
--
-- File state and review outcome stay separate: nothing here changes
-- credentials.review_outcome except credentials_submit, which moves the
-- submitted items to 'pending_review'.
--
-- Errors use the CD4xx SQLSTATEs from 20261129000100_intake_workflow.

-- Columns --------------------------------------------------------------------

alter table public.credential_files
  add column failure_reason text,
  add constraint credential_files_failure_values check (
    failure_reason is null or failure_reason in (
      'object_missing', 'size_mismatch', 'type_mismatch', 'too_large',
      'content_mismatch', 'item_closed', 'expired')),
  add constraint credential_files_failure_state check (
    (upload_state in ('failed', 'expired')) = (failure_reason is not null));

-- Limits ---------------------------------------------------------------------
-- Initiated uploads expire after 15 minutes. A credential keeps at most
-- 20 versions and 3 uploads in flight, so one account cannot fill the
-- bucket.

create or replace function private.vault_limits()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'upload_window_minutes', 15,
    'max_versions', 20,
    'max_in_flight', 3);
$$;

-- Item open --------------------------------------------------------------
-- Can this checklist item take a new file right now? Mirrors itemOpen()
-- in src/server/credentials/item-status.ts.
--   intake stage: intake items, while draft or action_required.
--   credentials stage: credentials items, any outcome while draft;
--   while action_required only items sent back (resubmission requested,
--   rejected) or expired.

create or replace function private.vault_item_open(
  p_app public.applications, p_item_stage text, p_outcome text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_app.stage = p_item_stage
    and p_app.status in ('draft', 'action_required')
    and (
      p_app.stage = 'intake'
      or p_app.status = 'draft'
      or coalesce(p_outcome, 'not_submitted') in (
        'resubmission_requested', 'rejected', 'expired')
    );
$$;

-- Marks stale initiated uploads expired. Called by initiate and
-- complete for one credential, and by a scheduled job (service role)
-- for all of them.
create or replace function private.vault_expire_stale(
  p_credential_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.credential_files f
  set upload_state = 'expired', failure_reason = 'expired',
    completed_at = now()
  where f.upload_state = 'initiated'
    and f.initiated_at < now() - make_interval(
      mins => (private.vault_limits() ->> 'upload_window_minutes')::int)
    and (p_credential_id is null or f.credential_id = p_credential_id);
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Initiate -------------------------------------------------------------------
-- Returns { file_id, storage_path, version_no, upload_state, replayed }.
-- A repeated idempotency key for the same item returns the first row.

create or replace function public.vault_initiate_upload(
  p_requirement_id uuid, p_file_name text, p_mime text,
  p_size_bytes integer, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  req record;
  app public.applications;
  cred public.credentials;
  prior public.credential_files;
  v_file uuid := gen_random_uuid();
  v_version integer;
  v_name text := btrim(coalesce(p_file_name, ''));
  in_flight integer;
begin
  if char_length(coalesce(p_idempotency_key, '')) not between 8 and 128
  then
    perform private.fail('CD400', 'invalid_idempotency_key');
  end if;

  select ar.id, ar.application_id, ar.stage, ar.document_type,
    dt.allowed_mime, dt.max_bytes
  into req
  from public.application_requirements ar
  join public.document_types dt on dt.code = ar.document_type
  where ar.id = p_requirement_id;
  if req.id is null then
    perform private.fail('CD404', 'not_found');
  end if;
  -- Locks the application, so a submit cannot run in between.
  app := private.lock_own_application(uid, req.application_id);

  select * into prior from public.credential_files f
  where f.uploaded_by = uid and f.idempotency_key = p_idempotency_key;
  if prior.id is not null then
    if not exists (
      select 1 from public.credentials c
      where c.id = prior.credential_id
        and c.application_requirement_id = req.id
    ) then
      perform private.fail('CD409', 'idempotency_key_reused');
    end if;
    return jsonb_build_object('file_id', prior.id,
      'storage_path', prior.storage_path,
      'version_no', prior.version_no,
      'upload_state', prior.upload_state, 'replayed', true);
  end if;

  if v_name = '' or char_length(v_name) > 255
     or v_name ~ '[/\\[:cntrl:]]' then
    perform private.fail('CD400', 'invalid_file_name');
  end if;
  if p_mime is null or not p_mime = any (req.allowed_mime) then
    perform private.fail('CD400', 'type_not_allowed');
  end if;
  if p_size_bytes is null or p_size_bytes < 1
     or p_size_bytes > req.max_bytes then
    perform private.fail('CD400', 'size_not_allowed',
      req.max_bytes::text);
  end if;

  insert into public.credentials (application_requirement_id,
    application_id, worker_id)
  values (req.id, app.id, uid)
  on conflict (application_requirement_id) do nothing;
  select * into cred from public.credentials c
  where c.application_requirement_id = req.id
  for update;

  if not private.vault_item_open(app, req.stage, cred.review_outcome)
  then
    perform private.fail('CD409', 'item_closed', app.status);
  end if;

  perform private.vault_expire_stale(cred.id);
  select count(*) into in_flight from public.credential_files f
  where f.credential_id = cred.id and f.upload_state = 'initiated';
  if in_flight >= (private.vault_limits() ->> 'max_in_flight')::int then
    perform private.fail('CD409', 'too_many_uploads');
  end if;

  select coalesce(max(f.version_no), 0) + 1 into v_version
  from public.credential_files f where f.credential_id = cred.id;
  if v_version > (private.vault_limits() ->> 'max_versions')::int then
    perform private.fail('CD409', 'version_limit');
  end if;

  insert into public.credential_files (id, credential_id, version_no,
    storage_path, original_name, mime, size_bytes, uploaded_by,
    idempotency_key)
  values (v_file, cred.id, v_version,
    uid || '/' || cred.id || '/' || v_file,
    v_name, p_mime, p_size_bytes, uid, p_idempotency_key);

  -- Ids, type and size only. The file name can hold personal data.
  perform private.audit(uid, 'worker', 'file.upload_initiated',
    'credential_file', v_file, jsonb_build_object(
      'credential_id', cred.id, 'application_id', app.id,
      'document_type', req.document_type, 'version_no', v_version,
      'mime', p_mime, 'size_bytes', p_size_bytes));

  return jsonb_build_object('file_id', v_file,
    'storage_path', uid || '/' || cred.id || '/' || v_file,
    'version_no', v_version, 'upload_state', 'initiated',
    'replayed', false);
end;
$$;

-- Complete -------------------------------------------------------------------
-- p_sha256 and p_sniffed_mime come from the app server, which read the
-- object back. A direct RPC caller could send made-up values, but only
-- for their own file, which stays 'pending' scan and hidden from
-- reviewers until a scanner marks it clean (OD-08).
--
-- Returns { file_id, version_no, upload_state, scan_state,
-- failure_reason, replayed }. Repeating a finished complete returns the
-- stored result.

create or replace function public.vault_complete_upload(
  p_file_id uuid, p_sha256 text, p_sniffed_mime text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  f public.credential_files;
  cred public.credentials;
  app public.applications;
  item_stage text;
  max_bytes integer;
  obj record;
  failure text;
  prev_file uuid;
begin
  select * into f from public.credential_files cf where cf.id = p_file_id;
  if f.id is null or f.uploaded_by <> uid then
    perform private.fail('CD404', 'not_found');
  end if;
  select * into cred from public.credentials c
  where c.id = f.credential_id;
  app := private.lock_own_application(uid, cred.application_id);
  -- Re-read under the application lock.
  select * into f from public.credential_files cf where cf.id = p_file_id
  for update;

  if f.upload_state <> 'initiated' then
    return jsonb_build_object('file_id', f.id,
      'version_no', f.version_no, 'upload_state', f.upload_state,
      'scan_state', f.scan_state, 'failure_reason', f.failure_reason,
      'replayed', true);
  end if;

  select ar.stage, dt.max_bytes into item_stage, max_bytes
  from public.application_requirements ar
  join public.document_types dt on dt.code = ar.document_type
  where ar.id = cred.application_requirement_id;

  select o.id, (o.metadata ->> 'size')::bigint as size,
    o.metadata ->> 'mimetype' as mime
  into obj
  from storage.objects o
  where o.bucket_id = 'credentials' and o.name = f.storage_path;

  failure := case
    when f.initiated_at < now() - make_interval(
      mins => (private.vault_limits() ->> 'upload_window_minutes')::int)
      then 'expired'
    when not private.vault_item_open(app, item_stage,
      cred.review_outcome) then 'item_closed'
    when obj.id is null then 'object_missing'
    when obj.size is distinct from f.size_bytes then 'size_mismatch'
    when obj.size > max_bytes then 'too_large'
    when obj.mime is distinct from f.mime then 'type_mismatch'
    when p_sniffed_mime is distinct from f.mime
      or coalesce(p_sha256, '') !~ '^[0-9a-f]{64}$'
      then 'content_mismatch'
  end;

  if failure is not null then
    update public.credential_files cf
    set upload_state = case failure when 'expired' then 'expired'
        else 'failed' end,
      failure_reason = failure, completed_at = now()
    where cf.id = f.id
    returning * into f;
    perform private.audit(uid, 'worker', 'file.upload_failed',
      'credential_file', f.id, jsonb_build_object(
        'credential_id', cred.id, 'reason', failure));
    return jsonb_build_object('file_id', f.id,
      'version_no', f.version_no, 'upload_state', f.upload_state,
      'scan_state', f.scan_state, 'failure_reason', failure,
      'replayed', false);
  end if;

  -- Until a scanner exists (OD-08) files wait in 'pending'; reviewers
  -- cannot open them.
  update public.credential_files cf
  set upload_state = 'uploaded', scan_state = 'pending',
    sha256 = p_sha256, completed_at = now()
  where cf.id = f.id
  returning * into f;

  prev_file := cred.current_file_id;
  if prev_file is not null then
    update public.credential_files cf set superseded_at = now()
    where cf.id = prev_file and cf.superseded_at is null;
  end if;
  update public.credentials c set current_file_id = f.id
  where c.id = cred.id;

  perform private.audit(uid, 'worker', 'file.uploaded',
    'credential_file', f.id, jsonb_build_object(
      'credential_id', cred.id, 'application_id', app.id,
      'version_no', f.version_no, 'superseded_file_id', prev_file));

  return jsonb_build_object('file_id', f.id,
    'version_no', f.version_no, 'upload_state', f.upload_state,
    'scan_state', f.scan_state, 'failure_reason', null,
    'replayed', false);
end;
$$;

-- File access ----------------------------------------------------------------
-- The owner's own file, for a short signed URL. Writes the audit event
-- before the app server signs. Staff access (assigned reviewer, admin
-- with file permission, scan clean) arrives with the review slice.

create or replace function public.vault_file_access(p_file_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  f record;
begin
  select cf.id, cf.storage_path, cf.upload_state, cf.scan_state,
    c.worker_id, c.id as credential_id
  into f
  from public.credential_files cf
  join public.credentials c on c.id = cf.credential_id
  where cf.id = p_file_id;
  if f.id is null or f.worker_id <> uid then
    perform private.fail('CD404', 'not_found');
  end if;
  if f.upload_state <> 'uploaded' then
    perform private.fail('CD409', 'file_not_uploaded');
  end if;
  if f.scan_state = 'infected' then
    perform private.fail('CD409', 'file_quarantined');
  end if;

  perform private.audit(uid, 'worker', 'file.signed_url_issued',
    'credential_file', f.id,
    jsonb_build_object('credential_id', f.credential_id));
  return f.storage_path;
end;
$$;

-- Submit credentials ---------------------------------------------------------
-- draft: every required credentials item needs a current uploaded file
--   whose scan is pending or clean. All items with a file are sent.
-- action_required: only items sent back (resubmission requested,
--   rejected) or expired are sent, and each needs a new file since the
--   last decision on it. Items already under review or verified stay as
--   they are.
-- Idempotent per application and key.

create or replace function public.credentials_submit(
  p_app_id uuid, p_expected_version integer, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  app public.applications;
  prior public.submissions;
  missing text[];
  cred_ids uuid[];
  files uuid[];
  sub_id uuid;
  v_case uuid;
  new_version integer;
begin
  if char_length(coalesce(p_idempotency_key, '')) not between 8 and 128
  then
    perform private.fail('CD400', 'invalid_idempotency_key');
  end if;
  app := private.lock_own_application(uid, p_app_id);

  select * into prior from public.submissions s
  where s.application_id = app.id
    and s.idempotency_key = p_idempotency_key;
  if prior.id is not null then
    if prior.kind = 'intake' then
      perform private.fail('CD409', 'idempotency_key_reused');
    end if;
    return jsonb_build_object('submission_id', prior.id,
      'version', app.version, 'replayed', true);
  end if;

  if app.stage <> 'credentials'
     or app.status not in ('draft', 'action_required') then
    perform private.fail('CD409', 'invalid_state', app.status);
  end if;
  perform private.check_version(app, p_expected_version);

  -- Items in scope, with their current file and the file the last
  -- decision looked at. One pass gives what is missing and what to send.
  with scope as (
    select ar.document_type, ar.is_required, ar.sort_order,
      c.id as credential_id, f.id as file_id,
      (f.id is not null
        and f.upload_state = 'uploaded'
        and f.scan_state in ('pending', 'clean')) as file_ready,
      (select d.credential_file_id from public.review_decisions d
       where d.credential_id = c.id
       order by d.decided_at desc limit 1) as decided_file_id
    from public.application_requirements ar
    left join public.credentials c
      on c.application_requirement_id = ar.id
    left join public.credential_files f on f.id = c.current_file_id
    where ar.application_id = app.id
      and ar.stage = 'credentials'
      and (app.status = 'draft'
        or c.review_outcome in ('resubmission_requested', 'rejected',
          'expired'))
  )
  select
    coalesce(array_agg(s.document_type order by s.sort_order) filter (
      where (app.status = 'action_required' or s.is_required)
        and (not s.file_ready
          or s.file_id is not distinct from s.decided_file_id)), '{}'),
    coalesce(array_agg(s.credential_id) filter (
      where s.file_ready), '{}'),
    coalesce(array_agg(s.file_id) filter (where s.file_ready), '{}')
  into missing, cred_ids, files
  from scope s;
  if cardinality(missing) > 0 then
    perform private.fail('CD409', 'missing_required_items',
      array_to_string(missing, ','));
  end if;

  if cardinality(files) = 0 then
    perform private.fail('CD409', 'nothing_to_submit');
  end if;

  insert into public.submissions (application_id, kind, file_ids,
    submitted_by, idempotency_key)
  values (app.id,
    case app.status when 'draft' then 'credentials'
      else 'resubmission' end,
    files, uid, p_idempotency_key)
  returning id into sub_id;

  update public.credentials c
  set review_outcome = 'pending_review', worker_reason = null
  where c.id = any (cred_ids);

  update public.applications a
  set status = 'submitted', submitted_at = now()
  where a.id = app.id
  returning a.version into new_version;

  update public.review_cases rc set status = 'open'
  where rc.application_id = app.id and rc.case_kind = 'credentials'
    and rc.status = 'waiting_on_worker'
  returning rc.id into v_case;
  if v_case is null then
    insert into public.review_cases (application_id, case_kind)
    values (app.id, 'credentials')
    returning id into v_case;
  end if;

  perform private.audit(uid, 'worker', 'application.submitted',
    'application', app.id, jsonb_build_object('stage', 'credentials',
      'from_status', app.status, 'submission_id', sub_id,
      'case_id', v_case, 'file_count', cardinality(files)));
  perform private.queue_notification(uid, 'credentials.submitted',
    jsonb_build_object('application_id', app.id),
    'credentials.submitted:' || sub_id);

  return jsonb_build_object('submission_id', sub_id,
    'version', new_version, 'replayed', false);
end;
$$;

-- Storage policies -------------------------------------------------------
-- Replace the broad owner read policy: owners read only their own
-- registered, not-quarantined files. Inserts are allowed only at a path
-- the server registered in the last 15 minutes. No update or delete
-- policy, so an object cannot be replaced or removed by a user.

create or replace function private.vault_can_read_object(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.credential_files f
    join public.credentials c on c.id = f.credential_id
    where f.storage_path = p_name
      and c.worker_id = (select auth.uid())
      and f.upload_state in ('initiated', 'uploaded')
      and f.scan_state <> 'infected'
  );
$$;

create or replace function private.vault_can_write_object(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.credential_files f
    where f.storage_path = p_name
      and f.uploaded_by = (select auth.uid())
      and f.upload_state = 'initiated'
      and f.initiated_at > now() - make_interval(
        mins => (private.vault_limits() ->> 'upload_window_minutes')::int)
  );
$$;

drop policy if exists credentials_owner_read on storage.objects;

create policy credentials_owner_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'credentials'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.vault_can_read_object(name)
  );

create policy credentials_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'credentials'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.vault_can_write_object(name)
  );

-- Privileges -----------------------------------------------------------------

revoke all on function private.vault_limits(),
  private.vault_item_open(public.applications, text, text),
  private.vault_expire_stale(uuid),
  private.vault_can_read_object(text),
  private.vault_can_write_object(text)
  from public, anon;
revoke all on function private.vault_limits(),
  private.vault_item_open(public.applications, text, text),
  private.vault_expire_stale(uuid)
  from authenticated;
-- Storage policies run as the caller, so these two stay callable.
grant execute on function private.vault_can_read_object(text),
  private.vault_can_write_object(text)
  to authenticated;
grant execute on function private.vault_limits(),
  private.vault_item_open(public.applications, text, text),
  private.vault_expire_stale(uuid),
  private.vault_can_read_object(text),
  private.vault_can_write_object(text)
  to service_role;

revoke all on function
  public.vault_initiate_upload(uuid, text, text, integer, text),
  public.vault_complete_upload(uuid, text, text),
  public.vault_file_access(uuid),
  public.credentials_submit(uuid, integer, text)
  from public, anon;
grant execute on function
  public.vault_initiate_upload(uuid, text, text, integer, text),
  public.vault_complete_upload(uuid, text, text),
  public.vault_file_access(uuid),
  public.credentials_submit(uuid, integer, text)
  to authenticated;
