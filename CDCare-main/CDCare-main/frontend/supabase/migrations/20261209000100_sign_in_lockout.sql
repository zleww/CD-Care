-- Sign-in lockout: after 5 wrong tries for one email from one network,
-- sign-in for that pair is locked for 5 minutes. Kept in Postgres so
-- every server instance sees the same count (OD-18 for sign-in).
--
-- key is sha256(ip | email) made by the server, so no raw email or IP
-- is stored. Unknown emails count the same as wrong passwords, so the
-- lock never shows whether an account exists.

create table public.sign_in_failures (
  key text primary key check (key ~ '^[0-9a-f]{64}$'),
  failures integer not null default 0,
  first_failed_at timestamptz not null default now(),
  locked_until timestamptz
);

alter table public.sign_in_failures enable row level security;
-- No policies: only the security definer functions below touch it.
revoke all on public.sign_in_failures from public, anon, authenticated;

-- Seconds left on the lock, or 0 when sign-in may be tried.
create function public.sign_in_lock_seconds(p_key text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(max(ceil(extract(epoch from
    (f.locked_until - now())))::integer), 0)
  from public.sign_in_failures f
  where f.key = p_key and f.locked_until > now();
$$;

-- Counts one wrong try. Returns the lock in seconds when this try
-- reached the limit, else 0. Tries older than p_window start over.
create function public.sign_in_record_failure(
  p_key text,
  p_limit integer default 5,
  p_window interval default interval '15 minutes',
  p_lock interval default interval '5 minutes'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.sign_in_failures;
begin
  -- Old rows are useless after the window; keep the table small.
  delete from public.sign_in_failures
  where first_failed_at < now() - interval '1 day'
    and (locked_until is null or locked_until < now());

  insert into public.sign_in_failures as f (key, failures)
  values (p_key, 1)
  on conflict (key) do update set
    failures = case
      when f.first_failed_at < now() - p_window
        or f.locked_until <= now() then 1
      else f.failures + 1 end,
    first_failed_at = case
      when f.first_failed_at < now() - p_window
        or f.locked_until <= now() then now()
      else f.first_failed_at end,
    locked_until = case
      when f.locked_until <= now() then null
      else f.locked_until end
  returning * into v_row;

  if v_row.failures >= p_limit then
    update public.sign_in_failures
    set locked_until = now() + p_lock
    where key = p_key;
    return ceil(extract(epoch from p_lock))::integer;
  end if;
  return 0;
end;
$$;

-- A right password clears the count.
create function public.sign_in_clear_failures(p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.sign_in_failures where key = p_key;
$$;

revoke all on function
  public.sign_in_lock_seconds(text),
  public.sign_in_record_failure(text, integer, interval, interval),
  public.sign_in_clear_failures(text)
  from public, anon, authenticated;
grant execute on function
  public.sign_in_lock_seconds(text),
  public.sign_in_record_failure(text, integer, interval, interval),
  public.sign_in_clear_failures(text)
  to service_role;
