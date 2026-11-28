-- Schema checks that do not depend on a signed-in user.
begin;
select plan(9);

select is(
  (select count(*)::int from pg_tables
   where schemaname = 'public' and not rowsecurity),
  0, 'every public table has RLS enabled');

select is(
  (select count(*)::int from public.requirement_sets),
  18, 'one requirement set per profession x destination');

select is(
  (select count(*)::int from public.requirement_sets
   where status = 'published'),
  1, 'only the local demo set is published');

select throws_ok(
  $$update public.requirement_sets set notes = 'x'
    where status = 'published'$$,
  '23514', null, 'published requirement sets are frozen');

select throws_ok(
  $$insert into public.requirement_items (set_id, document_type)
    select id, 'nclex' from public.requirement_sets
    where status = 'published'$$,
  '23514', null, 'items of a published set are frozen');

select throws_ok(
  $$update public.review_decisions set internal_note = 'edited'$$,
  '42501', null, 'review decisions are append-only');

select throws_ok(
  $$delete from public.audit_events$$,
  '42501', null, 'audit events are append-only');

select throws_ok(
  $$insert into public.memberships (org_id, user_id, role)
    values ('00000000-0000-4000-b000-000000000002',
      '00000000-0000-4000-a000-0000000000c2', 'ops_admin')$$,
  '23514', null, 'ops roles only exist in the ops organisation');

-- A failed scan changes file state only, never the review outcome.
update public.credential_files set scan_state = 'infected'
where id = '00000000-0000-4000-f000-000000000001';
select is(
  (select review_outcome from public.credentials
   where id = '00000000-0000-4000-e000-000000000001'),
  'pending_review', 'infected scan leaves review outcome untouched');

select * from finish();
rollback;
