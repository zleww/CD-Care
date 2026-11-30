-- Ops credential review (session 6). docs/05-status-transitions.md
-- sections 1b, 2, 3 and 5; docs/09-credential-review.md.
--
-- 1. Trusted upload complete (OD-26). The app server reads the object
--    back, checks its leading bytes and hashes it, then calls
--    vault_complete_upload with the service role. Signed-in users can
--    no longer call it, so nobody can record their own hash or type.
-- 2. Scan results. scan_record_result is the entry point for the
--    scanner (OD-08), service role only. It re-checks the hash.
-- 3. Staff file access. review_file_access checks assignment (or ops
--    admin with the file permission) and a clean scan, writes the audit
--    event and returns the path. The app server signs a 60 second URL
--    with the service role. Staff have no storage policy of their own.
-- 4. Review: assign, start review, and one decision per credential on
--    the exact file version. When no item is left pending the
--    application moves to verified or action_required in the same
--    transaction. Decision, outcome, audit event and outbox row commit
--    together. Verification expiry comes from the checklist rules.
-- 5. Expiry job: verified credentials past expires_at become expired.
-- 6. Escalation file access (OD-32): an ops admin with the file
--    permission gets a time-limited grant for one live case, with a
--    recorded reason. There is no global admin file access.
-- 7. Whole-application rejection (OD-29): ops admins only, with a
--    reason code, a worker reason and an audit entry.
-- 8. Reconsideration: the worker may ask once per rejection; an ops
--    admin upholds it or reopens the review.
--
-- Errors use the CD4xx SQLSTATEs from 20261129000100_intake_workflow.

-- Rules ----------------------------------------------------------------------
-- max_validity_months caps every verification, also for documents
-- without a printed expiry or validity rule (OD-30). Dates are
-- Philippine calendar days. escalation_minutes is how long an ops
-- admin's case-scoped file grant lasts (OD-32, OD-33).
-- reconsideration_days is how long after a whole-application rejection
-- the worker may ask for reconsideration (OD-29, OD-34).

create or replace function private.review_limits()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'max_validity_months', 24,
    'time_zone', 'Asia/Manila',
    'max_scan_attempts', 3,
    'max_reason_chars', 1000,
    'max_note_chars', 2000,
    'escalation_minutes', 60,
    'reconsideration_days', 30);
$$;

-- When a verification ends (exclusive), from the checklist rule and
-- the dates the reviewer read on the document:
--   printed expiry date D  -> start of D + 1
--   validity N months from issue date I -> start of I + N months
--   cap: start of today + max_validity_months
-- The earliest wins. An item with a validity rule needs the issue
-- date. Mirrors credentialExpiry() in src/server/reviews/expiry.ts.

create or replace function private.credential_expiry(
  p_validity_months integer, p_issued_on date, p_expires_on date,
  p_now timestamptz default now())
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  tz text := private.review_limits() ->> 'time_zone';
  cap integer := (private.review_limits() ->> 'max_validity_months')::int;
  today date := (p_now at time zone tz)::date;
  v timestamptz;
begin
  if p_issued_on is not null and p_issued_on > today then
    perform private.fail('CD400', 'issued_in_future');
  end if;
  if p_issued_on is not null and p_expires_on is not null
     and p_expires_on < p_issued_on then
    perform private.fail('CD400', 'invalid_dates');
  end if;
  if p_validity_months is not null and p_issued_on is null then
    perform private.fail('CD400', 'issue_date_required');
  end if;

  v := least(
    case when p_expires_on is not null
      then (p_expires_on + 1)::timestamp at time zone tz end,
    case when p_validity_months is not null
      then (p_issued_on + make_interval(months => p_validity_months))
        ::date::timestamp at time zone tz end,
    (today + make_interval(months => cap))::date::timestamp
      at time zone tz);

  if v <= p_now then
    perform private.fail('CD409', 'document_expired');
  end if;
  return v;
end;
$$;

-- Verification level and expiry of one application (OD-07):
--   2: every required credentials item verified
--   1: every required level-1 item verified
--   0: otherwise
-- Expiry is the earliest expires_at of the items that count.

