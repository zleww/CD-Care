-- Credential vault functions and storage policies (migrations
-- 20261130000100 and 20261130000200): who may call them, and that the checks hold when
-- the app server is bypassed.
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

-- Worker B's intake ID item (seed).
create temporary table b_item on commit drop as
select ar.id from public.application_requirements ar
where ar.application_id = '00000000-0000-4000-d000-00000000000b'
  and ar.document_type = 'ph_gov_id';
grant select on b_item to authenticated;

-- Privileges ---
select ok(not has_function_privilege('anon',
  'public.vault_initiate_upload(uuid, text, text, integer, text)',
  'execute'), 'anon cannot start uploads');
select ok(not has_function_privilege('authenticated',
  'private.vault_expire_stale(uuid)', 'execute'),
  'signed-in users cannot run the expiry job');

-- Another worker ---
select pg_temp.act_as('00000000-0000-4000-a000-00000000000a');
select throws_ok($$
  select public.vault_initiate_upload((select id from b_item),
    'x.pdf', 'application/pdf', 100, 'pgtap-up-0')$$,
  'CD404', 'not_found', 'another worker cannot upload to the item');
select is(public.vault_file_access(
    '00000000-0000-4000-f000-000000000001'),
  '00000000-0000-4000-a000-00000000000a/'
    || '00000000-0000-4000-e000-000000000001/'
    || '00000000-0000-4000-f000-000000000001',
  'the owner gets the path of their own file');
select throws_ok($$
  select public.credentials_submit(
    '00000000-0000-4000-d000-00000000000a', 1, 'pgtap-csub-1')$$,
  'CD409', 'invalid_state', 'credentials submit refused while in review');
reset role;

select is((select count(*)::int from public.audit_events
  where action = 'file.signed_url_issued'
    and entity_id = '00000000-0000-4000-f000-000000000001'),
  1, 'issuing a file link writes an audit event');

-- Reviewers have no owner access ---
select pg_temp.act_as('00000000-0000-4000-a000-0000000000c1');
select throws_ok($$
  select public.vault_file_access(
    '00000000-0000-4000-f000-000000000001')$$,
  'CD404', 'not_found', 'the reviewer cannot use the owner file path');
reset role;

-- Owner (worker B, intake draft) ---
select pg_temp.act_as('00000000-0000-4000-a000-00000000000b');
select throws_ok($$
  select public.vault_initiate_upload((select id from b_item),
    'x.gif', 'image/gif', 100, 'pgtap-up-1')$$,
  'CD400', 'type_not_allowed', 'type outside the allow-list refused');
select throws_ok($$
  select public.vault_initiate_upload((select id from b_item),
    'x.pdf', 'application/pdf', 99999999, 'pgtap-up-2')$$,
  'CD400', 'size_not_allowed', 'size over the limit refused');
select throws_ok($$
  select public.vault_initiate_upload((select id from b_item),
    '../x.pdf', 'application/pdf', 100, 'pgtap-up-3')$$,
  'CD400', 'invalid_file_name', 'path characters in names refused');

create temporary table started on commit drop as
select public.vault_initiate_upload((select id from b_item),
  'id.pdf', 'application/pdf', 100, 'pgtap-up-4') as r;
select is((select r ->> 'upload_state' from started), 'initiated',
  'the owner starts an upload');
select is((select public.vault_initiate_upload((select id from b_item),
    'id.pdf', 'application/pdf', 100, 'pgtap-up-4') ->> 'file_id'),
  (select r ->> 'file_id' from started),
  'the same key returns the same file');

-- Storage insert policy: only the registered path.
select lives_ok($$
  insert into storage.objects (bucket_id, name)
  values ('credentials', (select r ->> 'storage_path' from started))$$,
  'the registered path accepts the object');
select throws_ok($$
  insert into storage.objects (bucket_id, name)
  values ('credentials',
    '00000000-0000-4000-a000-00000000000b/stray/x')$$,
  '42501', null, 'an unregistered path is refused');

grant select on started to service_role;
reset role;

-- Complete (app server, service role since migration 20261130000200)
-- records a failure instead of raising: the object has no size
-- metadata, so it does not match the declared size.
set local role service_role;
select is((select public.vault_complete_upload(
    '00000000-0000-4000-a000-00000000000b',
    ((select r ->> 'file_id' from started))::uuid, repeat('a', 64),
    'application/pdf') ->> 'failure_reason'),
  'size_mismatch', 'a mismatched object fails the upload');
reset role;

select is((select upload_state from public.credential_files
  where id = ((select r ->> 'file_id' from started))::uuid),
  'failed', 'the failed state is stored');

select * from finish();
rollback;
