-- Intake workflow (Stage 0): create, save draft, submit, withdraw,
-- assign, start review, decide. docs/05-status-transitions.md 1a.
--
-- Each function is one transaction: it locks the application row,
-- checks the caller, state and expected version, writes the change and
-- its audit event, and queues notifications in the outbox. The outbox
-- is read by a sender only after commit, so nothing is sent for a
-- rolled-back change.
--
-- The app server calls authorize() first for clear 401/403/404/409
-- answers. These functions repeat the checks so a direct RPC call
-- cannot skip them.
--
-- Errors use custom SQLSTATEs that the server maps to HTTP:
--   CD401 no session        CD403 role not allowed
--   CD404 not found / no access (never reveals existence)
--   CD409 wrong state, stale version, duplicate
--   CD400 invalid input
-- The message is a short reason code; never personal data.

-- Helpers ------------------------------------------------------------------

create or replace function private.fail(p_code text, p_reason text,
  p_detail text default null)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = p_code, message = p_reason,
    detail = coalesce(p_detail, '');
end;
$$;

create or replace function private.require_uid()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    perform private.fail('CD401', 'unauthenticated');
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = uid and p.status = 'active'
  ) then
    perform private.fail('CD403', 'account_suspended');
  end if;
  return uid;
end;
$$;

-- A worker is an active user with no unrevoked staff membership, the
-- same rule as portalOf() in src/server/identity/actor.ts.
create or replace function private.is_worker(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.memberships m
    where m.user_id = p_uid and m.revoked_at is null
  );
$$;

-- Role recorded on audit rows for staff actions.
create or replace function private.staff_audit_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when private.is_ops_admin() then 'ops_admin'
    else 'ops_reviewer'
  end;
$$;

create or replace function private.audit(p_actor uuid, p_role text,
  p_action text, p_entity_type text, p_entity_id uuid,
  p_details jsonb default '{}')
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_events (actor_id, actor_role, action,
    entity_type, entity_id, details)
  values (p_actor, p_role, p_action, p_entity_type, p_entity_id,
    p_details);
$$;

