# 07. Intake, Stage 0 (session 4)

Status: built and tested locally. DRAFT for owner review.

## What this slice does

A worker sets up their profile, starts one application per profession
and destination, saves intake answers as a draft, resumes after signing
in again, and submits. Ops assigns the case, opens it, and approves,
rejects with a reason, or asks for more information. Approval moves the
application to the credentials stage and creates its credential
checklist from the frozen requirement set.

No screens changed. The routes below are the contracts the worker
dashboard and ops queue will be wired to.

## How a write is checked

1. Route handler: same-origin check, Zod validation, then the service.
2. Service: `getActor()`, load the application with the caller's
   RLS-scoped client, `authorize()` (401 / 404 / 403 / 409).
3. One database function per transition
   (`supabase/migrations/20261129000100_intake_workflow.sql`). It locks
   the application row, repeats the caller, state and version checks,
   writes the change, an `audit_events` row and the notification outbox
   row in one transaction. A direct RPC call cannot skip the checks.
4. Notifications are rows in `notifications` with a `dedupe_key`. A
   sender (not built yet) delivers them after commit; a rolled-back
   change leaves no row.

Audit rows hold ids, state names and changed field names only. Answers,
reasons and notes stay in their own tables.

## Transitions

| Function | Who | From | To |
|---|---|---|---|
| `intake_create_application` | worker with a profile | none | intake / draft, intake checklist (ID document) |
| `intake_save_draft` | owner | draft, action_required | same status, version + 1 |
| `intake_submit` | owner | draft, action_required | submitted; case opened (or reopened) |
| `application_withdraw` | owner | draft, action_required | withdrawn; live cases closed |
| `intake_assign` | ops admin | submitted, in_review | reviewer set on the live case |
| `intake_start_review` | assigned reviewer, ops admin | submitted | in_review |
| `intake_decide` approve | assigned reviewer, ops admin | in_review | credentials / draft; credential checklist; case closed |
| `intake_decide` reject | same | in_review | rejected; case closed |
| `intake_decide` request_info | same | in_review | action_required; case waits on worker |

Submit needs every required intake item (the ID document) to have a
current uploaded file that was not found infected. Uploads are built
in session 5 (`08-credential-vault.md`); `intake.test.ts` still stands
in for the upload with a synthetic file row, `vault.test.ts` submits
with a real one.

## Retries and races

- Every write takes `expectedVersion`. A stale value returns 409 with
  `currentVersion`.
- Submit and decide take an `Idempotency-Key` header (8 to 128 of
  `A-Z a-z 0-9 . _ : -`). The same key returns the first result with
  `"replayed": true` and writes nothing new: no second submission,
  case, decision, audit row or notification.
- Two reviewers deciding at once: the row lock serialises them, the
  second gets 409.
- One live application per worker, profession and destination. A
  second create returns 409 with the existing `applicationId`.

## API

All errors: `{ "error": { "code", "message", "details"? } }` with
`Cache-Control: no-store`. Writes need a same-origin `Origin` header.

Common answers on every route below:

| Status | When | Example body |
|---|---|---|
| 400 | Invalid input | `{"error":{"code":"validation_error","message":"Some fields are invalid.","details":{"answers":["..."]}}}` |
| 401 | No or expired session | `{"error":{"code":"unauthenticated","message":"Sign in again."}}` |
| 403 | Right record, wrong role, or another site | `{"error":{"code":"forbidden","message":"Not allowed."}}` |
| 404 | Caller may not know the record exists | `{"error":{"code":"not_found","message":"Not found."}}` |
| 409 | Wrong state, stale version, duplicate | see below |

409 `details.reason` values: `invalid_state` (+ `status`),
`version_mismatch` (+ `currentVersion`), `application_exists`
(+ `applicationId`), `profile_required`, `no_published_requirements`,
`missing_required_items` (+ `documentTypes`), `no_open_case`,
`idempotency_key_reused`.

### `GET /api/worker/profile`, `PUT /api/worker/profile` (worker)

```json
{ "firstName": "Ana", "middleName": null, "lastName": "Santos",
  "dateOfBirth": "1990-04-02", "nationality": "PH",
  "addressText": null }
```

200 with the same fields. GET returns `{ "profile": null }` before
setup. Staff get 403. Consent is not recorded here (OD-14, OD-22).

### `GET /api/applications` (worker)

200: the caller's applications, newest first.

```json
[{ "id": "…", "publicRef": "CD-26-000003", "profession": "nurse",
   "destination": "DE", "stage": "intake", "status": "draft",
   "submittedAt": null, "version": 1 }]
```

### `POST /api/applications` (worker)

```json
{ "profession": "nurse", "destination": "DE", "source": "direct",
  "sourceRef": null }
```

