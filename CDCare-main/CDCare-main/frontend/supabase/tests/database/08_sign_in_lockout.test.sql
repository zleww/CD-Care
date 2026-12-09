-- Sign-in lockout: 5 wrong tries lock for 5 minutes; a right password
-- clears the count; only the server (service_role) may call it.
begin;
select plan(9);

create function pg_temp.k() returns text language sql
as $$ select repeat('a', 64) $$;

select is(public.sign_in_lock_seconds(pg_temp.k()), 0, 'not locked at start');
select is(public.sign_in_record_failure(pg_temp.k()), 0, 'try 1 not locked');
select is(public.sign_in_record_failure(pg_temp.k()), 0, 'try 2 not locked');
select is(public.sign_in_record_failure(pg_temp.k()), 0, 'try 3 not locked');
select is(public.sign_in_record_failure(pg_temp.k()), 0, 'try 4 not locked');
select is(public.sign_in_record_failure(pg_temp.k()), 300,
  'try 5 locks for 5 minutes');
select ok(public.sign_in_lock_seconds(pg_temp.k()) between 295 and 300,
  'lock is reported');

-- An expired lock starts the count over.
update public.sign_in_failures
  set locked_until = now() - interval '1 second';
select is(public.sign_in_record_failure(pg_temp.k()), 0,
  'after the lock ends, the count starts again');

set local role authenticated;
select throws_ok($$select public.sign_in_clear_failures(repeat('b', 64))$$,
  '42501', null, 'signed-in users cannot clear the count');
reset role;

select * from finish();
rollback;
