-- Sex as on the passport: own row only (RA 10173). Staff who can read
-- worker_profiles for their cases still cannot read this table.
begin;
select plan(12);

create function pg_temp.act_as(p_user uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

select has_table('public', 'worker_passport_details', 'table exists');
select ok((select relrowsecurity from pg_class
  where oid = 'public.worker_passport_details'::regclass), 'RLS on');

-- Worker A writes their own.
select pg_temp.act_as('00000000-0000-4000-a000-00000000000a');
select lives_ok($$insert into public.worker_passport_details
  (user_id, sex) values ('00000000-0000-4000-a000-00000000000a',
  'female')$$, 'worker writes own');
select is((select sex from public.worker_passport_details),
  'female', 'worker reads own');
select throws_ok($$update public.worker_passport_details
  set sex = 'x'$$, '23514', null, 'only male or female');
select throws_ok($$insert into public.worker_passport_details
  (user_id, sex) values ('00000000-0000-4000-a000-00000000000b',
  'male')$$, '42501', null, 'cannot write someone else''s');
reset role;

-- Worker B.
select pg_temp.act_as('00000000-0000-4000-a000-00000000000b');
select is((select count(*)::int from public.worker_passport_details),
  0, 'other worker sees nothing');
reset role;

-- Assigned reviewer sees worker A's profile but not this.
select pg_temp.act_as('00000000-0000-4000-a000-0000000000c1');
select is((select count(*)::int from public.worker_profiles
  where user_id = '00000000-0000-4000-a000-00000000000a'), 1,
  'assigned reviewer reads the profile');
select is((select count(*)::int from public.worker_passport_details),
  0, 'assigned reviewer cannot read sex');
reset role;

-- Ops admin.
select pg_temp.act_as('00000000-0000-4000-a000-0000000000ad');
select is((select count(*)::int from public.worker_passport_details),
  0, 'ops admin cannot read sex');
update public.worker_passport_details set sex = 'male';
reset role;
select is((select sex from public.worker_passport_details
  where user_id = '00000000-0000-4000-a000-00000000000a'), 'female',
  'ops admin update changed nothing');

set local role anon;
select throws_ok($$select count(*) from public.worker_passport_details$$,
  '42501', null, 'anon cannot read');
reset role;

select * from finish();
rollback;