`source`: `direct` (default), `cohort` or `referral`; `sourceRef` is
the code the worker typed (OD-04). 201 with the application above.
409 `profile_required`, `application_exists`,
`no_published_requirements` (the pathway's set is still a draft).

### `GET /api/applications/:id/intake` (owner, assigned reviewer, ops admin)

```json
{
  "application": { "id": "…", "stage": "intake",
    "status": "action_required", "version": 5, "…": "…" },
  "worker": { "firstName": "Ana", "middleName": null,
    "lastName": "Santos", "dateOfBirth": "1990-04-02",
    "nationality": "PH" },
  "eligibility": { "licenseStatus": "licensed",
    "licenseNumber": "SYNTH-42", "licenseExpiresOn": null,
    "yearsExperience": 3.5, "currentEmployer": null,
    "englishLevel": "B2", "englishEvidence": "self_reported",
    "willingToRelocate": true },
  "checklist": [{ "id": "…", "documentType": "ph_gov_id",
    "label": "Philippine government-issued ID", "isRequired": true,
    "hint": "PhilID, driver's licence, UMID or passport bio page.",
    "status": "uploaded" }],
  "decisions": [{ "decision": "request_info",
    "workerReason": "Your ID photo is blurred. Upload a clearer one.",
    "decidedAt": "2026-11-29T10:00:00Z" }],
  "allowedActions": ["save_draft", "submit", "withdraw"],
  "nextAction": { "code": "answer_request",
    "message": "CD Care Ops asked for more information. Update your intake and submit again." }
}
```

Staff also get `internalNote` and `reviewerId` on each decision. The
owner never does. `checklist[].status`: `missing`, `uploaded`,
`not_accepted`. Screens should render `allowedActions` and
`nextAction` instead of deriving them.

### `PATCH /api/applications/:id/intake` (owner; draft, action_required)

```json
{ "expectedVersion": 1,
  "answers": { "licenseStatus": "licensed", "licenseNumber": "SYNTH-42",
    "yearsExperience": 3.5, "englishLevel": "B2" } }
```

Partial: only the keys sent change. Unknown keys are a 400. Setting
`licenseStatus` to anything but `licensed` clears the licence number.
200 `{ "version": 2 }`.

### `POST /api/applications/:id/intake/submit` (owner)

Header `Idempotency-Key`. Body `{ "expectedVersion": 2 }`.
200 `{ "submissionId": "…", "version": 3, "replayed": false }`.

### `POST /api/applications/:id/withdraw` (owner; draft, action_required)

Body `{ "expectedVersion": 3 }`. 200 `{ "version": 4 }`.

### `GET /api/ops/intake-queue` (ops staff)

Reviewers see their assigned cases; ops admins see all. No personal
data. Ordered by priority, then age.

```json
[{ "applicationId": "…", "publicRef": "CD-26-000003",
   "profession": "nurse", "destination": "DE", "status": "submitted",
   "caseStatus": "open", "priority": 3, "assigneeId": "…",
   "submittedAt": "…", "openedAt": "…", "reviewAgeHours": 5,
   "version": 3 }]
```

Workers and employers get 403.

### `POST /api/applications/:id/intake/assign` (ops admin)

Body `{ "reviewerId": "…" }`. 200 `{ "caseId": "…" }`. Same reviewer
again is a no-op. 400 when the reviewer is not active ops staff, 409
`no_open_case`.

### `POST /api/applications/:id/intake/start-review` (assigned reviewer, ops admin)

Body `{ "expectedVersion": 3 }`. 200 `{ "version": 4 }`.

### `POST /api/applications/:id/intake/decision` (assigned reviewer, ops admin)

Header `Idempotency-Key`.

```json
{ "expectedVersion": 4, "decision": "request_info",
  "workerReason": "Your ID photo is blurred. Upload a clearer one.",
  "internalNote": "Glare on the photo." }
```

`decision`: `approve`, `reject`, `request_info`. `workerReason` is
required unless approving. 200
`{ "decisionId": "…", "version": 5, "replayed": false }`.

## Tests

| Command | What |
|---|---|
| `npm test` | `authorize()` incl. `intake.start_review`, allowed actions, next action, contracts |
| `npm run test:integration` | `intake.test.ts`: denials, save and resume after sign-in, submit replay, version conflict, two reviewers racing, worker never sees internal notes, request info, resubmit, approve, withdraw. `http.test.ts`: route-level 401 / 403 / 404 / 400 |
| pgTAP `02_intake_workflow.test.sql` | function privileges, direct RPC denials, version check, audit holds field names only |

`intake.test.ts` signs up its own synthetic workers, so it can run
again without `supabase db reset`. The pgTAP access tests count seed
rows, so run them on a fresh reset.

## Not in this slice

ID document upload (session 5), notification sending, wiring the
existing screens, consent capture (OD-14, OD-22), editing a profile
after submission (OD-23).
