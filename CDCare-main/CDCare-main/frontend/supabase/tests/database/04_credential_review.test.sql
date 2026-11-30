-- Credential review (migration 20261130000200): trusted complete
-- (OD-26), staff file access, decisions, expiry rules and the expiry
-- job. Uses the seed: worker A's application in review, assigned to
-- reviewer c1; PRC licence pending review with a clean file, passport
-- sent back.
begin;
select plan(31);

create function pg_temp.act_as(p_user uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

create temporary table ids on commit drop as
select
  '00000000-0000-4000-d000-00000000000a'::uuid as app,
  '00000000-0000-4000-e000-000000000001'::uuid as prc,
  '00000000-0000-4000-f000-000000000001'::uuid as prc_file,
  '00000000-0000-4000-e000-000000000002'::uuid as passport,
  '00000000-0000-4000-f000-000000000002'::uuid as passport_file,
  (select version from public.credentials
   where id = '00000000-0000-4000-e000-000000000001') as prc_version,
  (select application_requirement_id from public.credentials
   where id = '00000000-0000-4000-e000-000000000001') as prc_req,
  (select application_requirement_id from public.credentials
   where id = '00000000-0000-4000-e000-000000000002') as passport_req;
grant select on ids to authenticated, service_role;

-- Privileges (OD-26) ---
select hasnt_function('public', 'vault_complete_upload',
  array['uuid', 'text', 'text'],
  'the user-callable complete is gone');
select ok(not has_function_privilege('authenticated',
  'public.vault_complete_upload(uuid, uuid, text, text)', 'execute'),
  'signed-in users cannot complete an upload themselves');
select ok(has_function_privilege('service_role',
  'public.vault_complete_upload(uuid, uuid, text, text)', 'execute'),
  'the app server can complete uploads');
select ok(not has_function_privilege('authenticated',
  'public.scan_record_result(uuid, text, text)', 'execute'),
  'signed-in users cannot record scan results');
select ok(not has_function_privilege('authenticated',
  'public.credentials_expire_due()', 'execute'),
  'signed-in users cannot run the expiry job');
select ok(not has_function_privilege('anon',
  'public.credentials_decide(uuid, uuid, uuid, integer, text, text, '
  || 'text, date, date, text)', 'execute'),
  'anon cannot decide');
select ok(not has_function_privilege('authenticated',
  'private.credential_expiry(integer, date, date, timestamptz)',
  'execute'), 'expiry helper stays private');

-- Expiry rules ---
select is(private.credential_expiry(null, null, '2027-03-31',
    '2026-12-01 09:00+08'),
  '2027-04-01 00:00+08'::timestamptz,
  'a printed expiry date is valid through that Manila day');
select is(private.credential_expiry(6, '2026-10-15', null,
    '2026-12-01 09:00+08'),
  '2027-04-15 00:00+08'::timestamptz,
  'a validity rule counts from the issue date');
select is(private.credential_expiry(6, '2026-10-15', '2027-01-31',
    '2026-12-01 09:00+08'),
  '2027-02-01 00:00+08'::timestamptz, 'the earliest end wins');
select is(private.credential_expiry(null, null, null,
    '2026-12-01 09:00+08'),
  '2028-12-01 00:00+08'::timestamptz,
  'without a rule the 24 month cap applies');
select throws_ok($$ select private.credential_expiry(6, null, null) $$,
  'CD400', 'issue_date_required',
  'a validity rule needs the issue date');
select throws_ok($$ select private.credential_expiry(null, null,
    '2026-11-01', '2026-12-01 09:00+08') $$,
  'CD409', 'document_expired', 'an expired document is not verified');

-- Staff file access ---
select pg_temp.act_as('00000000-0000-4000-a000-0000000000c2');
select throws_ok($$ select public.review_file_access(
    (select prc_file from ids)) $$,
  'CD404', 'not_found', 'an unassigned reviewer cannot open the file');
select throws_ok($$ select public.credentials_decide(
    (select app from ids), (select prc_req from ids),
    (select prc_file from ids), (select prc_version from ids),
    'verify', null, null, null, null, 'pgtap-dec-0') $$,
  'CD404', 'not_found', 'an unassigned reviewer cannot decide');
reset role;

select pg_temp.act_as('00000000-0000-4000-a000-00000000000a');
select throws_ok($$ select public.review_file_access(
    (select prc_file from ids)) $$,
  'CD404', 'not_found', 'the owner cannot use the staff path');
reset role;

select pg_temp.act_as('00000000-0000-4000-a000-0000000000c1');
select ok(public.review_file_access((select prc_file from ids))
    like '00000000-0000-4000-a000-00000000000a/%',
  'the assigned reviewer gets the path of a clean file');

-- Decisions: refusals ---
select throws_ok($$ select public.credentials_decide(
    (select app from ids), (select prc_req from ids),
    (select prc_file from ids), (select prc_version from ids) - 1,
    'verify', null, null, null, null, 'pgtap-dec-1') $$,
  'CD409', 'version_mismatch', 'a stale version is refused');
select throws_ok($$ select public.credentials_decide(
    (select app from ids), (select prc_req from ids),
    (select passport_file from ids), (select prc_version from ids),
    'verify', null, null, null, null, 'pgtap-dec-2') $$,
  'CD409', 'file_changed', 'the decision must name the current file');
select throws_ok($$ select public.credentials_decide(
    (select app from ids), (select prc_req from ids),
    (select prc_file from ids), (select prc_version from ids),
    'request_resubmission', '  ', 'note', null, null,
    'pgtap-dec-3') $$,
  'CD400', 'worker_reason_required', 'sending back needs a reason');
select throws_ok($$ select public.credentials_decide(
    (select app from ids), (select passport_req from ids),
    (select passport_file from ids),
    (select version from public.credentials
     where id = (select passport from ids)),
    'verify', null, null, null, null, 'pgtap-dec-4') $$,
  'CD409', 'item_not_pending', 'only pending items are decided');

-- Decisions: verify the last pending item ---
select is((public.credentials_decide(
    (select app from ids), (select prc_req from ids),
    (select prc_file from ids), (select prc_version from ids),
    'verify', null, 'SYNTHETIC note', '2025-01-10', '2029-01-10',
    'pgtap-dec-5') ->> 'application_status'),
  'action_required',
  'with the passport sent back, the case goes to the worker');
select is((public.credentials_decide(
    (select app from ids), (select prc_req from ids),
    (select prc_file from ids), (select prc_version from ids),
    'verify', null, null, null, null, 'pgtap-dec-5')
    ->> 'replayed')::boolean,
  true, 'a repeated key returns the first result');
select throws_ok($$ select public.credentials_decide(
    (select app from ids), (select passport_req from ids),
    (select passport_file from ids), 1,
    'verify', null, null, null, null, 'pgtap-dec-5') $$,
  'CD409', 'idempotency_key_reused',
  'a key cannot be reused for another item');
reset role;

select is((select review_outcome || ':' || (expires_at is not null)
    from public.credentials where id = (select prc from ids)),
  'verified:true', 'the credential is verified with an expiry');
select is((select status from public.review_cases
    where id = '00000000-0000-4000-9000-000000000001'),
  'waiting_on_worker', 'the case waits on the worker');
select is((select count(*)::int from public.notifications
    where template = 'credentials.action_required'
      and recipient_id = '00000000-0000-4000-a000-00000000000a'),
  1, 'one notification is queued for the worker');
select is((select count(*)::int from public.audit_events
    where action in ('credential.verified', 'file.staff_access',
      'application.action_required')
      and actor_id = '00000000-0000-4000-a000-0000000000c1'),
  3, 'file access, decision and status change are audited');

-- Scanner and expiry job (service role) ---
set local role service_role;
select throws_ok($$ select public.scan_record_result(
    (select prc_file from ids), 'maybe', null) $$,
  'CD400', 'invalid_scan_result', 'unknown scan results are refused');
reset role;

update public.credentials set expires_at = now() - interval '1 minute'
where id = (select prc from ids);
set local role service_role;
select is(public.credentials_expire_due(), 1,
  'the job expires one verified credential');
reset role;
select is((select review_outcome from public.credentials
    where id = (select prc from ids)),
  'expired', 'the credential is now expired');

select * from finish();
rollback;
