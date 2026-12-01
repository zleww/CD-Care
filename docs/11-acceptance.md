# 11. Acceptance run (session 7)

Status: run locally on 2026-11-30 against `main` at 647c18b (PRs 1 to
17). DRAFT for owner review.

## What was checked

`assignment.md` section 8 lists five things separate worker and Ops
accounts must be able to do. `tests/integration/acceptance.test.ts`
walks all five as one story through the HTTP API of the built app,
with a fresh synthetic worker and the seeded Ops, employer and second
worker accounts. Each account has its own cookie session.

| # | Criterion | Result | How |
|---|---|---|---|
| 1 | Save and resume, complete intake, submit credentials | Pass | profile, new application, draft answers, sign out and in, answers still there; ID upload, intake submit (retry is a replay), Ops approves; every required credential uploaded and submitted |
| 2 | Correction request with a worker reason, resubmit the affected document | Pass | reviewer verifies the rest and sends the passport back with a reason and an internal note; worker sees the reason, never the note (checklist, intake, file list); other items refuse new files (`item_closed`); worker replaces only the passport and resubmits |
| 3 | Review the replacement, record a decision, same result after sign-out and sign-in | Pass | reviewer starts the new round, sees the new file version and the old decision with its note; a stale version is refused (409 `version_mismatch`); verify closes the case; worker and Ops admin sign out and in and see `verified` |
| 4 | Another worker, an unrelated employer, an unassigned reviewer are denied | Pass | application, intake, checklist, file list, signed URL and decision all 404 (the ops-only case view answers workers and employers 403 before any lookup); assigned reviewer and owner get a 60 second link |
| 5 | Retry without duplicate decisions or notifications; failed upload never shows success | Pass | retried decision returns the same id with `replayed: true`, one decision row, one notification; retried submits replay; a file whose bytes are not a PDF fails with 409 `upload_failed` and the item shows `upload_failed`, then a good upload recovers |

The test uses the service role only to create the confirmed worker,
to record a clean scan in place of the scanner (OD-08), and to count
rows.

## Commands and results

Run in `CDCare-main/CDCare-main/frontend` with local Supabase
(`npx supabase start`) and the app on port 3100
(`npm run build && npx next start -p 3100`).

| Command | Result |
|---|---|
| `npm run build` | ok |
| `npm run lint` | 0 errors, 3 warnings (existing) |
| `npx tsc --noEmit` | ok |
| `npm test` | 157 passed |
| `npm run test:integration` | 145 passed (14 new), three runs in a row |
| `npx supabase test db` | 132 passed |
| `npm audit` | 0 vulnerabilities |

## Found during the run

- **Sign-out ends every session of the account.** The sign-out route
  uses the Supabase default scope, so signing out in one place signs
  the account out everywhere. Running the new test next to the older
  ones made shared seeded accounts lose their sessions mid-test.
  `npm run test:integration` now runs files one at a time. The product
  question is OD-40.
- **The criteria pass at the API, not yet in the worker screens.**
  The Ops screens use the API (PR 9). The worker dashboard,
  registration and upload screens still use sample data and keep files
  only in the browser, so a worker cannot yet do criteria 1, 2 and 5
  through the UI. Wiring them is frontend work and needs the owner's
  go-ahead.
- Reviewer access ends when the case closes (by design, session 6).
  After sign-in the closed case is read through the ops admin account.

## Blockers before real applicant data

Unchanged from `02-implementation-plan.md` (launch checklist): no
malware scanner (OD-08), consent, privacy notice and retention not
decided (OD-06, OD-14, OD-22, OD-28), notifications not sent (OD-25),
auth rate limits in memory only (OD-18, OD-19), and the worker screens
above.
