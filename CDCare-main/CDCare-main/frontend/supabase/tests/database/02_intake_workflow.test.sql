-- Intake workflow functions (migration 20261129000100): who may call
-- them, and that state, version, audit and outbox are handled in the
-- database even when the app server is bypassed.
begin;
select plan(16);

create function pg_temp.act_as(p_user uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

-- Privileges ---
select ok(not has_function_privilege('anon',
  'public.intake_submit(uuid, integer, text)', 'execute'),
  'anon cannot call intake_submit');
select ok(has_function_privilege('authenticated',
  'public.intake_submit(uuid, integer, text)', 'execute'),
  'signed-in users can call intake_submit');
select ok(not has_function_privilege('authenticated',
  'private.audit(uuid, text, text, text, uuid, jsonb)', 'execute'),
  'signed-in users cannot write audit rows directly');
select ok(not has_function_privilege('authenticated',
  'private.lock_own_application(uuid, uuid)', 'execute'),
  'signed-in users cannot call the lock helpers');

-- Another worker ---
select pg_temp.act_as('00000000-0000-4000-a000-00000000000a');
select throws_ok($$
  select public.intake_save_draft(
    '00000000-0000-4000-d000-00000000000b', 1,
    '{"years_experience": 2}')$$,
  'CD404', 'not_found', 'another worker gets not_found');
reset role;

-- Unassigned reviewer ---
select pg_temp.act_as('00000000-0000-4000-a000-0000000000c2');
select throws_ok($$
  select public.intake_decide(
    '00000000-0000-4000-d000-00000000000b', 1, 'approve', null, null,
    'pgtap-key-1')$$,
  'CD404', 'not_found', 'unassigned reviewer gets not_found');
select throws_ok($$
  select public.intake_create_application('nurse', 'DE', 'direct')$$,
  'CD403', 'workers_only', 'staff cannot create applications');
reset role;

-- Owner (worker B, draft) ---
select pg_temp.act_as('00000000-0000-4000-a000-00000000000b');
select throws_ok($$
  select public.intake_save_draft(
    '00000000-0000-4000-d000-00000000000b', 7,
    '{"years_experience": 2}')$$,
  'CD409', 'version_mismatch', 'stale version is refused');
select throws_ok($$
  select public.intake_save_draft(
    '00000000-0000-4000-d000-00000000000b', 1,
    '{"worker_id": "x"}')$$,
  'CD400', 'invalid_answers', 'unknown answer keys are refused');
select is(public.intake_save_draft(
    '00000000-0000-4000-d000-00000000000b', 1,
    '{"years_experience": 2.5, "english_level": "B2"}'),
  2, 'save draft bumps the version once');
select throws_ok($$
  select public.intake_submit(
    '00000000-0000-4000-d000-00000000000b', 2, 'pgtap-submit-1')$$,
  'CD409', 'missing_required_items', 'submit needs the ID document');
select throws_ok($$
  select public.intake_create_application('nurse', 'DE', 'direct')$$,
  'CD409', 'application_exists', 'one live application per pathway');
select throws_ok($$
  select public.intake_create_application('caregiver', 'JP',
    'direct')$$,
  'CD409', 'no_published_requirements',
  'draft requirement sets cannot be applied to');
reset role;

select is((select years_experience from public.eligibility_records
  where application_id = '00000000-0000-4000-d000-00000000000b'),
  2.5::numeric(4, 1), 'answers saved');
select is((select details from public.audit_events
  where action = 'intake.draft_saved'
    and entity_id = '00000000-0000-4000-d000-00000000000b'),
  '{"fields": ["english_level", "years_experience"]}'::jsonb,
  'audit keeps field names, not answers');

-- Withdraw closes the application.
select pg_temp.act_as('00000000-0000-4000-a000-00000000000b');
select is(public.application_withdraw(
    '00000000-0000-4000-d000-00000000000b', 2),
  3, 'owner withdraws a draft');
reset role;

select * from finish();
rollback;
