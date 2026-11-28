-- Access checks for one worker's application and files
-- (docs/04-permission-matrix.md, acceptance check).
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

-- Counts every row of worker A's case visible to the current role.
create function pg_temp.visible_case_rows()
returns int
language sql
as $$
  select (
    (select count(*) from public.applications
     where id = '00000000-0000-4000-d000-00000000000a')
    + (select count(*) from public.eligibility_records
       where application_id = '00000000-0000-4000-d000-00000000000a')
    + (select count(*) from public.application_requirements
       where application_id = '00000000-0000-4000-d000-00000000000a')
    + (select count(*) from public.credentials
       where application_id = '00000000-0000-4000-d000-00000000000a')
    + (select count(*) from public.credential_files
       where storage_path like '00000000-0000-4000-a000-00000000000a/%')
    + (select count(*) from storage.objects
       where name like '00000000-0000-4000-a000-00000000000a/%')
    + (select count(*) from public.review_decisions)
    + (select count(*) from public.worker_profiles
       where user_id = '00000000-0000-4000-a000-00000000000a')
  )::int;
$$;

grant execute on function pg_temp.visible_case_rows() to authenticated;

-- Anonymous ---
set local role anon;
select is((select count(*)::int from public.requirement_sets), 1,
  'anon sees only the published set');
select throws_ok($$select count(*) from public.applications$$,
  '42501', null, 'anon cannot read applications');
reset role;

-- Worker B (other worker) ---
select pg_temp.act_as('00000000-0000-4000-a000-00000000000b');
select is(pg_temp.visible_case_rows(), 0,
  'other worker sees nothing of worker A''s case');
select is((select count(*)::int from public.applications), 1,
  'other worker sees only their own application');
select is((select count(*)::int from public.worker_review_decisions), 0,
  'other worker sees no decisions on worker A''s case');
select throws_ok(
  $$insert into public.applications (worker_id, profession,
    destination, requirement_set_id)
    values ('00000000-0000-4000-a000-00000000000b', 'nurse', 'DE',
      '00000000-0000-4000-c000-000000000001')$$,
  '42501', null, 'workers cannot write applications directly');
select is((select count(*)::int from public.requirement_sets), 1,
  'workers see only published sets');
reset role;

-- Unrelated employer ---
select pg_temp.act_as('00000000-0000-4000-a000-0000000000e1');
select is(pg_temp.visible_case_rows(), 0,
  'unrelated employer sees nothing of worker A''s case');
select is((select count(*)::int from public.organizations), 1,
  'employer sees only their own organisation');
select is((select count(*)::int from public.audit_events), 0,
  'employer cannot read audit events');
reset role;

-- Unassigned reviewer ---
select pg_temp.act_as('00000000-0000-4000-a000-0000000000c2');
select is(pg_temp.visible_case_rows(), 0,
  'unassigned reviewer sees nothing of worker A''s case');
select is((select count(*)::int from public.review_cases), 0,
  'unassigned reviewer sees no cases');
select is((select count(*)::int from public.profiles), 1,
  'unassigned reviewer sees only their own profile');
reset role;

-- Assigned reviewer ---
select pg_temp.act_as('00000000-0000-4000-a000-0000000000c1');
select is((select count(*)::int from public.applications), 1,
  'assigned reviewer reads the assigned application only');
select is((select count(*)::int from public.credential_files), 2,
  'assigned reviewer reads file metadata');
select is((select count(*)::int from storage.objects), 0,
  'assigned reviewer has no direct storage access');
select is(
  (select internal_note from public.review_decisions limit 1),
  'SYNTHETIC internal note: corner cropped, MRZ unreadable.',
  'assigned reviewer sees the internal note');
select is((select count(*)::int from public.worker_profiles), 1,
  'assigned reviewer reads the assigned worker''s profile');
select is((select count(*)::int from public.audit_events), 0,
  'reviewers cannot read audit events');
reset role;

-- Unassigning removes access.
update public.review_assignments set unassigned_at = now()
where reviewer_id = '00000000-0000-4000-a000-0000000000c1';
select pg_temp.act_as('00000000-0000-4000-a000-0000000000c1');
select is(pg_temp.visible_case_rows(), 0,
  'reviewer loses access once unassigned');
reset role;

-- Ops admin ---
select pg_temp.act_as('00000000-0000-4000-a000-0000000000ad');
select is((select count(*)::int from public.applications), 2,
  'ops admin reads all applications');
select is((select count(*)::int from public.audit_events), 3,
  'ops admin reads audit events');
reset role;

-- Worker A (owner) ---
select pg_temp.act_as('00000000-0000-4000-a000-00000000000a');
select is((select count(*)::int from public.credentials), 8,
  'owner reads their whole checklist');
select is((select count(*)::int from storage.objects), 2,
  'owner reads their own storage objects');
select is((select count(*)::int from public.review_decisions), 0,
  'owner cannot read the decisions table (internal notes)');
select is((select count(*)::int from public.worker_review_decisions), 1,
  'owner reads decisions through the worker view');
select hasnt_column('public', 'worker_review_decisions',
  'internal_note', 'worker view has no internal note');
select throws_ok(
  $$update public.credentials set review_outcome = 'verified'$$,
  '42501', null, 'owner cannot set a review outcome');
select is_empty(
  $$update public.eligibility_records set years_experience = 9
    returning 1$$,
  'owner cannot edit intake answers after intake');
reset role;

-- Worker B may edit intake answers while the application is a draft.
select pg_temp.act_as('00000000-0000-4000-a000-00000000000b');
select results_eq(
  $$update public.eligibility_records set years_experience = 1
    returning years_experience$$,
  $$values (1.0::numeric)$$,
  'owner edits intake answers in draft');
reset role;

select * from finish();
rollback;
