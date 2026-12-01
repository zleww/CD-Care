-- Consent gate (D-11): workers must hold a live acceptance of every
-- current required document before their data is processed.
begin;
select plan(19);

create function pg_temp.act_as(p_user uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

select is((select count(*)::int from public.legal_documents
  where is_current), 3, 'three current documents');
select ok(private.has_current_consent(
  '00000000-0000-4000-a000-00000000000a'), 'seeded worker consented');

-- Worker B withdraws consent. Their draft application is closed
-- first, so a new one would otherwise be allowed.
update public.applications set status = 'withdrawn'
  where worker_id = '00000000-0000-4000-a000-00000000000b';
select pg_temp.act_as('00000000-0000-4000-a000-00000000000b');
select is((select count(*)::int from public.consent_records), 3,
  'worker reads own consent rows');
select is(public.consent_withdraw(), 3, 'withdraw marks three rows');
select throws_ok($$update public.worker_profiles
  set address_text = 'x'$$, 'CD403', 'consent_required',
  'profile edit blocked after withdrawal');
select throws_ok($$
  select public.intake_create_application('nurse', 'DE', 'direct')$$,
  'CD403', 'consent_required', 'new application blocked');
select throws_ok($$insert into public.worker_passport_details
  (user_id, sex) values ('00000000-0000-4000-a000-00000000000b',
  'male')$$, 'CD403', 'consent_required', 'sex blocked');
select throws_ok($$
  select public.consent_accept('old', '2026-12-01-draft',
    '2026-12-01-draft')$$,
  'CD409', 'consent_outdated', 'stale version refused');
select is((select count(*)::int from public.consent_records
  where withdrawn_at is null), 0, 'stale accept wrote nothing');
select lives_ok($$
  select public.consent_accept('2026-12-01.2-draft',
    '2026-12-01.2-draft', '2026-12-01-draft')$$,
  'accept current versions');
select lives_ok($$
  select public.consent_accept('2026-12-01.2-draft',
    '2026-12-01.2-draft', '2026-12-01-draft')$$,
  'accepting twice is a no-op');
select is((select count(*)::int from public.consent_records), 6,
  'history kept: 3 withdrawn plus 3 live');
select lives_ok($$update public.worker_profiles
  set address_text = 'Synthetic address B'$$, 'edit allowed again');
select throws_ok($$insert into public.consent_records
  (user_id, kind, version) values
  ('00000000-0000-4000-a000-00000000000b', 'terms',
  '2026-12-01-draft')$$, '42501', null, 'no direct insert');
reset role;

-- Staff cannot consent and see nobody's records.
select pg_temp.act_as('00000000-0000-4000-a000-0000000000ad');
select throws_ok($$
  select public.consent_accept('2026-12-01-draft', '2026-12-01-draft',
    '2026-12-01-draft')$$, 'CD403', 'workers_only',
  'staff cannot consent');
select is((select count(*)::int from public.consent_records), 0,
  'ops admin reads no consent rows');
reset role;

-- A new current version requires acceptance again.
update public.legal_documents set is_current = false
  where kind = 'terms';
insert into public.legal_documents (kind, version, is_current)
  values ('terms', '2027-01-01-draft', true);
select ok(not private.has_current_consent(
  '00000000-0000-4000-a000-00000000000a'), 'new Terms need consent');

set local role anon;
select is((select count(*)::int from public.legal_documents), 6,
  'anon reads document versions');
select throws_ok($$select public.retention_report()$$, '42501', null,
  'anon cannot run the retention report');
reset role;

select * from finish();
rollback;
