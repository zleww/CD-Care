-- Owner decisions of 2026-11-30 (migration 20261130000200):
-- OD-32 case-scoped, time-limited admin file access and reviewer-only
-- assignment; OD-29 admin-only whole-application rejection with a
-- reconsideration request. Uses the seed: worker A's application in
-- review, reviewer c1 assigned, admin ad with the file permission.
begin;
select plan(30);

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
  '00000000-0000-4000-f000-000000000001'::uuid as prc_file,
  '00000000-0000-4000-a000-0000000000ad'::uuid as admin,
  (select version from public.applications
   where id = '00000000-0000-4000-d000-00000000000a') as app_version;
grant select on ids to authenticated;
create temporary table req (id uuid, version int) on commit drop;
grant select, insert on req to authenticated;

-- Tables ---
select ok((select relrowsecurity from pg_class
    where oid = 'public.file_access_grants'::regclass),
  'grants have RLS');
select ok((select relrowsecurity from pg_class
    where oid = 'public.reconsideration_requests'::regclass),
  'reconsideration requests have RLS');
select ok(not has_table_privilege('authenticated',
  'public.file_access_grants', 'insert'),
  'grants are written only by the function');
select ok(not has_column_privilege('authenticated',
  'public.reconsideration_requests', 'resolve_key', 'select'),
  'internal columns are not readable');

-- OD-32: admin file access ---
select pg_temp.act_as('00000000-0000-4000-a000-0000000000ad');
select throws_ok($$ select public.review_file_access(
    (select prc_file from ids)) $$,
  'CD403', 'escalation_required',
  'an admin cannot open files without a grant');
select throws_ok($$ select public.file_access_request(
    (select app from ids), 'short') $$,
  'CD400', 'reason_required', 'a grant needs a reason');
select is((public.file_access_request((select app from ids),
    'SYNTHETIC escalation: check suspected forgery')
    ->> 'replayed')::boolean,
  false, 'the admin gets a grant for the case');
select is((public.file_access_request((select app from ids),
    'SYNTHETIC escalation: second ask') ->> 'replayed')::boolean,
  true, 'a live grant is reused');
select ok(public.review_file_access((select prc_file from ids))
    like '00000000-0000-4000-a000-00000000000a/%',
  'with a grant the admin opens a clean file');
select throws_ok($$ select public.credentials_assign(
    (select app from ids), (select admin from ids)) $$,
  'CD400', 'invalid_reviewer',
  'an admin without the reviewer role cannot be assigned');
reset role;

select ok((select (details ->> 'grant_id') is not null
    from public.audit_events
    where action = 'file.staff_access'
      and actor_id = '00000000-0000-4000-a000-0000000000ad'),
  'the access event names the grant');
select ok((select expires_at <= now() + interval '60 minutes'
    from public.file_access_grants), 'the grant is time-limited');

select pg_temp.act_as('00000000-0000-4000-a000-0000000000c1');
select throws_ok($$ select public.file_access_request(
    (select app from ids), 'SYNTHETIC escalation request') $$,
  'CD403', 'ops_admin_only', 'reviewers do not request grants');
select throws_ok($$ select public.credentials_reject_application(
    (select app from ids), (select app_version from ids),
    'forgery_confirmed', 'SYNTHETIC reason', null, 'pgtap-rej-0') $$,
  'CD403', 'ops_admin_only', 'reviewers cannot reject the application');
select is((select count(*)::int from public.file_access_grants), 0,
  'reviewers do not see admin grants');
reset role;

select pg_temp.act_as('00000000-0000-4000-a000-0000000000c2');
select throws_ok($$ select public.credentials_reject_application(
    (select app from ids), (select app_version from ids),
    'forgery_confirmed', 'SYNTHETIC reason', null, 'pgtap-rej-1') $$,
  'CD404', 'not_found', 'unrelated staff get 404');
reset role;

-- OD-29: whole-application rejection ---
select pg_temp.act_as('00000000-0000-4000-a000-0000000000ad');
select throws_ok($$ select public.credentials_reject_application(
    (select app from ids), (select app_version from ids),
    'looks_odd', 'SYNTHETIC reason', null, 'pgtap-rej-2') $$,
  'CD400', 'invalid_reason_code', 'only documented reason codes');
select throws_ok($$ select public.credentials_reject_application(
    (select app from ids), (select app_version from ids),
    'forgery_confirmed', ' ', null, 'pgtap-rej-3') $$,
  'CD400', 'worker_reason_required', 'the worker gets a reason');
select is((public.credentials_reject_application(
    (select app from ids), (select app_version from ids),
    'forgery_confirmed', 'SYNTHETIC: the licence could not be verified '
    || 'with the issuer.', 'SYNTHETIC internal note', 'pgtap-rej-4')
    ->> 'replayed')::boolean,
  false, 'the admin rejects the application');
select throws_ok($$ select public.review_file_access(
    (select prc_file from ids)) $$,
  'CD403', 'escalation_required', 'the grant ends with the case');
reset role;

select is((select status from public.applications
    where id = (select app from ids)), 'rejected',
  'the application is rejected');
select is((select status from public.review_cases
    where id = '00000000-0000-4000-9000-000000000001'), 'closed',
  'the case is closed');

-- Worker: reason visible, reconsideration ---
select pg_temp.act_as('00000000-0000-4000-a000-00000000000a');
select is((select reason_code from public.worker_review_decisions
    where decision = 'reject_application'),
  'forgery_confirmed', 'the worker sees the reason code');
select throws_ok($$ select public.reconsideration_request(
    (select app from ids), 'too short', 'pgtap-rec-0') $$,
  'CD400', 'message_required', 'a request needs a message');
insert into req
select (r ->> 'request_id')::uuid, (r ->> 'version')::int
from (select public.reconsideration_request((select app from ids),
  'SYNTHETIC: the issuer confirmed my licence by letter.',
  'pgtap-rec-1') as r) x;
select throws_ok($$ select public.reconsideration_request(
    (select app from ids), 'SYNTHETIC: asking a second time.',
    'pgtap-rec-2') $$,
  'CD409', 'reconsideration_exists', 'one request per rejection');
reset role;

select pg_temp.act_as('00000000-0000-4000-a000-0000000000c2');
select throws_ok($$ select public.reconsideration_decide(
    (select id from req), 1, 'reopened', 'SYNTHETIC', 'pgtap-rd-0') $$,
  'CD404', 'not_found', 'reviewers cannot decide reconsideration');
reset role;

select pg_temp.act_as('00000000-0000-4000-a000-0000000000ad');
select throws_ok($$ select public.reconsideration_decide(
    (select id from req), (select version from req) + 1, 'reopened',
    'SYNTHETIC', 'pgtap-rd-1') $$,
  'CD409', 'version_mismatch', 'a stale version is refused');
select is((public.reconsideration_decide((select id from req),
    (select version from req), 'reopened',
    'SYNTHETIC: we will review the issuer letter.', 'pgtap-rd-2')
    ->> 'application_status'),
  'in_review', 'reopening puts the pending items back in review');
select is((public.reconsideration_decide((select id from req),
    (select version from req), 'reopened', 'SYNTHETIC', 'pgtap-rd-2')
    ->> 'replayed')::boolean,
  true, 'a repeated key returns the first result');
reset role;

select is((select count(*)::int from public.review_cases
    where application_id = (select app from ids)
      and case_kind = 'credentials' and status = 'open'),
  1, 'a new credentials case is open');

select * from finish();
rollback;
