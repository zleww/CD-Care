-- Synthetic seed for local development and tests only. No real people,
-- documents or employers. Runs on `supabase db reset`; never run it
-- against a shared or production project.
--
-- Every account uses the password: password123
--
--   worker.a@example.test            worker A (application in review)
--   worker.b@example.test            worker B (draft application)
--   reviewer.assigned@example.test   ops reviewer assigned to A's case
--   reviewer.other@example.test      ops reviewer, not assigned
--   admin@example.test               ops admin with file permission
--   employer@example.test            admin of an unrelated employer

-- Users ------------------------------------------------------------------

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token,
  email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated',
  'authenticated', u.email,
  extensions.crypt('password123', extensions.gen_salt('bf')),
  now(), '{"provider":"email","providers":["email"]}',
  jsonb_build_object('display_name', u.display_name),
  now(), now(), '', '', '', ''
from (values
  ('00000000-0000-4000-a000-00000000000a'::uuid,
    'worker.a@example.test', 'Worker A'),
  ('00000000-0000-4000-a000-00000000000b'::uuid,
    'worker.b@example.test', 'Worker B'),
  ('00000000-0000-4000-a000-0000000000c1'::uuid,
    'reviewer.assigned@example.test', 'Reviewer One'),
  ('00000000-0000-4000-a000-0000000000c2'::uuid,
    'reviewer.other@example.test', 'Reviewer Two'),
  ('00000000-0000-4000-a000-0000000000ad'::uuid,
    'admin@example.test', 'Ops Admin'),
  ('00000000-0000-4000-a000-0000000000e1'::uuid,
    'employer@example.test', 'Employer Admin')
) as u (id, email, display_name);

insert into auth.identities (
  provider_id, user_id, identity_data, provider,
  last_sign_in_at, created_at, updated_at
)
select u.id::text, u.id,
  jsonb_build_object('sub', u.id::text, 'email', u.email,
    'email_verified', true),
  'email', now(), now(), now()
from auth.users u
where u.email like '%@example.test';

-- Organisations and roles -------------------------------------------------

insert into public.organizations (id, kind, name, country_code, status,
  verified_at)
values
  ('00000000-0000-4000-b000-000000000001', 'cdcare_ops',
    'CD Care Operations', 'PH', 'active', now()),
  ('00000000-0000-4000-b000-000000000002', 'employer',
    'Sample Employer GmbH (synthetic)', 'DE', 'active', now());

insert into public.memberships (org_id, user_id, role,
  can_access_applicant_files, granted_by)
values
  ('00000000-0000-4000-b000-000000000001',
    '00000000-0000-4000-a000-0000000000ad', 'ops_admin', true, null),
  ('00000000-0000-4000-b000-000000000001',
    '00000000-0000-4000-a000-0000000000c1', 'ops_reviewer', false,
    '00000000-0000-4000-a000-0000000000ad'),
  ('00000000-0000-4000-b000-000000000001',
    '00000000-0000-4000-a000-0000000000c2', 'ops_reviewer', false,
    '00000000-0000-4000-a000-0000000000ad'),
  ('00000000-0000-4000-b000-000000000002',
    '00000000-0000-4000-a000-0000000000e1', 'employer_admin', false,
    '00000000-0000-4000-a000-0000000000ad');

insert into public.worker_profiles (user_id, first_name, last_name,
  date_of_birth, nationality, address_text, consent_version,
  consented_at)
values
  ('00000000-0000-4000-a000-00000000000a', 'Alex', 'Sample',
    '1996-04-12', 'PH', 'Synthetic address A', 'DRAFT-0', now()),
  ('00000000-0000-4000-a000-00000000000b', 'Bea', 'Sample',
    '1998-09-30', 'PH', 'Synthetic address B', 'DRAFT-0', now());

