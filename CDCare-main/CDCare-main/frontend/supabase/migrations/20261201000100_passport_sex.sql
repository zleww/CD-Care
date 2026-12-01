-- Sex as printed on the passport (OD-41, reopened 2026-12-01). Visa and
-- employer forms abroad ask for it. Handled as sensitive personal
-- information under RA 10173, so it lives in its own table, apart from
-- worker_profiles: only the worker reads or writes it. Reviewers and
-- Ops admins can read worker_profiles for their cases but not this.
-- Employer sharing, if ever, needs the consent flow first (OD-14).

create table public.worker_passport_details (
  user_id uuid primary key
    references public.worker_profiles (user_id) on delete cascade,
  sex text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The two markers a Philippine passport prints (M, F).
  constraint worker_passport_details_sex_values
    check (sex in ('male', 'female'))
);

create trigger worker_passport_details_updated_at
  before update on public.worker_passport_details
  for each row execute function private.set_updated_at();

-- Default deny, then own row only. No staff policy on purpose.
revoke all on public.worker_passport_details from anon, authenticated;
grant select, delete on public.worker_passport_details to authenticated;
grant insert (user_id, sex) on public.worker_passport_details
  to authenticated;
grant update (sex) on public.worker_passport_details to authenticated;

alter table public.worker_passport_details enable row level security;

create policy worker_passport_details_select_self
  on public.worker_passport_details
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy worker_passport_details_insert_self
  on public.worker_passport_details
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy worker_passport_details_update_self
  on public.worker_passport_details
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy worker_passport_details_delete_self
  on public.worker_passport_details
  for delete to authenticated
  using (user_id = (select auth.uid()));
