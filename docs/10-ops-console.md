# 10. Ops console wiring (session 7)

Status: built and tested locally. DRAFT for owner review.

The owner approved wiring the Ops screens on 2026-11-30. The screens
keep their prototype look; only their data and buttons now go through
the backend from sessions 4 to 6. No new rules: every button maps to an
existing route, and the server re-checks each call.

## Screens

| Screen | Data | Actions |
|---|---|---|
| `/dashboard/ops` (triage) | `GET /api/ops/me`, intake and credentials queues | Quick Review shows the case summary and opens the audit vault |
| `/dashboard/ops/applicants` | both queues, search by ID, role, country | open a case |
| `/dashboard/ops/applicants/:id` | application summary, then the intake view or the credentials case view | assign, start review, decide, open file, ask for case access, reject application, decide reconsideration |

- The access tier badge shows the server's role (ops admin or
  reviewer). The browser can no longer switch it.
- Queues carry no personal data, so the queue tables show the public
  reference, review stage and assignment instead of a name.
- Decisions are per document on the case page, where the exact file
  version is shown. The quick review modal no longer approves or flags
  a whole candidate.
- The decision panel has separate fields for the reason the worker
  sees and the internal note (ops only).
- Files download through 60 second links; each open is audited.
  Ops admins ask for case access with a reason first (D-09).
- The case page reads `params` with `use()` (Next 16 passes a
  Promise); the prototype fell back to a fixed ID.

## New routes

| Route | Who | Returns |
|---|---|---|
| `GET /api/ops/me` | ops staff (others 403) | `{ userId, displayName, isAdmin, isReviewer, canRequestFileAccess }` |
| `GET /api/ops/reviewers` | ops admin (others 403) | `[{ userId, displayName }]`, active `ops_reviewer` members only |

Browser client: `src/lib/ops-client.ts`. It sends cookies only, adds an
`Idempotency-Key` per user action and never holds a token.

## Security headers

`next.config.ts` now sends `X-Frame-Options: DENY`,
`Content-Security-Policy: frame-ancestors 'none'`, `nosniff` and
`Referrer-Policy: strict-origin-when-cross-origin` on every route, and
drops the `X-Powered-By` header. A full CSP (scripts and styles) is
still a launch item.

## Security and privacy review (DRAFT)

`/security-review` and the security-legal-backend checklist (RA 10173)
ran on this slice. No high or medium finding.

- Roles shown in the console come from the server; hidden buttons are
  only display, every route re-checks.
- New routes return only the fields listed above. Worker name, birth
  date and nationality appear only on the case page for staff the
  server already allows (assigned reviewer, ops admin).
- No personal data goes to browser storage; API answers are
  `no-store`; file links open with `noopener,noreferrer`.
- Internal notes appear only on this ops-only page (D-08 for access
  requests).
- Still open for launch: full CSP, consent (OD-22, OD-28), retention
  (OD-06, OD-27), scanner (OD-08).

## Defaults in use (still open)

- OD-33: case access lasts 60 minutes and any ops admin with the file
  permission grants it to themselves.
- OD-34: one reconsideration request within 30 days, decided by one
  ops admin.

## Not wired (no backend yet)

- User Role Management tab: still sample data, shown to ops admins
  only. Staff management needs its own slice.
- Healthcare Contact Log: still `localStorage`
  (`cdcare_ops_inquiries`) until the organizations module exists.
- `CandidateProfileClient.tsx` is unused prototype code; left in place
  until the owner agrees to delete it.

## Tests

| Command | What |
|---|---|
| `npm test` | `staff.list` is ops admin only |
| `npm run test:integration` | `/api/ops/me` roles per user, 401/403; reviewer list admin only, reviewers only, two fields |
| Browser run (Playwright, local) | reviewer verifies an item; admin asks for case access, downloads, rejects the application and sees the reconsideration panel; unassigned reviewer sees no cases |

## Admin area (`/dashboard/admin`)

Ops admins only. Same sign-in as the Ops console. The proxy treats the
path as part of the ops portal; each page then calls
`requireOpsAdminPage()` (`src/server/identity/page-guard.ts`), which
renders the 404 page for anyone who is not an active ops admin, and
each service checks the role again (`staff.list`, `audit.read`). RLS
(`is_ops_admin`) is the backstop.

| Page | Shows | Service |
|---|---|---|
| Overview | Counts of staff, active file grants, open reconsiderations | all three below |
| Staff | Ops staff, roles, file-access permission, account status (read only, OD-35) | `listStaff` |
| File access | Last 100 escalation grants: case, admin, reason, window, state | `listFileGrants` |
| Reconsideration | Open requests, oldest first; decide on the case page | `listOpenReconsiderations` |

The lists carry no documents, file links or worker messages.
Times show in Asia/Manila.
