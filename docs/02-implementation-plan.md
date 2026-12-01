# 02. Implementation plan

Status: DRAFT for owner review. One vertical slice per session, one
commit (or small series) per slice. No visual changes in any slice:
existing screens are only wired to the backend.

Provider: Supabase (Postgres, Auth, private Storage). See
`decisions/0001-providers.md`.

## Phase 0: foundation (sessions 1-2)

### Session 1: assessment and design (this change)

Docs only: `01` to `05`, `open-decisions.md`, provider decision.
Done when the owner approves the docs or lists changes.

### Session 2: schema, migrations, seed

- Add Supabase CLI config under `frontend/supabase/` (folder location to
  confirm with owner).
- Versioned migrations: lookups, identity, requirements, intake,
  credentials, review, audit, notifications (tables in `03-erd.md`).
- `private` schema helpers (`is_ops_admin()`, `is_assigned(case_id)`,
  `owns_application(app_id)`) as `security definer`.
- RLS enabled on every table, policies per `04-permission-matrix.md`.
- Private `credentials` bucket with size and mime limits; storage
  policies by `{worker_id}/` prefix.
- Synthetic seed: worker A, worker B, assigned reviewer, unassigned
  reviewer, ops admin, unrelated employer; one draft requirement set per
  profession x destination (18). Content of each set comes from
  OD-10; until approved, sets stay `draft` except one demo set.
- `supabase db reset` reseeds. SQL tests (pgTAP) for RLS denials.
- Add `.env.example`; confirm `.env*` is git-ignored.

Done when: `supabase db reset` runs clean, RLS tests pass, build and
lint still pass.

## Phase 1: access (session 3, 3b)

### Session 3: auth, roles, permission layer

- Add `@supabase/supabase-js`, `@supabase/ssr`, `zod`, a test runner.
- `src/server/identity/`: server client, `getSession()`,
  `authorize(actor, action, resource)`.
- `src/proxy.ts`: session refresh and route gating (Next 16 name).
- Real sign-in, sign-up, sign-out on the 5 forms; ops invite-only.
- Fix route naming (`EMPLOYER_PORTAL` vs ops) in `lib/routes.ts`.
- Negative tests first: other worker, unrelated employer, unassigned
  reviewer denied.

### Session 3b: employer data (not in the kickoff; needs owner OK)

Replace `cdcare_job_posts`, `cdcare_ops_inquiries` and
`MOCK_CANDIDATES` with `job_posts`, `placement_inquiries` and a
`candidate_cards` view. Can move after session 6 if the owner prefers
to keep the first release to Stage 0-1.

## Phase 2: Stage 0-1 workflow (sessions 4-6)

### Session 4: intake (Stage 0)

- `src/server/intake/`: create application, save draft, submit
  (idempotent), withdraw.
- Ops: intake queue, approve / reject / request info.
- Manual identity review: ID document uploaded as an intake-stage
  requirement item and reviewed by ops.
- Route handlers under `src/app/api/` with Zod contracts and examples
  for success, validation error, expired session, forbidden, conflict.

### Session 5: credential vault (Stage 1)

- Checklist from `application_requirements`.
- `upload/initiate` + `upload/complete`, file versions, scan state.
- Review-before-submit screen data; replace only the requested item.
- Failed upload never shows success.

### Session 6: ops review

- Assigned queue with priority, assignee and review age.
- Case view with exact file version and a short signed URL.
- Verify / reject / request resubmission; worker reason and internal
  note separate; optimistic locking; decision + audit in one
  transaction; notification queued after commit.
- Verification level and expiry derived from rules.

## Phase 3: acceptance (session 7)

Five acceptance scenarios from `assignment.md` section 8 as integration
tests against local Supabase. Run and report: `npm run build`,
`npm run lint`, `npx tsc --noEmit`, tests, `npm audit`.

## Before any real applicant data (launch checklist, DRAFT)

Owner gates (D-11, 2026-12-01): malware scanner live; privacy notice,
consent text, retention rules, and Terms and agreement final.

- Open decisions OD-01 to OD-06 resolved and recorded.
- Privacy notice, consent text, retention schedule reviewed by owner
  and an adviser (RA 10173). Registration with NPC checked.
- Malware scanner live (OD-08).
- Custom SMTP sender, Auth rate limits set.
- Backup and restore tested once; access revocation and data
  correction / deletion procedure written.
- Production project region and plan confirmed.