-- Both workers accepted the current DRAFT privacy notice, Terms and
-- processing consent (launch gate D-11).
insert into public.consent_records (user_id, kind, version)
select w.id, d.kind, d.version
from public.legal_documents d
cross join (values
  ('00000000-0000-4000-a000-00000000000a'::uuid),
  ('00000000-0000-4000-a000-00000000000b'::uuid)) as w (id)
where d.is_current;

-- Document types ------------------------------------------------------------
-- Taken from the prototype's vault list. Validity periods are left empty
-- until the owner confirms them.

insert into public.document_types (code, label, is_identity) values
  ('ph_gov_id', 'Philippine government-issued ID', true),
  ('passport', 'Passport (bio page)', true),
  ('police_clearance', 'NBI / police clearance', false),
  ('prc_license', 'PRC licence / board certificate', false),
  ('lang_german', 'German language certificate (B1/B2)', false),
  ('lang_english', 'IELTS Academic or OET result', false),
  ('lang_japanese', 'JLPT certificate', false),
  ('nmc_letter', 'NMC decision letter / registration', false),
  ('nclex', 'NCLEX-RN passing result', false),
  ('cgfns_visascreen', 'CGFNS VisaScreen certificate', false),
  ('ahpra_outcome', 'AHPRA assessment outcome letter', false),
  ('prometric', 'Prometric exam result (DHA / MOH / DOH)', false),
  ('diploma', 'College or university diploma', false),
  ('tor', 'Transcript of records', false),
  ('coe', 'Certificates of employment', false);

-- Requirement sets ----------------------------------------------------------
-- 18 sets, one per profession x destination, all DRAFT (OD-10). Nurse
-- sets carry the prototype's list so the owner has something to correct.
-- Caregiver and student sets are empty until the owner sends the lists.
-- Police clearance is optional everywhere until OD-01 is decided.

insert into public.requirement_sets (id, profession, destination,
  version, status, notes)
select
  case when p.code = 'nurse' and d.code = 'DE'
    then '00000000-0000-4000-c000-000000000001'::uuid
    else gen_random_uuid() end,
  p.code, d.code, 1, 'draft',
  case when p.code = 'nurse'
    then 'DRAFT from prototype list. Needs owner sign-off (OD-10).'
    else 'Empty. Awaiting document list from owner (OD-10).' end
from public.professions p
cross join public.destinations d
where p.active;

-- Items shared by every nurse set.
insert into public.requirement_items (set_id, document_type, stage,
  is_required, level, sort_order, worker_hint)
select s.id, i.document_type, i.stage, i.is_required, i.level,
  i.sort_order, i.worker_hint
from public.requirement_sets s
cross join (values
  ('ph_gov_id', 'intake', true, 1, 10,
    'PhilID, driver''s licence, UMID or passport bio page.'),
  ('passport', 'credentials', true, 1, 20, null),
  ('police_clearance', 'credentials', false, 1, 30,
    'Requirement under review (OD-01).'),
  ('prc_license', 'credentials', true, 1, 40, null),
  ('diploma', 'credentials', false, 2, 900, null),
  ('tor', 'credentials', false, 2, 910, null),
  ('coe', 'credentials', false, 2, 920, null)
) as i (document_type, stage, is_required, level, sort_order,
  worker_hint)
where s.profession = 'nurse';

-- Destination-specific nurse items from the prototype.
insert into public.requirement_items (set_id, document_type, stage,
  is_required, level, sort_order)
select s.id, i.document_type, 'credentials', true, 1, i.sort_order
from public.requirement_sets s
join (values
  ('DE', 'lang_german', 100),
  ('GB', 'nmc_letter', 100),
  ('GB', 'lang_english', 110),
  ('US', 'lang_english', 100),
  ('US', 'nclex', 110),
  ('US', 'cgfns_visascreen', 120),
  ('AU', 'ahpra_outcome', 100),
  ('JP', 'lang_japanese', 100),
  ('ME', 'prometric', 100)
) as i (destination, document_type, sort_order)
  on i.destination = s.destination
