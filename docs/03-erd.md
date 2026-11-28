# 03. Entity relationship design (Stage 0-1)

Status: DRAFT for owner review. Provider: Supabase Postgres
(see `decisions/0001-providers.md`). Retention periods are placeholders
until OD-06 is decided with an adviser.

## Conventions

- Primary keys: `uuid` (`gen_random_uuid()`). Users key off
  `auth.users.id`.
- Timestamps: `timestamptz`, `created_at default now()`,
  `updated_at` maintained by trigger.
- Enums as Postgres enum types or `text` + `check`. Lookups that the
  business may change (professions, destinations, document types) are
  tables, not enums.
- Every table in `public` has RLS enabled. No policy means deny.
- Rows that drive workflow have `version int not null default 1` for
  optimistic locking.
- Writes that change workflow state go through Postgres functions
  (one per action) so state change + decision + audit commit together.
- Idempotent actions store `idempotency_key text` with a unique index
  scoped to the actor.
- Soft delete is not used for workflow rows; corrections create new
  rows. Erasure requests are handled by a documented procedure (OD-06).

## Diagram

```mermaid
erDiagram
  auth_users ||--|| profiles : "has"
  profiles ||--o| worker_profiles : "is worker"
  profiles ||--o{ memberships : "belongs"
  organizations ||--o{ memberships : "has"

  professions ||--o{ requirement_sets : "for"
  destinations ||--o{ requirement_sets : "for"
  requirement_sets ||--o{ requirement_items : "lists"
  document_types ||--o{ requirement_items : "of type"

  worker_profiles ||--o{ applications : "owns"
  professions ||--o{ applications : "targets"
  destinations ||--o{ applications : "targets"
  requirement_sets ||--o{ applications : "applied version"
  applications ||--o| eligibility_records : "has"
  applications ||--o{ application_requirements : "snapshot"
  requirement_items ||--o{ application_requirements : "copied from"

  application_requirements ||--o| credentials : "fulfilled by"
  credentials ||--o{ credential_files : "versions"
  applications ||--o{ submissions : "sent"

  applications ||--o{ review_cases : "reviewed in"
  review_cases ||--o{ review_assignments : "assigned"
  profiles ||--o{ review_assignments : "reviewer"
  review_cases ||--o{ review_decisions : "records"
  credential_files ||--o{ review_decisions : "exact file"
  credentials ||--o{ review_decisions : "about"

  profiles ||--o{ audit_events : "actor"
  profiles ||--o{ notifications : "recipient"
```

## Tables

Ownership column names the role that owns the row's data. "Server" means
only `security definer` functions / service role write it.

### Identity and access

**profiles**: one row per `auth.users` row.
- Keys: `id uuid pk references auth.users on delete cascade`.
- Columns: `display_name`, `phone_e164 null`, `locale default 'en'`,
  `status ('active','suspended')`.
- Constraints: `phone_e164` matches `^\+[1-9][0-9]{7,14}$`.
- Indexes: pk only.
- Ownership: self (limited fields), ops admin.
- Retention: life of account + OD-06 period.

**worker_profiles**: worker-specific personal data.
- Keys: `user_id uuid pk references profiles`.
- Columns: `first_name`, `middle_name null`, `last_name`,
  `date_of_birth date`, `nationality`, `address_text`,
  `consent_version text`, `consented_at timestamptz`,
  `share_with_employers bool default false`.
- Constraints: `date_of_birth < current_date`; consent fields both set
  or both null.
- Indexes: pk.
- Ownership: worker. Sensitive personal information (RA 10173).
- Retention: OD-06.

**organizations**: employers, schools, translators, and the CD Care
ops organisation.
- Keys: `id pk`.
- Columns: `kind ('cdcare_ops','employer','school','translator')`,
  `name`, `country_code`, `status ('pending','active','suspended')`,
  `verified_at null`.
- Constraints: exactly one row with `kind = 'cdcare_ops'` (partial
  unique index).
- Indexes: `(kind, status)`.
- Ownership: ops admin; employer owner may edit profile fields.
- Retention: while active + OD-06.

**memberships**: a user's role inside one organisation. A user may hold
several memberships with different roles.
- Keys: `id pk`; unique `(org_id, user_id, role)`.
- Columns: `org_id fk`, `user_id fk`, `role` (`employer_member`,
  `employer_admin`, `ops_reviewer`, `ops_admin`, `school_coordinator`,
  `translator`), `can_access_applicant_files bool default false`,
  `granted_by fk profiles`, `revoked_at null`.
