-- Row level security. Default deny: every public table has RLS on, the
-- anon and authenticated roles get only the privileges listed here, and
-- policies repeat the ownership / assignment checks from
-- docs/04-permission-matrix.md. Workflow writes (submit, decide,
-- assign, publish) go through server functions in later slices, not
-- through direct table writes.

-- Helpers ----------------------------------------------------------------
-- security definer so policies can look up memberships and assignments
-- without recursive RLS. search_path is empty; every name is qualified.

create or replace function private.has_ops_role(roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.organizations o on o.id = m.org_id
    join public.profiles p on p.id = m.user_id
    where m.user_id = (select auth.uid())
      and m.role = any (roles)
      and m.revoked_at is null
      and o.kind = 'cdcare_ops'
      and o.status = 'active'
      and p.status = 'active'
  );
$$;

create or replace function private.is_ops_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_ops_role(array['ops_admin']);
$$;

create or replace function private.has_applicant_file_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.organizations o on o.id = m.org_id
    where m.user_id = (select auth.uid())
      and m.role = 'ops_admin'
      and m.can_access_applicant_files
      and m.revoked_at is null
      and o.kind = 'cdcare_ops'
      and o.status = 'active'
  );
$$;

-- True when the caller is active ops staff with a live assignment on a
-- case that is not closed.
create or replace function private.is_assigned_case(p_case_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_ops_role(array['ops_reviewer', 'ops_admin'])
    and exists (
      select 1
      from public.review_assignments ra
      join public.review_cases rc on rc.id = ra.case_id
      where ra.case_id = p_case_id
        and ra.reviewer_id = (select auth.uid())
        and ra.unassigned_at is null
        and rc.status <> 'closed'
    );
$$;

create or replace function private.is_assigned_application(p_app_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_ops_role(array['ops_reviewer', 'ops_admin'])
    and exists (
      select 1
      from public.review_assignments ra
      join public.review_cases rc on rc.id = ra.case_id
      where rc.application_id = p_app_id
        and ra.reviewer_id = (select auth.uid())
        and ra.unassigned_at is null
        and rc.status <> 'closed'
    );
$$;

create or replace function private.owns_application(p_app_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.applications a
    where a.id = p_app_id and a.worker_id = (select auth.uid())
  );
$$;

create or replace function private.can_read_application(p_app_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.owns_application(p_app_id)
    or private.is_ops_admin()
    or private.is_assigned_application(p_app_id);
$$;

-- Worker personal data is visible to a reviewer only through a case
-- they are assigned to.
create or replace function private.is_assigned_worker(p_worker_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.applications a
    where a.worker_id = p_worker_id
      and private.is_assigned_application(a.id)
  );
$$;

-- Intake answers are editable by the owner only in these states.
create or replace function private.intake_editable(p_app_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.applications a
    where a.id = p_app_id
      and a.worker_id = (select auth.uid())
      and a.stage = 'intake'
      and a.status in ('draft', 'action_required')
  );
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private
  to authenticated, service_role;

-- Privileges ---------------------------------------------------------------
-- Start from nothing, then grant the minimum. service_role keeps full
-- access for audited server functions.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.professions, public.destinations,
  public.document_types, public.requirement_sets,
  public.requirement_items
  to anon, authenticated;

grant select on public.profiles, public.worker_profiles,
  public.organizations, public.memberships, public.applications,
  public.eligibility_records, public.application_requirements,
  public.credentials, public.credential_files, public.submissions,
  public.review_cases, public.review_assignments,
  public.review_decisions, public.audit_events, public.notifications
  to authenticated;

grant update (display_name, phone_e164, locale)
  on public.profiles to authenticated;

-- Consent fields are recorded by the server consent flow, not here.
grant insert (user_id, first_name, middle_name, last_name,
  date_of_birth, nationality, address_text, share_with_employers)
  on public.worker_profiles to authenticated;
grant update (first_name, middle_name, last_name, date_of_birth,
  nationality, address_text, share_with_employers)
  on public.worker_profiles to authenticated;

grant insert (application_id, license_status, license_number,
  license_expires_on, years_experience, current_employer,
  english_level, english_evidence, willing_to_relocate)
  on public.eligibility_records to authenticated;
grant update (license_status, license_number, license_expires_on,
  years_experience, current_employer, english_level,
  english_evidence, willing_to_relocate)
  on public.eligibility_records to authenticated;

grant update (read_at) on public.notifications to authenticated;

-- Enable RLS everywhere --------------------------------------------------

alter table public.profiles enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.professions enable row level security;
alter table public.destinations enable row level security;
alter table public.document_types enable row level security;
alter table public.requirement_sets enable row level security;
alter table public.requirement_items enable row level security;
alter table public.applications enable row level security;
alter table public.eligibility_records enable row level security;
alter table public.application_requirements enable row level security;
alter table public.credentials enable row level security;
alter table public.credential_files enable row level security;
alter table public.submissions enable row level security;
alter table public.review_cases enable row level security;
alter table public.review_assignments enable row level security;
alter table public.review_decisions enable row level security;
alter table public.audit_events enable row level security;
alter table public.notifications enable row level security;

-- Identity ---------------------------------------------------------------

create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or private.is_ops_admin()
    or private.is_assigned_worker(id)
  );

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy worker_profiles_select on public.worker_profiles
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_ops_admin()
    or private.is_assigned_worker(user_id)
  );

create policy worker_profiles_insert_self on public.worker_profiles
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy worker_profiles_update_self on public.worker_profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy organizations_select on public.organizations
  for select to authenticated
  using (
    private.is_ops_admin()
    or exists (
      select 1 from public.memberships m
      where m.org_id = organizations.id
        and m.user_id = (select auth.uid())
        and m.revoked_at is null
    )
  );

create policy memberships_select on public.memberships
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_ops_admin());

