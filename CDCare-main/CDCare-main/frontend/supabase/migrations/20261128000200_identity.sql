-- Identity and access: profiles, worker_profiles, organizations,
-- memberships. See docs/03-erd.md and docs/04-permission-matrix.md.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  phone_e164 text,
  locale text not null default 'en',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_phone_format
    check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  constraint profiles_status_values
    check (status in ('active', 'suspended')),
  constraint profiles_display_name_len
    check (char_length(display_name) <= 120)
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- One profile per auth user, created on sign-up. Roles are never read
-- from user metadata; they come from memberships.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(
    new.raw_user_meta_data ->> 'display_name', ''), 120));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Worker personal data. Sensitive personal information (RA 10173).
create table public.worker_profiles (
  user_id uuid primary key references public.profiles (id)
    on delete cascade,
  first_name text not null,
  middle_name text,
  last_name text not null,
  date_of_birth date not null,
  nationality text not null default 'PH',
  address_text text,
  consent_version text,
  consented_at timestamptz,
  share_with_employers boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint worker_profiles_dob_past
    check (date_of_birth < current_date),
  constraint worker_profiles_consent_pair
    check ((consent_version is null) = (consented_at is null)),
  constraint worker_profiles_nationality_code
    check (nationality ~ '^[A-Z]{2}$')
);

create trigger worker_profiles_updated_at
  before update on public.worker_profiles
  for each row execute function private.set_updated_at();

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  name text not null,
  country_code text not null,
  status text not null default 'pending',
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organizations_kind_values check (
    kind in ('cdcare_ops', 'employer', 'school', 'translator')),
  constraint organizations_status_values
    check (status in ('pending', 'active', 'suspended')),
  constraint organizations_country_code
    check (country_code ~ '^[A-Z]{2}$')
);

-- Exactly one CD Care ops organisation.
create unique index organizations_one_ops
  on public.organizations (kind) where kind = 'cdcare_ops';
create index organizations_kind_status
  on public.organizations (kind, status);

create trigger organizations_updated_at
  before update on public.organizations
  for each row execute function private.set_updated_at();

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  user_id uuid not null references public.profiles (id),
  role text not null,
  can_access_applicant_files boolean not null default false,
  granted_by uuid references public.profiles (id),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint memberships_role_values check (role in (
    'employer_member', 'employer_admin', 'ops_reviewer', 'ops_admin',
    'school_coordinator', 'translator')),
  -- The applicant-file permission is only meaningful for ops admins.
  constraint memberships_file_permission_role check (
    not can_access_applicant_files or role = 'ops_admin'),
  constraint memberships_unique_role unique (org_id, user_id, role)
);

create index memberships_active_user
  on public.memberships (user_id) where revoked_at is null;
create index memberships_org_role on public.memberships (org_id, role);

-- Each role belongs to one kind of organisation.
create or replace function private.check_membership_org()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  org_kind text;
begin
  select o.kind into org_kind
  from public.organizations o where o.id = new.org_id;

  if (new.role in ('ops_reviewer', 'ops_admin')
        and org_kind <> 'cdcare_ops')
     or (new.role in ('employer_member', 'employer_admin')
        and org_kind <> 'employer')
     or (new.role = 'school_coordinator' and org_kind <> 'school')
     or (new.role = 'translator' and org_kind <> 'translator') then
    raise exception 'role % not allowed in % organisation',
      new.role, org_kind
      using errcode = 'check_violation';
  end if;

  if new.can_access_applicant_files
     and new.granted_by is not distinct from new.user_id then
    raise exception 'applicant-file permission cannot be self-granted'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger memberships_org_check
  before insert or update on public.memberships
  for each row execute function private.check_membership_org();