- Constraints: ops roles only in the `cdcare_ops` org; employer roles
  only in `employer` orgs (trigger check).
- Indexes: `(user_id) where revoked_at is null`, `(org_id, role)`.
- Ownership: ops admin. Users read their own.
- Retention: keep revoked rows for audit (OD-06).

Note: the assignment lists `memberships` and `role_assignments`. They are
merged here because each role is scoped to one organisation. The
separate applicant-file permission for admins is the
`can_access_applicant_files` flag. Workers have no membership; being a
worker means having a `worker_profiles` row.

### Configuration (requirements)

**professions**: `code pk` (`nurse`, `caregiver`, `student`,
`allied` inactive), `label`, `active bool`.

**destinations**: `code pk` (`DE`, `GB`, `US`, `AU`, `JP`, `ME`),
`label`, `active bool`. "Middle East" stays one destination until the
owner splits it (OD-11).

**document_types**: `code pk` (e.g. `ph_gov_id`, `passport`,
`prc_license`, `police_clearance`, `diploma`, `tor`, `coe`,
`lang_german`, `lang_english`, `nclex`, `nmc_letter`, ...), `label`,
`allowed_mime text[]`, `max_bytes int default 5242880`,
`default_validity_months int null`, `is_identity bool`.

**requirement_sets**: one versioned checklist per profession x
destination.
- Keys: `id pk`; unique `(profession, destination, version)`.
- Columns: `profession fk`, `destination fk`, `version int`,
  `status ('draft','published','retired')`, `published_at`,
  `published_by fk`, `notes`.
- Constraints: at most one `published` set per pair (partial unique
  index). Published sets are immutable (trigger blocks updates except
  `status -> retired`).
- Indexes: `(profession, destination) where status = 'published'`.
- Ownership: ops admin. Readable by any signed-in user.
- Retention: forever (needed to explain past reviews).

**requirement_items**: items in a set.
- Keys: `id pk`; unique `(set_id, document_type)`.
- Columns: `set_id fk`, `document_type fk`, `stage ('intake',
  'credentials')`, `is_required bool`, `needs_translation bool`,
  `validity_months int null`, `min_issue_age_days int null`,
  `level smallint (1 or 2)`, `sort_order`, `worker_hint text`.
- Indexes: `(set_id, sort_order)`.
- Police clearance is an ordinary item: whether it is required is
  decided per set (OD-01), never in code.

### Intake

**applications**: a worker's case for one profession x destination.
- Keys: `id pk`; `public_ref text unique` (e.g. `CD-26-000123`).
- Columns: `worker_id fk`, `profession fk`, `destination fk`,
  `source ('direct','cohort','referral')`, `source_ref text null`,
  `requirement_set_id fk` (frozen at creation), `stage`,
  `status`, `verification_level smallint default 0`,
  `verification_expires_at null`, `submitted_at null`,
  `decided_at null`, `version int`.
- Constraints: unique `(worker_id, profession, destination)
  where status not in ('withdrawn','rejected')`; stage/status pair
  check (see `05-status-transitions.md`).
- Indexes: `(worker_id)`, `(stage, status, submitted_at)` for queues.
- Ownership: worker owns; writes only via server functions.
- Retention: OD-06 (proposed: 5 years after last activity, DRAFT).

**eligibility_records**: answers captured at intake.
- Keys: `application_id pk fk`.
- Columns: `license_status ('licensed','pending_board','none')`,
  `license_number null`, `license_expires_on null`,
  `years_experience numeric(4,1)`, `current_employer null`,
  `english_level ('A1'..'C2', 'unknown')`,
  `english_evidence ('test','self_reported')`,
  `willing_to_relocate bool`, `updated_at`.
- Constraints: `years_experience between 0 and 60`.
- Ownership: worker while draft or info requested; read-only after.
- Retention: same as application.

**intake_decisions**: kept in `review_decisions` with
`case_kind = 'intake'` (one decision table, same audit path).

**cohorts / invitations / referrals**: deferred until OD-04 is decided.
`applications.source_ref` holds a code until then.

### Requirements applied to an application

**application_requirements**: snapshot of items when the checklist is
generated, so later rule changes do not alter the review context.
- Keys: `id pk`; unique `(application_id, requirement_item_id)`.
- Columns: copied `document_type`, `stage`, `is_required`,
  `needs_translation`, `validity_months`, `level`, `sort_order`.
- Ownership: server writes; worker and assigned ops read.
- Retention: same as application.

### Credentials