create or replace function private.refresh_verification(p_app_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  lvl smallint;
  exp timestamptz;
begin
  select
    count(*) > 0 and bool_and(c.review_outcome = 'verified') as l2,
    count(*) filter (where ar.level = 1) > 0
      and coalesce(bool_and(c.review_outcome = 'verified')
        filter (where ar.level = 1), false) as l1,
    min(c.expires_at) as exp2,
    min(c.expires_at) filter (where ar.level = 1) as exp1
  into r
  from public.application_requirements ar
  left join public.credentials c on c.application_requirement_id = ar.id
  where ar.application_id = p_app_id
    and ar.stage = 'credentials'
    and ar.is_required;

  lvl := case when r.l2 then 2 when r.l1 then 1 else 0 end;
  exp := case lvl when 2 then r.exp2 when 1 then r.exp1 end;

  update public.applications a
  set verification_level = lvl, verification_expires_at = exp
  where a.id = p_app_id
    and (a.verification_level, a.verification_expires_at)
      is distinct from (lvl, exp);
end;
$$;

-- 1. Trusted complete (OD-26) ---------------------------------------------
-- Same checks as before; the caller is now the app server (service
-- role) acting for p_actor, after it checked the session and read the
-- bytes. p_sha256 and p_sniffed_mime are therefore the server's own.

drop function public.vault_complete_upload(uuid, text, text);

create or replace function public.vault_complete_upload(
  p_actor uuid, p_file_id uuid, p_sha256 text, p_sniffed_mime text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.credential_files;
  cred public.credentials;
  app public.applications;
  item_stage text;
  max_bytes integer;
  obj record;
  failure text;
  prev_file uuid;
begin
  if p_actor is null or not exists (
    select 1 from public.profiles p
    where p.id = p_actor and p.status = 'active'
  ) then
    perform private.fail('CD404', 'not_found');
  end if;

  select * into f from public.credential_files cf where cf.id = p_file_id;
  if f.id is null or f.uploaded_by <> p_actor then
    perform private.fail('CD404', 'not_found');
  end if;
  select * into cred from public.credentials c
  where c.id = f.credential_id;
  app := private.lock_own_application(p_actor, cred.application_id);
  -- Re-read under the application lock.
  select * into f from public.credential_files cf where cf.id = p_file_id
  for update;
  select * into cred from public.credentials c
  where c.id = f.credential_id;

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
    perform private.audit(p_actor, 'worker', 'file.upload_failed',
      'credential_file', f.id, jsonb_build_object(
        'credential_id', cred.id, 'reason', failure));
    return jsonb_build_object('file_id', f.id,
      'version_no', f.version_no, 'upload_state', f.upload_state,
      'scan_state', f.scan_state, 'failure_reason', failure,
      'replayed', false);
  end if;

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

  perform private.audit(p_actor, 'worker', 'file.uploaded',
    'credential_file', f.id, jsonb_build_object(
      'credential_id', cred.id, 'application_id', app.id,
      'version_no', f.version_no, 'superseded_file_id', prev_file));

  return jsonb_build_object('file_id', f.id,
    'version_no', f.version_no, 'upload_state', f.upload_state,
    'scan_state', f.scan_state, 'failure_reason', null,
    'replayed', false);
end;
$$;

-- 2. Scan results -----------------------------------------------------------
-- pending -> clean | infected; pending -> error -> pending (retry) until
-- max_scan_attempts, then error stays for Ops. A hash that differs from
-- the one stored at complete is an error that is not retried. The
-- review outcome is never touched here.

create or replace function public.scan_record_result(
  p_file_id uuid, p_result text, p_sha256 text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.credential_files;
  max_attempts integer :=
    (private.review_limits() ->> 'max_scan_attempts')::int;
  next_state text;
  reason text;
  worker uuid;
begin
  if p_result not in ('clean', 'infected', 'error') then
    perform private.fail('CD400', 'invalid_scan_result');
  end if;
  select * into f from public.credential_files cf
  where cf.id = p_file_id
  for update;
  if f.id is null then
    perform private.fail('CD404', 'not_found');
  end if;
  if f.upload_state <> 'uploaded' then
    perform private.fail('CD409', 'file_not_uploaded');
  end if;
  if f.scan_state not in ('pending', 'error') then
    return jsonb_build_object('file_id', f.id,
      'scan_state', f.scan_state, 'replayed', true);
  end if;

  if p_result <> 'error' and p_sha256 is distinct from f.sha256 then
    next_state := 'error';
    reason := 'hash_mismatch';
    f.scan_attempts := max_attempts;
  elsif p_result = 'error' then
    f.scan_attempts := f.scan_attempts + 1;
    next_state := case when f.scan_attempts >= max_attempts
      then 'error' else 'pending' end;
    reason := 'scanner_error';
  else
    next_state := p_result;
  end if;

  update public.credential_files cf
  set scan_state = next_state,
    scan_attempts = least(f.scan_attempts, 32767)
  where cf.id = f.id;

  perform private.audit(null, 'system', 'file.scanned',
    'credential_file', f.id, jsonb_build_object(
      'result', p_result, 'scan_state', next_state, 'reason', reason));

  if next_state = 'infected' then
    select c.worker_id into worker from public.credentials c
    where c.id = f.credential_id;
    perform private.queue_notification(worker, 'file.not_accepted',
      jsonb_build_object('credential_id', f.credential_id),
      'file.not_accepted:' || f.id);
  end if;

  return jsonb_build_object('file_id', f.id, 'scan_state', next_state,
    'replayed', false);
end;
$$;

-- 3. Staff file access ------------------------------------------------------
-- Assigned reviewer of a live case, or an ops admin with the file
-- permission and a live escalation grant for that case (OD-32, see
-- section 6). Only uploaded files with a clean scan. Writes the audit
-- event before the app server signs the link.

create or replace function public.review_file_access(p_file_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  f record;
  v_grant uuid;
begin
  select cf.id, cf.storage_path, cf.upload_state, cf.scan_state,
    c.id as credential_id, c.application_id
  into f
  from public.credential_files cf
  join public.credentials c on c.id = cf.credential_id
  where cf.id = p_file_id;
  if f.id is null then
    perform private.fail('CD404', 'not_found');
  end if;

  -- Assigned reviewer: own case. Ops admin: only with the file
  -- permission and a live, time-limited grant for this case (OD-32).
  -- The reviewer role is required too, so an assignment kept after
  -- the role was revoked does not open files.
  if private.is_assigned_application(f.application_id)
     and private.has_ops_role(array['ops_reviewer']) then
    v_grant := null;
  elsif private.is_ops_admin() then
    if not private.has_applicant_file_access() then
      perform private.fail('CD403', 'file_permission_required');
    end if;
    v_grant := private.active_file_grant(f.application_id);
    if v_grant is null then
      perform private.fail('CD403', 'escalation_required');
    end if;
  else
    perform private.fail('CD404', 'not_found');
  end if;

  if f.upload_state <> 'uploaded' then
    perform private.fail('CD409', 'file_not_uploaded');
  end if;
  if f.scan_state <> 'clean' then
    perform private.fail('CD409', 'scan_not_clean', f.scan_state);
  end if;

  perform private.audit(uid, private.staff_audit_role(),
    'file.staff_access', 'credential_file', f.id, jsonb_build_object(
      'credential_id', f.credential_id,
      'application_id', f.application_id, 'grant_id', v_grant));
  return f.storage_path;
end;
$$;

-- 4. Review -------------------------------------------------------------------

-- Assign (ops admin): sets the reviewer on the live credentials case.
-- The assignee must hold the ops_reviewer role; an ops admin is
-- assignable only when they hold it too (OD-32). Same reviewer again
-- is a no-op. Returns the case id.
create or replace function public.credentials_assign(
  p_app_id uuid, p_reviewer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  app public.applications;
  v_case uuid;
  current_reviewer uuid;
begin
  app := private.lock_reviewed_application(p_app_id);
  if not private.is_ops_admin() then
    perform private.fail('CD403', 'ops_admin_only');
  end if;

  select rc.id into v_case from public.review_cases rc
  where rc.application_id = app.id and rc.case_kind = 'credentials'
    and rc.status <> 'closed'
  for update;
  if v_case is null then
    perform private.fail('CD409', 'no_open_case');
  end if;

  select ra.reviewer_id into current_reviewer
  from public.review_assignments ra
  where ra.case_id = v_case and ra.unassigned_at is null;
  if current_reviewer = p_reviewer_id then
    return v_case;
  end if;

  if not exists (
    select 1 from public.memberships m
    join public.organizations o on o.id = m.org_id
    join public.profiles p on p.id = m.user_id
    where m.user_id = p_reviewer_id
      and m.role = 'ops_reviewer'
      and m.revoked_at is null
      and o.kind = 'cdcare_ops' and o.status = 'active'
      and p.status = 'active'
  ) then
    perform private.fail('CD400', 'invalid_reviewer');
  end if;

  update public.review_assignments ra set unassigned_at = now()
  where ra.case_id = v_case and ra.unassigned_at is null;
  insert into public.review_assignments (case_id, reviewer_id,
    assigned_by)
  values (v_case, p_reviewer_id, uid);

  perform private.audit(uid, 'ops_admin', 'case.assigned',
    'review_case', v_case, jsonb_build_object(
      'reviewer_id', p_reviewer_id,
      'previous_reviewer_id', current_reviewer));
  return v_case;
end;
$$;

create or replace function public.credentials_start_review(
  p_app_id uuid, p_expected_version integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  app public.applications;
  new_version integer;
begin
  app := private.lock_reviewed_application(p_app_id);
  if app.stage <> 'credentials' or app.status <> 'submitted' then
    perform private.fail('CD409', 'invalid_state', app.status);
  end if;
  perform private.check_version(app, p_expected_version);

  update public.applications a set status = 'in_review'
  where a.id = app.id
  returning a.version into new_version;

  perform private.audit(uid, private.staff_audit_role(),
    'credentials.review_started', 'application', app.id, '{}');
  return new_version;
end;
$$;

-- Decide one credential --------------------------------------------------
-- verify | reject | request_resubmission on the exact current file of
-- one checklist item (p_requirement_id).
-- p_expected_version is the credential's version, so two reviewers
-- deciding the same item cannot both win. verify needs a clean scan and
-- sets expires_at from private.credential_expiry(). reject and
-- request_resubmission need a worker reason; the internal note is
-- optional and never shown to the worker.
--
-- When no item of the application is left pending_review:
--   any item sent back, expired, or a required item not verified
--     -> application action_required, case waiting_on_worker
--   otherwise -> application verified, case closed
-- One notification for the worker, queued in the outbox.
--
-- Idempotent per reviewer and key; a replay returns the first result
-- even after the case closed.

create or replace function public.credentials_decide(
  p_app_id uuid, p_requirement_id uuid, p_file_id uuid,
  p_expected_version integer, p_decision text,
  p_worker_reason text, p_internal_note text,
  p_issued_on date, p_expires_on date, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  app public.applications;
  prior record;
  v_case uuid;
  v_cred uuid;
  cred public.credentials;
  item record;
  f public.credential_files;
  decision_id uuid;
  v_expires timestamptz;
  new_cred_version integer;
  new_app_version integer;
  new_status text;
  outcome text;
  reason text := nullif(btrim(p_worker_reason), '');
  note text := nullif(btrim(p_internal_note), '');
begin
  if char_length(coalesce(p_idempotency_key, '')) not between 8 and 128
  then
    perform private.fail('CD400', 'invalid_idempotency_key');
  end if;
  if p_decision is null
     or p_decision not in ('verify', 'reject', 'request_resubmission')
  then
    perform private.fail('CD400', 'invalid_decision');
  end if;
  if p_decision <> 'verify' and reason is null then
    perform private.fail('CD400', 'worker_reason_required');
  end if;
  if char_length(reason) > (private.review_limits()
       ->> 'max_reason_chars')::int
     or char_length(note) > (private.review_limits()
       ->> 'max_note_chars')::int then
    perform private.fail('CD400', 'text_too_long');
  end if;

  select c.id into v_cred from public.credentials c
  where c.application_requirement_id = p_requirement_id;

  -- Replay before the access check: the last decision can close the
  -- case and end the reviewer's access.
  select d.id, d.credential_id, rc.application_id into prior
  from public.review_decisions d
  join public.review_cases rc on rc.id = d.case_id
  where d.reviewer_id = uid and d.idempotency_key = p_idempotency_key;
  if prior.id is not null then
    if prior.application_id <> p_app_id
       or prior.credential_id is distinct from v_cred then
      perform private.fail('CD409', 'idempotency_key_reused');
    end if;
    select * into app from public.applications a where a.id = p_app_id;
    select * into cred from public.credentials c where c.id = v_cred;
    return jsonb_build_object('decision_id', prior.id,
      'credential_version', cred.version,
      'review_outcome', cred.review_outcome,
      'expires_at', cred.expires_at,
      'application_version', app.version,
      'application_status', app.status, 'replayed', true);
  end if;

  app := private.lock_reviewed_application(p_app_id);
  if app.stage <> 'credentials' or app.status <> 'in_review' then
    perform private.fail('CD409', 'invalid_state', app.status);
  end if;

  select rc.id into v_case from public.review_cases rc
  where rc.application_id = app.id and rc.case_kind = 'credentials'
    and rc.status = 'open'
  for update;
  if v_case is null then
    perform private.fail('CD409', 'no_open_case');
  end if;

  select * into cred from public.credentials c
  where c.id = v_cred and c.application_id = app.id
  for update;
  if cred.id is null then
    perform private.fail('CD404', 'not_found');
  end if;
  select ar.stage, ar.validity_months into item
  from public.application_requirements ar
  where ar.id = cred.application_requirement_id;
  if item.stage <> 'credentials' then
    perform private.fail('CD404', 'not_found');
  end if;

  if cred.version <> p_expected_version then
    perform private.fail('CD409', 'version_mismatch',
      cred.version::text);
  end if;
  if cred.review_outcome <> 'pending_review' then
    perform private.fail('CD409', 'item_not_pending',
      cred.review_outcome);
  end if;
  if p_file_id is distinct from cred.current_file_id then
    perform private.fail('CD409', 'file_changed');
  end if;
  select * into f from public.credential_files cf
  where cf.id = cred.current_file_id;
  if p_decision = 'verify' and f.scan_state <> 'clean' then
    perform private.fail('CD409', 'scan_not_clean', f.scan_state);
  end if;

  if p_decision = 'verify' then
    v_expires := private.credential_expiry(item.validity_months,
      p_issued_on, p_expires_on);
  end if;

  insert into public.review_decisions (case_id, credential_id,
    credential_file_id, decision, worker_reason, internal_note,
    reviewer_id, idempotency_key, expires_at)
  values (v_case, cred.id, f.id, p_decision,
    case when p_decision = 'verify' then null else reason end,
    note, uid, p_idempotency_key, v_expires)
  returning id into decision_id;

  outcome := case p_decision
    when 'verify' then 'verified'
    when 'reject' then 'rejected'
    else 'resubmission_requested' end;

  update public.credentials c
  set review_outcome = outcome,
    worker_reason = case when outcome = 'verified' then null
      else reason end,
    verified_at = case when outcome = 'verified' then now() end,
    expires_at = v_expires
  where c.id = cred.id
  returning c.version into new_cred_version;

  -- Ids and outcome only. Reason and note text stay in the decision.
  perform private.audit(uid, private.staff_audit_role(),
    'credential.' || outcome, 'credential', cred.id,
    jsonb_build_object('decision_id', decision_id, 'case_id', v_case,
      'file_id', f.id, 'application_id', app.id,
      'expires_at', v_expires));

  new_status := app.status;
  new_app_version := app.version;
  if not exists (
    select 1 from public.credentials c
    where c.application_id = app.id
      and c.review_outcome = 'pending_review'
  ) then
    if exists (
      select 1
      from public.application_requirements ar
      left join public.credentials c
        on c.application_requirement_id = ar.id
      where ar.application_id = app.id
        and ar.stage = 'credentials'
        and (c.review_outcome in ('resubmission_requested', 'rejected',
              'expired')
          or (ar.is_required
            and c.review_outcome is distinct from 'verified'))
    ) then
      new_status := 'action_required';
      update public.review_cases rc set status = 'waiting_on_worker'
      where rc.id = v_case;
    else
      new_status := 'verified';
      update public.review_cases rc
      set status = 'closed', closed_at = now()
      where rc.id = v_case;
    end if;

    update public.applications a
    set status = new_status,
      decided_at = case when new_status = 'verified' then now()
        else a.decided_at end
    where a.id = app.id;
    perform private.refresh_verification(app.id);
    select a.version into new_app_version
    from public.applications a where a.id = app.id;

    perform private.audit(uid, private.staff_audit_role(),
      'application.' || new_status, 'application', app.id,
      jsonb_build_object('case_id', v_case, 'stage', 'credentials',
        'last_decision_id', decision_id));
    perform private.queue_notification(app.worker_id,
      'credentials.' || new_status,
      jsonb_build_object('application_id', app.id),
      'credentials.review:' || decision_id || ':in_app');
  end if;

  return jsonb_build_object('decision_id', decision_id,
    'credential_version', new_cred_version,
    'review_outcome', outcome, 'expires_at', v_expires,
    'application_version', new_app_version,
    'application_status', new_status, 'replayed', false);
end;
$$;

-- 5. Expiry job ---------------------------------------------------------------
-- Service role, on a schedule. Verified credentials whose expires_at
-- has passed become expired; a verified application goes back to
-- action_required so the worker can upload a renewed copy. Returns the
-- number of credentials expired.

create or replace function public.credentials_expire_due()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  c record;
  n integer := 0;
begin
  for a in
    select distinct cr.application_id as id
    from public.credentials cr
    where cr.review_outcome = 'verified' and cr.expires_at <= now()
  loop
    -- Application first, the same lock order as credentials_decide.
    perform 1 from public.applications x where x.id = a.id for update;
    for c in
      update public.credentials cr set review_outcome = 'expired'
      where cr.application_id = a.id
        and cr.review_outcome = 'verified' and cr.expires_at <= now()
      returning cr.id, cr.worker_id, cr.expires_at
    loop
      n := n + 1;
      perform private.audit(null, 'system', 'credential.expired',
        'credential', c.id, jsonb_build_object(
          'application_id', a.id, 'expires_at', c.expires_at));
      perform private.queue_notification(c.worker_id,
        'credential.expired', jsonb_build_object('credential_id', c.id),
        'credential.expired:' || c.id || ':' || c.expires_at);
    end loop;

    update public.applications x set status = 'action_required'
    where x.id = a.id and x.stage = 'credentials'
      and x.status = 'verified';
    if found then
      perform private.audit(null, 'system',
        'application.action_required', 'application', a.id,
        jsonb_build_object('stage', 'credentials',
          'reason', 'credential_expired'));
    end if;
    perform private.refresh_verification(a.id);
  end loop;
  return n;
end;
$$;

-- 6. Escalation file access (OD-32) ----------------------------------------
-- An ops admin sees the queues but opens applicant files only through a
-- grant for one live case: requested with a reason, valid for
-- escalation_minutes, ended early when the case closes. The table is
-- the access record; each file opened with a grant names it in its
-- audit event. Assigned reviewers need no grant.

create table public.file_access_grants (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id),
  case_id uuid not null references public.review_cases (id),
  grantee_id uuid not null references public.profiles (id),
  reason text not null,
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  constraint file_access_grants_reason
    check (char_length(btrim(reason)) between 10 and 500),
  constraint file_access_grants_window check (expires_at > granted_at),
  constraint file_access_grants_revoked
    check (revoked_at is null or revoked_at >= granted_at)
);

create index file_access_grants_lookup
  on public.file_access_grants (application_id, grantee_id, expires_at);

create trigger file_access_grants_append_only
  before delete on public.file_access_grants
  for each row execute function private.forbid_change();

alter table public.file_access_grants enable row level security;
revoke all on public.file_access_grants from anon, authenticated;
grant select on public.file_access_grants to authenticated;

create policy file_access_grants_select on public.file_access_grants
  for select to authenticated
  using (grantee_id = (select auth.uid()) or private.is_ops_admin());

-- The caller's live grant for an application, if any.
create or replace function private.active_file_grant(p_app_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select g.id
  from public.file_access_grants g
  join public.review_cases rc on rc.id = g.case_id
  where g.application_id = p_app_id
    and g.grantee_id = (select auth.uid())
    and g.revoked_at is null
    and g.expires_at > now()
    and rc.status <> 'closed'
  order by g.expires_at desc
  limit 1;
$$;

-- Returns { grant_id, case_id, expires_at, replayed }. A live grant
-- for the same admin and application is returned instead of a new one.
create or replace function public.file_access_request(
  p_app_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  app public.applications;
  v_case uuid;
  g public.file_access_grants;
  reason text := btrim(coalesce(p_reason, ''));
begin
  app := private.lock_reviewed_application(p_app_id);
  if not private.is_ops_admin() then
    perform private.fail('CD403', 'ops_admin_only');
  end if;
  if not private.has_applicant_file_access() then
    perform private.fail('CD403', 'file_permission_required');
  end if;
  if char_length(reason) not between 10 and 500 then
    perform private.fail('CD400', 'reason_required');
  end if;

  select * into g from public.file_access_grants x
  where x.id = private.active_file_grant(app.id);
  if g.id is not null then
    return jsonb_build_object('grant_id', g.id, 'case_id', g.case_id,
      'expires_at', g.expires_at, 'replayed', true);
  end if;

  select rc.id into v_case from public.review_cases rc
  where rc.application_id = app.id and rc.status <> 'closed'
  order by rc.opened_at desc limit 1;
  if v_case is null then
    perform private.fail('CD409', 'no_open_case');
  end if;

  insert into public.file_access_grants (application_id, case_id,
    grantee_id, reason, expires_at)
  values (app.id, v_case, uid, reason, now() + make_interval(
    mins => (private.review_limits() ->> 'escalation_minutes')::int))
  returning * into g;

  -- Ids and times only; the reason stays in the grant row.
  perform private.audit(uid, 'ops_admin', 'file_access.granted',
    'application', app.id, jsonb_build_object('grant_id', g.id,
      'case_id', v_case, 'expires_at', g.expires_at));
  return jsonb_build_object('grant_id', g.id, 'case_id', v_case,
    'expires_at', g.expires_at, 'replayed', false);
end;
$$;

-- Intake assignment follows the same rule as credentials_assign: only
-- staff holding ops_reviewer can be assigned (OD-32). Same body as in
-- 20261129000100_intake_workflow.sql apart from that check.
create or replace function public.intake_assign(
  p_app_id uuid, p_reviewer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  app public.applications;
  v_case uuid;
  current_reviewer uuid;
begin
  app := private.lock_reviewed_application(p_app_id);
  if not private.is_ops_admin() then
    perform private.fail('CD403', 'ops_admin_only');
  end if;

  select rc.id into v_case from public.review_cases rc
  where rc.application_id = app.id and rc.case_kind = 'intake'
    and rc.status <> 'closed'
  for update;
  if v_case is null then
    perform private.fail('CD409', 'no_open_case');
  end if;

  select ra.reviewer_id into current_reviewer
  from public.review_assignments ra
  where ra.case_id = v_case and ra.unassigned_at is null;
  if current_reviewer = p_reviewer_id then
    return v_case;
  end if;

  if not exists (
    select 1 from public.memberships m
    join public.organizations o on o.id = m.org_id
    join public.profiles p on p.id = m.user_id
    where m.user_id = p_reviewer_id
      and m.role = 'ops_reviewer'
      and m.revoked_at is null
      and o.kind = 'cdcare_ops' and o.status = 'active'
      and p.status = 'active'
  ) then
    perform private.fail('CD400', 'invalid_reviewer');
  end if;

  update public.review_assignments ra set unassigned_at = now()
  where ra.case_id = v_case and ra.unassigned_at is null;
  insert into public.review_assignments (case_id, reviewer_id,
    assigned_by)
  values (v_case, p_reviewer_id, uid);

  perform private.audit(uid, 'ops_admin', 'case.assigned',
    'review_case', v_case, jsonb_build_object(
      'reviewer_id', p_reviewer_id,
      'previous_reviewer_id', current_reviewer));
  return v_case;
end;
$$;

-- 7. Whole-application rejection (OD-29) -----------------------------------
-- An exception, not the normal path: reviewers decide items and send
-- back what the worker can fix. An ops admin may reject the whole
-- credentials application for a documented case-level reason. The
-- decision row has no credential and carries the reason code.

alter table public.review_decisions
  add column reason_code text,
  drop constraint review_decisions_values,
  add constraint review_decisions_values check (decision in (
    'approve', 'reject', 'request_info',
    'verify', 'request_resubmission', 'reject_application')),
  add constraint review_decisions_reason_code check (
    (decision = 'reject_application') = (reason_code is not null)),
  add constraint review_decisions_reason_code_values check (
    reason_code is null
    or reason_code in ('forgery_confirmed', 'eligibility_not_met')),
  drop constraint review_decisions_reason_needed,
  add constraint review_decisions_reason_needed check (
    decision not in ('reject', 'request_info', 'request_resubmission',
      'reject_application')
    or nullif(btrim(worker_reason), '') is not null);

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

  if c.case_kind = 'credentials'
     and new.decision = 'reject_application' then
    if new.credential_id is not null
       or new.credential_file_id is not null then
      raise exception 'an application decision names no credential'
        using errcode = 'check_violation';
    end if;
  elsif c.case_kind = 'credentials' then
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

-- Workers see the reason code of a rejection too. Same columns as
-- before plus reason_code at the end.
create or replace view public.worker_review_decisions
with (security_barrier = true)
as
  select d.id, rc.application_id, d.credential_id,
    d.credential_file_id, d.decision, d.worker_reason,
    d.decided_at, d.expires_at, d.reason_code
  from public.review_decisions d
  join public.review_cases rc on rc.id = d.case_id
  join public.applications a on a.id = rc.application_id
  where a.worker_id = (select auth.uid());

-- Returns { decision_id, version, replayed }.
create or replace function public.credentials_reject_application(
  p_app_id uuid, p_expected_version integer, p_reason_code text,
  p_worker_reason text, p_internal_note text, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  app public.applications;
  prior record;
  v_case uuid;
  decision_id uuid;
  new_version integer;
  reason text := nullif(btrim(p_worker_reason), '');
  note text := nullif(btrim(p_internal_note), '');
begin
  if char_length(coalesce(p_idempotency_key, '')) not between 8 and 128
  then
    perform private.fail('CD400', 'invalid_idempotency_key');
  end if;
  if p_reason_code is null or p_reason_code not in (
       'forgery_confirmed', 'eligibility_not_met') then
    perform private.fail('CD400', 'invalid_reason_code');
  end if;
  if reason is null then
    perform private.fail('CD400', 'worker_reason_required');
  end if;
  if char_length(reason) > (private.review_limits()
       ->> 'max_reason_chars')::int
     or char_length(note) > (private.review_limits()
       ->> 'max_note_chars')::int then
    perform private.fail('CD400', 'text_too_long');
  end if;

  select d.id, d.decision, rc.application_id into prior
  from public.review_decisions d
  join public.review_cases rc on rc.id = d.case_id
  where d.reviewer_id = uid and d.idempotency_key = p_idempotency_key;
  if prior.id is not null then
    if prior.application_id <> p_app_id
       or prior.decision <> 'reject_application' then
      perform private.fail('CD409', 'idempotency_key_reused');
    end if;
    return jsonb_build_object('decision_id', prior.id,
      'version', (select a.version from public.applications a
        where a.id = p_app_id),
      'replayed', true);
  end if;

  app := private.lock_reviewed_application(p_app_id);
  if not private.is_ops_admin() then
    perform private.fail('CD403', 'ops_admin_only');
  end if;
  if app.stage <> 'credentials' or app.status not in (
       'submitted', 'in_review', 'action_required') then
    perform private.fail('CD409', 'invalid_state', app.status);
  end if;
  perform private.check_version(app, p_expected_version);

  select rc.id into v_case from public.review_cases rc
  where rc.application_id = app.id and rc.case_kind = 'credentials'
    and rc.status <> 'closed'
  for update;
  if v_case is null then
    perform private.fail('CD409', 'no_open_case');
  end if;

  insert into public.review_decisions (case_id, decision,
    worker_reason, internal_note, reviewer_id, idempotency_key,
    reason_code)
  values (v_case, 'reject_application', reason, note, uid,
    p_idempotency_key, p_reason_code)
  returning id into decision_id;

  update public.applications a
  set status = 'rejected', decided_at = now()
  where a.id = app.id
  returning a.version into new_version;
  update public.review_cases rc
  set status = 'closed', closed_at = now()
  where rc.id = v_case;
  perform private.refresh_verification(app.id);

  perform private.audit(uid, 'ops_admin', 'application.rejected',
    'application', app.id, jsonb_build_object(
      'decision_id', decision_id, 'case_id', v_case,
      'stage', 'credentials', 'reason_code', p_reason_code,
      'from_status', app.status));
  perform private.queue_notification(app.worker_id,
    'credentials.application_rejected',
    jsonb_build_object('application_id', app.id),
    'decision:' || decision_id || ':in_app');

  select a.version into new_version
  from public.applications a where a.id = app.id;
  return jsonb_build_object('decision_id', decision_id,
    'version', new_version, 'replayed', false);
end;
$$;

-- 8. Reconsideration (OD-29) --------------------------------------------------
-- One request per rejection, within reconsideration_days. The worker's
-- message and the ops answer are both worker-facing; there is no
-- internal note on this table.

create table public.reconsideration_requests (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id),
  decision_id uuid not null unique
    references public.review_decisions (id),
  message text not null,
  status text not null default 'open',
  requested_by uuid not null references public.profiles (id),
  idempotency_key text not null,
  requested_at timestamptz not null default now(),
  resolved_by uuid references public.profiles (id),
  resolved_at timestamptz,
  outcome_reason text,
  resolve_key text,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  constraint reconsideration_status_values
    check (status in ('open', 'upheld', 'reopened')),
  constraint reconsideration_message_len
    check (char_length(btrim(message)) between 10 and 2000),
  constraint reconsideration_resolved check (
    (status = 'open') = (resolved_at is null)
    and (status = 'open' or (resolved_by is not null
      and nullif(btrim(outcome_reason), '') is not null))),
  constraint reconsideration_unique_key
    unique (application_id, idempotency_key)
);

create index reconsideration_open
  on public.reconsideration_requests (status, requested_at)
  where status = 'open';

create trigger reconsideration_updated_at
  before update on public.reconsideration_requests
  for each row execute function private.set_updated_at();
create trigger reconsideration_version
  before update on public.reconsideration_requests
  for each row execute function private.bump_version();
create trigger reconsideration_no_delete
  before delete on public.reconsideration_requests
  for each row execute function private.forbid_change();

alter table public.reconsideration_requests enable row level security;
revoke all on public.reconsideration_requests from anon, authenticated;
grant select (id, application_id, decision_id, message, status,
  requested_at, resolved_at, outcome_reason, version)
  on public.reconsideration_requests to authenticated;

create policy reconsideration_select
  on public.reconsideration_requests
  for select to authenticated
  using (private.owns_application(application_id)
    or private.is_ops_admin());

-- Worker: returns { request_id, version, replayed }.
create or replace function public.reconsideration_request(
  p_app_id uuid, p_message text, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  app public.applications;
  rej record;
  r public.reconsideration_requests;
  msg text := btrim(coalesce(p_message, ''));
begin
  if char_length(coalesce(p_idempotency_key, '')) not between 8 and 128
  then
    perform private.fail('CD400', 'invalid_idempotency_key');
  end if;
  app := private.lock_own_application(uid, p_app_id);

  select * into r from public.reconsideration_requests x
  where x.application_id = app.id
    and x.idempotency_key = p_idempotency_key;
  if r.id is not null then
    return jsonb_build_object('request_id', r.id,
      'version', r.version, 'replayed', true);
  end if;

  if char_length(msg) not between 10 and 2000 then
    perform private.fail('CD400', 'message_required');
  end if;
  if app.status <> 'rejected' then
    perform private.fail('CD409', 'invalid_state', app.status);
  end if;

  select d.id, d.reviewer_id, d.decided_at into rej
  from public.review_decisions d
  join public.review_cases rc on rc.id = d.case_id
  where rc.application_id = app.id
    and d.decision = 'reject_application'
  order by d.decided_at desc limit 1;
  if rej.id is null or rej.decided_at < now() - make_interval(
       days => (private.review_limits() ->> 'reconsideration_days')::int)
  then
    perform private.fail('CD409', 'reconsideration_closed');
  end if;
  if exists (select 1 from public.reconsideration_requests x
             where x.decision_id = rej.id) then
    perform private.fail('CD409', 'reconsideration_exists');
  end if;

  insert into public.reconsideration_requests (application_id,
    decision_id, message, requested_by, idempotency_key)
  values (app.id, rej.id, msg, uid, p_idempotency_key)
  returning * into r;

  perform private.audit(uid, 'worker', 'reconsideration.requested',
    'application', app.id, jsonb_build_object('request_id', r.id,
      'decision_id', rej.id));
  perform private.queue_notification(rej.reviewer_id,
    'reconsideration.requested',
    jsonb_build_object('application_id', app.id, 'request_id', r.id),
    'reconsideration:' || r.id || ':in_app');
  return jsonb_build_object('request_id', r.id, 'version', r.version,
    'replayed', false);
end;
$$;

-- Ops admin: upheld keeps the rejection; reopened puts the
-- application back into review (in_review if items are pending, else
-- action_required) with a new credentials case. Returns
-- { request_id, status, application_status, version, replayed }.
create or replace function public.reconsideration_decide(
  p_request_id uuid, p_expected_version integer, p_outcome text,
  p_reason text, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  r public.reconsideration_requests;
  app public.applications;
  new_status text;
  v_case uuid;
  reason text := nullif(btrim(p_reason), '');
begin
  if char_length(coalesce(p_idempotency_key, '')) not between 8 and 128
  then
    perform private.fail('CD400', 'invalid_idempotency_key');
  end if;
  if not private.is_ops_admin() then
    perform private.fail('CD404', 'not_found');
  end if;
  select * into r from public.reconsideration_requests x
  where x.id = p_request_id;
  if r.id is null then
    perform private.fail('CD404', 'not_found');
  end if;
  -- Application first, then the request: the same lock order as the
  -- other review functions.
  select * into app from public.applications a
  where a.id = r.application_id for update;
  select * into r from public.reconsideration_requests x
  where x.id = p_request_id for update;

  if r.status <> 'open' then
    if r.resolve_key = p_idempotency_key and r.resolved_by = uid then
      return jsonb_build_object('request_id', r.id,
        'status', r.status, 'application_status', app.status,
        'version', r.version, 'replayed', true);
    end if;
    perform private.fail('CD409', 'reconsideration_resolved', r.status);
  end if;
  if r.version <> p_expected_version then
    perform private.fail('CD409', 'version_mismatch', r.version::text);
  end if;
  if p_outcome is null or p_outcome not in ('upheld', 'reopened') then
    perform private.fail('CD400', 'invalid_outcome');
  end if;
  if reason is null then
    perform private.fail('CD400', 'worker_reason_required');
  end if;
  if char_length(reason) > (private.review_limits()
       ->> 'max_reason_chars')::int then
    perform private.fail('CD400', 'text_too_long');
  end if;

  new_status := app.status;
  if p_outcome = 'reopened' then
    if app.status <> 'rejected' then
      perform private.fail('CD409', 'invalid_state', app.status);
    end if;
    new_status := case when exists (
        select 1 from public.credentials c
        where c.application_id = app.id
          and c.review_outcome = 'pending_review')
      then 'in_review' else 'action_required' end;
    update public.applications a
    set status = new_status, decided_at = null
    where a.id = app.id;
    insert into public.review_cases (application_id, case_kind, status)
    values (app.id, 'credentials', case new_status
      when 'in_review' then 'open' else 'waiting_on_worker' end)
    returning id into v_case;
  end if;

  update public.reconsideration_requests x
  set status = p_outcome, resolved_by = uid, resolved_at = now(),
    outcome_reason = reason, resolve_key = p_idempotency_key
  where x.id = r.id
  returning * into r;

  perform private.audit(uid, 'ops_admin', 'reconsideration.' || p_outcome,
    'application', app.id, jsonb_build_object('request_id', r.id,
      'case_id', v_case, 'application_status', new_status));
  perform private.queue_notification(app.worker_id,
    'reconsideration.' || p_outcome,
    jsonb_build_object('application_id', app.id, 'request_id', r.id),
    'reconsideration:' || r.id || ':' || p_outcome);
  return jsonb_build_object('request_id', r.id, 'status', r.status,
    'application_status', new_status, 'version', r.version,
    'replayed', false);
end;
$$;

-- Privileges -----------------------------------------------------------------
-- New functions are executable by PUBLIC by default, and Supabase grants
-- public-schema functions to anon and authenticated, so revoke first.

revoke all on function private.review_limits(),
  private.credential_expiry(integer, date, date, timestamptz),
  private.refresh_verification(uuid),
  private.active_file_grant(uuid)
  from public, anon, authenticated;
grant execute on function private.review_limits(),
  private.credential_expiry(integer, date, date, timestamptz),
  private.refresh_verification(uuid),
  private.active_file_grant(uuid)
  to service_role;

-- Server and scheduled jobs only.
revoke all on function
  public.vault_complete_upload(uuid, uuid, text, text),
  public.scan_record_result(uuid, text, text),
  public.credentials_expire_due()
  from public, anon, authenticated;
grant execute on function
  public.vault_complete_upload(uuid, uuid, text, text),
  public.scan_record_result(uuid, text, text),
  public.credentials_expire_due()
  to service_role;

-- Signed-in staff; each function checks the caller itself.
revoke all on function
  public.review_file_access(uuid),
  public.file_access_request(uuid, text),
  public.credentials_reject_application(uuid, integer, text, text, text,
    text),
  public.reconsideration_request(uuid, text, text),
  public.reconsideration_decide(uuid, integer, text, text, text),
  public.credentials_assign(uuid, uuid),
  public.credentials_start_review(uuid, integer),
  public.credentials_decide(uuid, uuid, uuid, integer, text, text,
    text, date, date, text)
  from public, anon;
grant execute on function
  public.review_file_access(uuid),
  public.file_access_request(uuid, text),
  public.credentials_reject_application(uuid, integer, text, text, text,
    text),
  public.reconsideration_request(uuid, text, text),
  public.reconsideration_decide(uuid, integer, text, text, text),
  public.credentials_assign(uuid, uuid),
  public.credentials_start_review(uuid, integer),
  public.credentials_decide(uuid, uuid, uuid, integer, text, text,
    text, date, date, text)
  to authenticated;
