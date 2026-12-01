# Database (Supabase)

Schema, row level security, storage bucket and synthetic seed for
Stage 0-1. Design: `docs/03-erd.md`, `docs/04-permission-matrix.md`,
`docs/05-status-transitions.md` at the repo root.

## Run locally

Needs Docker and the Supabase CLI (`npx supabase` works).

```bash
cd CDCare-main/CDCare-main/frontend
npx supabase start          # first run pulls images
npx supabase db reset       # applies migrations, then seed.sql
npx supabase test db        # pgTAP tests in tests/database
npx supabase status         # local URL and keys for .env.local
```

Copy `.env.example` to `.env.local` and fill it from `supabase status`.
Never commit real keys.

## Layout

| File | Contents |
|---|---|
| `migrations/..0100_foundation` | `private` schema, shared triggers |
| `migrations/..0200_identity` | profiles, worker_profiles, organizations, memberships |
| `migrations/..0300_requirements` | professions, destinations, document types, requirement sets and items |
| `migrations/..0400_intake` | applications, eligibility, checklist snapshot |
| `migrations/..0500_credentials` | credentials, file versions, submissions |
| `migrations/..0600_review` | cases, assignments, decisions |
| `migrations/..0700_audit_notifications` | audit trail, notification outbox |
| `migrations/..0800_rls` | RLS helpers, grants, policies, worker decision view |
| `migrations/..0900_storage` | private `credentials` bucket and policy |
| `migrations/20261129000100_intake_workflow` | intake workflow functions (create, save draft, submit, withdraw, assign, start review, decide) |
| `migrations/20261130000100_credential_vault` | upload initiate / complete, owner file access, credentials submit, storage insert and read policies |
| `migrations/20261130000200_credential_review` | service-role upload complete (OD-26), scan results, staff file access, credentials assign / start review / decide, expiry rule and job |
| `migrations/20261201000100_passport_sex` | `worker_passport_details`: sex as on passport, own row only |
| `seed.sql` | synthetic users, orgs, 18 draft requirement sets, demo case |
| `tests/database/` | pgTAP schema, access, intake workflow, vault, review and passport details tests |

## Rules for new migrations

- Never edit a migration that has been applied anywhere shared. Add a
  new one.
- Every new table: enable RLS, then grant only the privileges it needs.
  `0800_rls` revokes the default grants for tables that existed then;
  Supabase grants all privileges on new tables to `anon` and
  `authenticated` by default, so a new migration must revoke them too.
- Workflow writes (submit, decide, assign, publish) belong in functions
  that check state and `version`, write the change and an
  `audit_events` row in one transaction.

## Seed

Local only. Every account uses the password `password123`:

| Email | Role |
|---|---|
| `worker.a@example.test` | worker, nurse x Germany, credentials in review |
| `worker.b@example.test` | worker, nurse x Germany, intake draft (ID not uploaded) |
| `reviewer.assigned@example.test` | ops reviewer assigned to A's case |
| `reviewer.other@example.test` | ops reviewer, not assigned |
| `admin@example.test` | ops admin with applicant-file permission |
| `employer@example.test` | admin of an unrelated employer |

Requirement sets: 18 (3 professions x 6 destinations), all `draft`.
Nurse sets carry the prototype's document list for the owner to
correct. Caregiver and student sets are empty until the owner sends
their lists (OD-10). Police clearance is an optional item everywhere
until OD-01 is decided. Nurse x Germany is published as a local demo
only, so the seed can hold applications; it is not approved content.

## Differences from `docs/03-erd.md`

- `credentials.review_outcome` also allows `expired`, which
  `05-status-transitions.md` uses.
- Added `credential_files.scan_attempts` (retry limit of 3),
  `memberships.granted_at`, `document_types.active`.
- An assigned reviewer loses access when unassigned or when the case is
  closed. Ops admins keep read access.
- Professions and destinations (decided, D-02 and D-03) are inserted by
  a migration. Document types and requirement sets are seed data until
  OD-10 is decided.

## Verified

2026-11-28: `supabase start`, migrations, seed and `supabase test db`
(39/39) ran on Supabase CLI 3.4.0 with Docker. CLI 3.x renamed the
`[inbucket]` section to `[local_smtp]` in `config.toml`.

If image pulls from `public.ecr.aws` are blocked on your network, set
`SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io` before `supabase start`.