**credentials**: the logical document for one requirement.
- Keys: `id pk`; unique `(application_requirement_id)`.
- Columns: `application_id fk`, `worker_id fk` (denormalised for RLS),
  `current_file_id fk null`, `review_outcome`
  (`not_submitted`,`pending_review`,`verified`,`rejected`,
  `resubmission_requested`), `worker_reason text null`,
  `verified_at null`, `expires_at null`, `version int`.
- Indexes: `(worker_id)`, `(application_id)`,
  `(review_outcome) where review_outcome = 'pending_review'`.
- Ownership: worker owns; outcome set only by review functions.

**credential_files**: one row per uploaded version.
- Keys: `id pk`; unique `(credential_id, version_no)`;
  unique `storage_path`.
- Columns: `credential_id fk`, `version_no int`, `storage_path`
  (`{worker_id}/{credential_id}/{file_id}`), `original_name`,
  `mime`, `size_bytes`, `sha256 char(64) null`,
  `upload_state ('initiated','uploaded','failed','expired')`,
  `scan_state ('not_scanned','pending','clean','infected','error')`,
  `uploaded_by fk`, `initiated_at`, `completed_at null`,
  `superseded_at null`, `idempotency_key`.
- Constraints: `size_bytes <= document_types.max_bytes` (checked in
  the complete function); mime in the allow-list.
- Indexes: `(credential_id, version_no desc)`, `(scan_state) where
  scan_state = 'pending'`.
- Retention: previous versions kept for decision history; purge per
  OD-06. File contents never logged.

**submissions**: one row per worker "send to Ops" action.
- Keys: `id pk`; unique `(application_id, idempotency_key)`.
- Columns: `application_id fk`, `kind ('intake','credentials',
  'resubmission')`, `file_ids uuid[]` (exact versions sent),
  `submitted_by fk`, `submitted_at`.
- Purpose: retry safety and a record of exactly what was submitted.

### Review and operations

**review_cases**: a unit of ops work.
- Keys: `id pk`.
- Columns: `application_id fk`, `case_kind ('intake','credentials')`,
  `status ('open','waiting_on_worker','closed')`,
  `priority smallint default 3`, `opened_at`, `closed_at null`,
  `version int`.
- Constraints: one open case per `(application_id, case_kind)`
  (partial unique index).
- Indexes: `(status, priority, opened_at)`.

**review_assignments**
- Keys: `id pk`; unique `(case_id) where unassigned_at is null`.
- Columns: `case_id fk`, `reviewer_id fk profiles`, `assigned_by fk`,
  `assigned_at`, `unassigned_at null`.
- Indexes: `(reviewer_id) where unassigned_at is null`.

**review_decisions**: append-only.
- Keys: `id pk`; unique `(reviewer_id, idempotency_key)`.
- Columns: `case_id fk`, `credential_id fk null`,
  `credential_file_id fk null` (exact file version),
  `decision` (`approve`,`reject`,`request_info` for intake;
  `verify`,`reject`,`request_resubmission` for credentials),
  `worker_reason text null`, `internal_note text null`,
  `reviewer_id fk`, `decided_at`, `expires_at null`.
- Constraints: credential decisions require `credential_file_id`;
  `reject` and `request_*` require `worker_reason`; no update/delete
  (trigger).
- Workers read through a view that omits `internal_note`.

**audit_events**: append-only.
- Keys: `id bigint identity pk`.
- Columns: `occurred_at`, `actor_id null`, `actor_role`, `action`
  (e.g. `application.submitted`, `credential.verified`,
  `file.signed_url_issued`), `entity_type`, `entity_id`,
  `request_id`, `details jsonb` (ids and state names only, never
  file content or free-text personal data).
- Indexes: `(entity_type, entity_id, occurred_at)`,
  `(actor_id, occurred_at)`.
- Ownership: insert only via server functions; read by ops admin.
- Retention: OD-06 (proposed longer than application data, DRAFT).

**notifications**: outbox, filled after commit.
- Keys: `id pk`; unique `dedupe_key` (e.g.
  `decision:{decision_id}:email`).
- Columns: `recipient_id fk`, `channel ('in_app','email')`,
  `template`, `payload jsonb`, `status ('queued','sent','failed')`,
  `attempts int`, `created_at`, `sent_at null`, `read_at null`.
- Indexes: `(recipient_id, read_at)`, `(status, created_at)`.

### Later (not Stage 0-1)

`job_posts`, `placement_inquiries`, `candidate_cards` view (slice 3b);
cohorts, referrals, translation tasks, readiness, matching (later
releases). They are left out of the first migrations.