-- Configuration ----------------------------------------------------------

create policy professions_read on public.professions
  for select to anon, authenticated using (true);

create policy destinations_read on public.destinations
  for select to anon, authenticated using (true);

create policy document_types_read on public.document_types
  for select to anon, authenticated using (true);

create policy requirement_sets_read_published on public.requirement_sets
  for select to anon, authenticated
  using (status = 'published');

create policy requirement_sets_read_admin on public.requirement_sets
  for select to authenticated
  using (private.is_ops_admin());

create policy requirement_items_read_published
  on public.requirement_items
  for select to anon, authenticated
  using (exists (
    select 1 from public.requirement_sets s
    where s.id = requirement_items.set_id and s.status = 'published'
  ));

create policy requirement_items_read_admin on public.requirement_items
  for select to authenticated
  using (private.is_ops_admin());

-- Intake and credentials --------------------------------------------------

create policy applications_select on public.applications
  for select to authenticated
  using (private.can_read_application(id));

create policy eligibility_select on public.eligibility_records
  for select to authenticated
  using (private.can_read_application(application_id));

create policy eligibility_insert_owner on public.eligibility_records
  for insert to authenticated
  with check (private.intake_editable(application_id));

create policy eligibility_update_owner on public.eligibility_records
  for update to authenticated
  using (private.intake_editable(application_id))
  with check (private.intake_editable(application_id));

create policy application_requirements_select
  on public.application_requirements
  for select to authenticated
  using (private.can_read_application(application_id));

create policy credentials_select on public.credentials
  for select to authenticated
  using (private.can_read_application(application_id));

create policy credential_files_select on public.credential_files
  for select to authenticated
  using (exists (
    select 1 from public.credentials c
    where c.id = credential_files.credential_id
      and private.can_read_application(c.application_id)
  ));

create policy submissions_select on public.submissions
  for select to authenticated
  using (private.can_read_application(application_id));

-- Review -------------------------------------------------------------------
-- Workers have no access to these tables. They read decisions through
-- public.worker_review_decisions, which leaves out internal notes and
-- reviewer identity.

create policy review_cases_select on public.review_cases
  for select to authenticated
  using (private.is_ops_admin() or private.is_assigned_case(id));

create policy review_assignments_select on public.review_assignments
  for select to authenticated
  using (
    private.is_ops_admin()
    or (reviewer_id = (select auth.uid())
      and private.has_ops_role(array['ops_reviewer', 'ops_admin']))
  );

create policy review_decisions_select on public.review_decisions
  for select to authenticated
  using (private.is_ops_admin() or private.is_assigned_case(case_id));

create view public.worker_review_decisions
with (security_barrier = true)
as
  select d.id, rc.application_id, d.credential_id,
    d.credential_file_id, d.decision, d.worker_reason,
    d.decided_at, d.expires_at
  from public.review_decisions d
  join public.review_cases rc on rc.id = d.case_id
  join public.applications a on a.id = rc.application_id
  where a.worker_id = (select auth.uid());

comment on view public.worker_review_decisions is
  'Decisions on the caller''s own applications. No internal notes, '
  'no reviewer identity (shown to workers as CD Care Ops).';

revoke all on public.worker_review_decisions from anon, authenticated;
grant select on public.worker_review_decisions to authenticated;

-- Audit and notifications -------------------------------------------------

create policy audit_events_select_admin on public.audit_events
  for select to authenticated
  using (private.is_ops_admin());

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (recipient_id = (select auth.uid()));

create policy notifications_mark_read on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));