where s.profession = 'nurse';

-- One demo set is published so local applications can exist. This is
-- seed data only; it is not a sign-off of the real nurse x Germany list.
update public.requirement_sets
set status = 'published', published_at = now(),
  published_by = '00000000-0000-4000-a000-0000000000ad',
  notes = 'LOCAL DEMO ONLY. Published for synthetic data and tests. '
    || 'Not approved content (OD-10).'
where id = '00000000-0000-4000-c000-000000000001';

-- Applications --------------------------------------------------------------
-- Worker A: past intake, credentials under review.
-- Worker B: intake draft.

insert into public.applications (id, worker_id, profession, destination,
  requirement_set_id, stage, status, submitted_at)
values
  ('00000000-0000-4000-d000-00000000000a',
    '00000000-0000-4000-a000-00000000000a', 'nurse', 'DE',
    '00000000-0000-4000-c000-000000000001', 'credentials', 'in_review',
    now() - interval '2 days'),
  ('00000000-0000-4000-d000-00000000000b',
    '00000000-0000-4000-a000-00000000000b', 'nurse', 'DE',
    '00000000-0000-4000-c000-000000000001', 'intake', 'draft', null);

insert into public.eligibility_records (application_id, license_status,
  license_number, years_experience, english_level, english_evidence)
values
  ('00000000-0000-4000-d000-00000000000a', 'licensed', 'SYNTH-0001',
    4.5, 'B2', 'test'),
  ('00000000-0000-4000-d000-00000000000b', 'pending_board', null,
    0, 'B1', 'self_reported');

-- Checklist snapshot for worker A, copied from the frozen set.
insert into public.application_requirements (application_id,
  requirement_item_id, document_type, stage, is_required,
  needs_translation, validity_months, level, sort_order)
select '00000000-0000-4000-d000-00000000000a', ri.id, ri.document_type,
  ri.stage, ri.is_required, ri.needs_translation, ri.validity_months,
  ri.level, ri.sort_order
from public.requirement_items ri
where ri.set_id = '00000000-0000-4000-c000-000000000001';

-- Worker B's intake checklist (the ID document), as the intake
-- workflow creates it for new applications.
insert into public.application_requirements (application_id,
  requirement_item_id, document_type, stage, is_required,
  needs_translation, validity_months, level, sort_order)
select '00000000-0000-4000-d000-00000000000b', ri.id, ri.document_type,
  ri.stage, ri.is_required, ri.needs_translation, ri.validity_months,
  ri.level, ri.sort_order
from public.requirement_items ri
where ri.set_id = '00000000-0000-4000-c000-000000000001'
  and ri.stage = 'intake';

insert into public.credentials (id, application_requirement_id,
  application_id, worker_id)
select
  case ar.document_type
    when 'prc_license' then '00000000-0000-4000-e000-000000000001'::uuid
    when 'passport' then '00000000-0000-4000-e000-000000000002'::uuid
    else gen_random_uuid() end,
  ar.id, ar.application_id, '00000000-0000-4000-a000-00000000000a'
from public.application_requirements ar
where ar.application_id = '00000000-0000-4000-d000-00000000000a';

-- Two uploaded, scanned files. No real bytes exist behind them.
insert into public.credential_files (id, credential_id, version_no,
  storage_path, original_name, mime, size_bytes, sha256, upload_state,
  scan_state, uploaded_by, idempotency_key, completed_at)