create or replace function private.queue_notification(
  p_recipient uuid, p_template text, p_payload jsonb, p_dedupe text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (recipient_id, channel, template,
    payload, dedupe_key)
  values (p_recipient, 'in_app', p_template, p_payload, p_dedupe)
  on conflict (dedupe_key) do nothing;
$$;

-- Copies one stage of the frozen requirement set into the checklist.
create or replace function private.snapshot_requirements(
  p_app_id uuid, p_stage text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.application_requirements (application_id,
    requirement_item_id, document_type, stage, is_required,
    needs_translation, validity_months, level, sort_order)
  select a.id, ri.id, ri.document_type, ri.stage, ri.is_required,
    ri.needs_translation, ri.validity_months, ri.level, ri.sort_order
  from public.applications a
  join public.requirement_items ri on ri.set_id = a.requirement_set_id
  where a.id = p_app_id and ri.stage = p_stage
  on conflict (application_id, requirement_item_id) do nothing;
$$;

-- Locks the caller's own application, or fails with 404.
create or replace function private.lock_own_application(
  p_uid uuid, p_app_id uuid)
returns public.applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  app public.applications;
begin
  select * into app from public.applications a
  where a.id = p_app_id
  for update;
  if app.id is null or app.worker_id <> p_uid then
    perform private.fail('CD404', 'not_found');
  end if;
  return app;
end;
$$;

-- Locks an application the caller reviews: ops admin, or the reviewer
-- assigned to its live intake case. Anyone else gets 404.
create or replace function private.lock_reviewed_application(
  p_app_id uuid)
returns public.applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  app public.applications;
begin
  select * into app from public.applications a
  where a.id = p_app_id
  for update;
  if app.id is null or not (
    private.is_ops_admin() or private.is_assigned_application(app.id)
  ) then
    perform private.fail('CD404', 'not_found');
  end if;
  return app;
end;
$$;

create or replace function private.check_version(
  p_app public.applications, p_expected integer)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_app.version <> p_expected then
    perform private.fail('CD409', 'version_mismatch',
      p_app.version::text);
  end if;
end;
$$;

-- Create -------------------------------------------------------------------

create or replace function public.intake_create_application(
  p_profession text, p_destination text, p_source text,
  p_source_ref text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  v_set uuid;
  existing uuid;
  app_id uuid;
begin
  if not private.is_worker(uid) then
    perform private.fail('CD403', 'workers_only');
  end if;
  if not exists (
    select 1 from public.worker_profiles w where w.user_id = uid
  ) then
    perform private.fail('CD409', 'profile_required');
  end if;
  if not exists (
       select 1 from public.professions p
       where p.code = p_profession and p.active)
     or not exists (
       select 1 from public.destinations d
       where d.code = p_destination and d.active) then
    perform private.fail('CD400', 'unknown_target');
  end if;

  select s.id into v_set from public.requirement_sets s
  where s.profession = p_profession
    and s.destination = p_destination
    and s.status = 'published';
  if v_set is null then
    perform private.fail('CD409', 'no_published_requirements');
  end if;

  -- One live application per worker x profession x destination.
  -- Serialise this worker's creates so the check below is exact.
  perform pg_advisory_xact_lock(hashtext('intake_create:' || uid));
  select a.id into existing from public.applications a
  where a.worker_id = uid
    and a.profession = p_profession
    and a.destination = p_destination
    and a.status not in ('withdrawn', 'rejected');
  if existing is not null then
    perform private.fail('CD409', 'application_exists',
      existing::text);
  end if;

  insert into public.applications (worker_id, profession, destination,
    source, source_ref, requirement_set_id)
  values (uid, p_profession, p_destination, p_source,
    nullif(btrim(p_source_ref), ''), v_set)
  returning id into app_id;

  insert into public.eligibility_records (application_id)
  values (app_id);

  perform private.snapshot_requirements(app_id, 'intake');

  perform private.audit(uid, 'worker', 'application.created',
    'application', app_id, jsonb_build_object(
      'profession', p_profession, 'destination', p_destination,
      'source', p_source, 'requirement_set_id', v_set));
  return app_id;
end;
$$;

-- Save draft ---------------------------------------------------------------
-- Partial update: only keys present in p_answers change. Keys are the
-- eligibility_records column names. Returns the new version.

create or replace function public.intake_save_draft(
  p_app_id uuid, p_expected_version integer, p_answers jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_uid();
  app public.applications;
  allowed text[] := array['license_status', 'license_number',
    'license_expires_on', 'years_experience', 'current_employer',
    'english_level', 'english_evidence', 'willing_to_relocate'];
  keys text[];
  new_version integer;
begin
  app := private.lock_own_application(uid, p_app_id);
  if app.stage <> 'intake'
     or app.status not in ('draft', 'action_required') then
    perform private.fail('CD409', 'invalid_state', app.status);
  end if;
  perform private.check_version(app, p_expected_version);

  if jsonb_typeof(p_answers) is distinct from 'object' then
    perform private.fail('CD400', 'invalid_answers');
  end if;
  select coalesce(array_agg(k order by k), '{}') into keys
  from jsonb_object_keys(p_answers) k;
  if not keys <@ allowed then
    perform private.fail('CD400', 'invalid_answers');
  end if;

  update public.eligibility_records e set
    license_status = case when p_answers ? 'license_status'
      then p_answers ->> 'license_status' else e.license_status end,
    license_number = case when p_answers ? 'license_number'
      then p_answers ->> 'license_number' else e.license_number end,
    license_expires_on = case when p_answers ? 'license_expires_on'
      then (p_answers ->> 'license_expires_on')::date
      else e.license_expires_on end,
    years_experience = case when p_answers ? 'years_experience'
      then (p_answers ->> 'years_experience')::numeric
      else e.years_experience end,
    current_employer = case when p_answers ? 'current_employer'
      then p_answers ->> 'current_employer' else e.current_employer end,
    english_level = case when p_answers ? 'english_level'
      then p_answers ->> 'english_level' else e.english_level end,
    english_evidence = case when p_answers ? 'english_evidence'
      then p_answers ->> 'english_evidence' else e.english_evidence end,
    willing_to_relocate = case when p_answers ? 'willing_to_relocate'
      then (p_answers ->> 'willing_to_relocate')::boolean
      else e.willing_to_relocate end
  where e.application_id = app.id;

  -- One update bumps the version once.
  update public.applications a set updated_at = now()
  where a.id = app.id
  returning a.version into new_version;

  -- Field names only, never the answers.
  perform private.audit(uid, 'worker', 'intake.draft_saved',
    'application', app.id, jsonb_build_object('fields', keys));
  return new_version;
end;
$$;

-- Submit -------------------------------------------------------------------
-- Idempotent: a repeated key returns the first result and writes
-- nothing. Every required intake item (the ID document) needs a current
-- uploaded file that was not found infected.

create or replace function public.intake_submit(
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
    if prior.kind not in ('intake', 'resubmission') then
      perform private.fail('CD409', 'idempotency_key_reused');
    end if;
    return jsonb_build_object('submission_id', prior.id,
      'version', app.version, 'replayed', true);
  end if;

  if app.stage <> 'intake'
     or app.status not in ('draft', 'action_required') then
    perform private.fail('CD409', 'invalid_state', app.status);
  end if;
  perform private.check_version(app, p_expected_version);

  select coalesce(array_agg(ar.document_type order by ar.sort_order),
    '{}') into missing
  from public.application_requirements ar
  left join public.credentials c on c.application_requirement_id = ar.id
  left join public.credential_files f on f.id = c.current_file_id
  where ar.application_id = app.id
    and ar.stage = 'intake'
    and ar.is_required
    and (f.id is null or f.upload_state <> 'uploaded'
      or f.scan_state = 'infected');
  if cardinality(missing) > 0 then
    perform private.fail('CD409', 'missing_required_items',
      array_to_string(missing, ','));
  end if;

  select coalesce(array_agg(c.current_file_id), '{}') into files
  from public.application_requirements ar
  join public.credentials c on c.application_requirement_id = ar.id
  where ar.application_id = app.id and ar.stage = 'intake'
    and c.current_file_id is not null;

  insert into public.submissions (application_id, kind, file_ids,
    submitted_by, idempotency_key)
  values (app.id,
    case app.status when 'draft' then 'intake' else 'resubmission' end,
    files, uid, p_idempotency_key)
  returning id into sub_id;

  update public.applications a
  set status = 'submitted', submitted_at = now()
  where a.id = app.id
  returning a.version into new_version;

  -- Reopen the case that asked for info, or open a new one.
  update public.review_cases rc set status = 'open'
  where rc.application_id = app.id and rc.case_kind = 'intake'
    and rc.status = 'waiting_on_worker'
  returning rc.id into v_case;
  if v_case is null then
    insert into public.review_cases (application_id, case_kind)
    values (app.id, 'intake')
    returning id into v_case;
  end if;

  perform private.audit(uid, 'worker', 'application.submitted',
    'application', app.id, jsonb_build_object('stage', 'intake',
      'from_status', app.status, 'submission_id', sub_id,
      'case_id', v_case));
  perform private.queue_notification(uid, 'intake.submitted',
    jsonb_build_object('application_id', app.id),
    'intake.submitted:' || sub_id);

  return jsonb_build_object('submission_id', sub_id,
    'version', new_version, 'replayed', false);
end;
$$;

-- Withdraw -----------------------------------------------------------------

create or replace function public.application_withdraw(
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
  app := private.lock_own_application(uid, p_app_id);
  if app.status not in ('draft', 'action_required') then
    perform private.fail('CD409', 'invalid_state', app.status);
  end if;
  perform private.check_version(app, p_expected_version);

  update public.applications a set status = 'withdrawn'
  where a.id = app.id
  returning a.version into new_version;

  update public.review_cases rc
  set status = 'closed', closed_at = now()
  where rc.application_id = app.id and rc.status <> 'closed';

  perform private.audit(uid, 'worker', 'application.withdrawn',
    'application', app.id, jsonb_build_object('stage', app.stage,
      'from_status', app.status));
  return new_version;
end;
$$;

-- Assign (ops admin) -------------------------------------------------------
-- Sets the reviewer on the live intake case. Same reviewer again is a
-- no-op. Returns the case id.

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
      and m.role in ('ops_reviewer', 'ops_admin')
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

-- Start review -------------------------------------------------------------

create or replace function public.intake_start_review(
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
  if app.stage <> 'intake' or app.status <> 'submitted' then
    perform private.fail('CD409', 'invalid_state', app.status);
  end if;
  perform private.check_version(app, p_expected_version);

  update public.applications a set status = 'in_review'
  where a.id = app.id
  returning a.version into new_version;

  perform private.audit(uid, private.staff_audit_role(),
    'intake.review_started', 'application', app.id, '{}');
  return new_version;
end;
$$;

-- Decide -------------------------------------------------------------------
-- approve: stage -> credentials (draft), credential checklist created,
--   case closed.
-- reject: status -> rejected, case closed.
-- request_info: status -> action_required, case waits on the worker.
-- Idempotent per reviewer and key. Decision, application change, audit
-- event and outbox row commit together.

create or replace function public.intake_decide(
  p_app_id uuid, p_expected_version integer, p_decision text,
  p_worker_reason text, p_internal_note text,
  p_idempotency_key text)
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
  if p_decision not in ('approve', 'reject', 'request_info') then
    perform private.fail('CD400', 'invalid_decision');
  end if;
  if p_decision <> 'approve' and reason is null then
    perform private.fail('CD400', 'worker_reason_required');
  end if;

  -- Replay check before the access check: after an approval the
  -- reviewer's assignment ends, but a retry must still get the result.
  select d.id, rc.application_id into prior
  from public.review_decisions d
  join public.review_cases rc on rc.id = d.case_id
  where d.reviewer_id = uid and d.idempotency_key = p_idempotency_key;
  if prior.id is not null then
    if prior.application_id <> p_app_id then
      perform private.fail('CD409', 'idempotency_key_reused');
    end if;
    return jsonb_build_object('decision_id', prior.id,
      'version', (select a.version from public.applications a
        where a.id = p_app_id),
      'replayed', true);
  end if;

  app := private.lock_reviewed_application(p_app_id);
  if app.stage <> 'intake' or app.status <> 'in_review' then
    perform private.fail('CD409', 'invalid_state', app.status);
  end if;
  perform private.check_version(app, p_expected_version);

  select rc.id into v_case from public.review_cases rc
  where rc.application_id = app.id and rc.case_kind = 'intake'
    and rc.status = 'open'
  for update;
  if v_case is null then
    perform private.fail('CD409', 'no_open_case');
  end if;

  insert into public.review_decisions (case_id, decision,
    worker_reason, internal_note, reviewer_id, idempotency_key)
  values (v_case, p_decision, reason, note, uid, p_idempotency_key)
  returning id into decision_id;

  if p_decision = 'approve' then
    update public.applications a
    set stage = 'credentials', status = 'draft', decided_at = now()
    where a.id = app.id
    returning a.version into new_version;
    perform private.snapshot_requirements(app.id, 'credentials');
    update public.review_cases rc
    set status = 'closed', closed_at = now()
    where rc.id = v_case;
  elsif p_decision = 'reject' then
    update public.applications a
    set status = 'rejected', decided_at = now()
    where a.id = app.id
    returning a.version into new_version;
    update public.review_cases rc
    set status = 'closed', closed_at = now()
    where rc.id = v_case;
  else
    update public.applications a set status = 'action_required'
    where a.id = app.id
    returning a.version into new_version;
    update public.review_cases rc set status = 'waiting_on_worker'
    where rc.id = v_case;
  end if;

  -- Ids and outcome only. Reason and note text stay in the decision.
  perform private.audit(uid, private.staff_audit_role(),
    case p_decision
      when 'approve' then 'intake.approved'
      when 'reject' then 'intake.rejected'
      else 'intake.info_requested' end,
    'application', app.id, jsonb_build_object(
      'decision_id', decision_id, 'case_id', v_case));
  perform private.queue_notification(app.worker_id,
    'intake.' || p_decision,
    jsonb_build_object('application_id', app.id),
    'decision:' || decision_id || ':in_app');

  return jsonb_build_object('decision_id', decision_id,
    'version', new_version, 'replayed', false);
end;
$$;

-- Privileges ---------------------------------------------------------------
-- Helpers stay private. Workflow functions are callable by signed-in
-- users only; each checks the caller itself.

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to service_role;
revoke execute on function private.fail(text, text, text),
  private.require_uid(), private.is_worker(uuid),
  private.staff_audit_role(),
  private.audit(uuid, text, text, text, uuid, jsonb),
  private.queue_notification(uuid, text, jsonb, text),
  private.snapshot_requirements(uuid, text),
  private.lock_own_application(uuid, uuid),
  private.lock_reviewed_application(uuid),
  private.check_version(public.applications, integer)
  from authenticated;

revoke all on function
  public.intake_create_application(text, text, text, text),
  public.intake_save_draft(uuid, integer, jsonb),
  public.intake_submit(uuid, integer, text),
  public.application_withdraw(uuid, integer),
  public.intake_assign(uuid, uuid),
  public.intake_start_review(uuid, integer),
  public.intake_decide(uuid, integer, text, text, text, text)
  from public, anon;
grant execute on function
  public.intake_create_application(text, text, text, text),
  public.intake_save_draft(uuid, integer, jsonb),
  public.intake_submit(uuid, integer, text),
  public.application_withdraw(uuid, integer),
  public.intake_assign(uuid, uuid),
  public.intake_start_review(uuid, integer),
  public.intake_decide(uuid, integer, text, text, text, text)
  to authenticated;