values
  ('00000000-0000-4000-f000-000000000001',
    '00000000-0000-4000-e000-000000000001', 1,
    '00000000-0000-4000-a000-00000000000a/'
      || '00000000-0000-4000-e000-000000000001/'
      || '00000000-0000-4000-f000-000000000001',
    'prc-license.pdf', 'application/pdf', 182044, repeat('a', 64),
    'uploaded', 'clean', '00000000-0000-4000-a000-00000000000a',
    'seed-upload-1', now() - interval '3 days'),
  ('00000000-0000-4000-f000-000000000002',
    '00000000-0000-4000-e000-000000000002', 1,
    '00000000-0000-4000-a000-00000000000a/'
      || '00000000-0000-4000-e000-000000000002/'
      || '00000000-0000-4000-f000-000000000002',
    'passport.jpg', 'image/jpeg', 954112, repeat('b', 64),
    'uploaded', 'clean', '00000000-0000-4000-a000-00000000000a',
    'seed-upload-2', now() - interval '3 days');

update public.credentials
set current_file_id = '00000000-0000-4000-f000-000000000001',
  review_outcome = 'pending_review'
where id = '00000000-0000-4000-e000-000000000001';

update public.credentials
set current_file_id = '00000000-0000-4000-f000-000000000002',
  review_outcome = 'resubmission_requested',
  worker_reason = 'The bio page is cut off. Please upload the full page.'
where id = '00000000-0000-4000-e000-000000000002';

insert into storage.objects (bucket_id, name, owner)
select 'credentials', f.storage_path,
  '00000000-0000-4000-a000-00000000000a'
from public.credential_files f;

insert into public.submissions (application_id, kind, file_ids,
  submitted_by, idempotency_key, submitted_at)
values ('00000000-0000-4000-d000-00000000000a', 'credentials',
  array['00000000-0000-4000-f000-000000000001',
    '00000000-0000-4000-f000-000000000002']::uuid[],
  '00000000-0000-4000-a000-00000000000a', 'seed-submit-1',
  now() - interval '2 days');

-- Review ----------------------------------------------------------------------

insert into public.review_cases (id, application_id, case_kind, status,
  priority, opened_at)
values ('00000000-0000-4000-9000-000000000001',
  '00000000-0000-4000-d000-00000000000a', 'credentials', 'open', 2,
  now() - interval '2 days');

insert into public.review_assignments (case_id, reviewer_id,
  assigned_by)
values ('00000000-0000-4000-9000-000000000001',
  '00000000-0000-4000-a000-0000000000c1',
  '00000000-0000-4000-a000-0000000000ad');

insert into public.review_decisions (case_id, credential_id,
  credential_file_id, decision, worker_reason, internal_note,
  reviewer_id, idempotency_key)
values ('00000000-0000-4000-9000-000000000001',
  '00000000-0000-4000-e000-000000000002',
  '00000000-0000-4000-f000-000000000002', 'request_resubmission',
  'The bio page is cut off. Please upload the full page.',
  'SYNTHETIC internal note: corner cropped, MRZ unreadable.',
  '00000000-0000-4000-a000-0000000000c1', 'seed-decision-1');

insert into public.audit_events (actor_id, actor_role, action,
  entity_type, entity_id, details)
values
  ('00000000-0000-4000-a000-00000000000a', 'worker',
    'application.submitted', 'application',
    '00000000-0000-4000-d000-00000000000a',
    '{"stage":"credentials","submission":"seed-submit-1"}'),
  ('00000000-0000-4000-a000-0000000000ad', 'ops_admin',
    'case.assigned', 'review_case',
    '00000000-0000-4000-9000-000000000001',
    '{"reviewer_id":"00000000-0000-4000-a000-0000000000c1"}'),
  ('00000000-0000-4000-a000-0000000000c1', 'ops_reviewer',
    'credential.resubmission_requested', 'credential',
    '00000000-0000-4000-e000-000000000002',
    '{"file_id":"00000000-0000-4000-f000-000000000002"}');

insert into public.notifications (recipient_id, channel, template,
  payload, dedupe_key)
values ('00000000-0000-4000-a000-00000000000a', 'in_app',
  'credential.resubmission_requested',
  '{"credential_id":"00000000-0000-4000-e000-000000000002"}',
  'seed:decision-1:in_app');
