# 09. Ops credential review (session 6)

Status: built and tested locally. DRAFT for owner review.

## What this slice does

Ops gets an assigned queue of submitted credential checklists. The
reviewer opens the case, sees each item's exact file version and its
decision history, opens files that passed the scan through a short
audited link, and decides each item: verify, reject, or request
resubmission, with a reason for the worker and an optional internal
note. When no item is left pending, the application moves to
`verified` or `action_required` in the same transaction. Verification
expiry is derived from the checklist rules and the dates on the
document. A job expires verified items when their date passes.

It also closes OD-26: workers can no longer finish an upload through
the database directly, so the stored hash and file type are always the
server's own.

No screens changed. The routes below are the contracts the ops
applicant screens will be wired to.

## Trusted upload complete (OD-26)

```
POST /files/:id/complete (worker session)
  authorize(file.upload)          user client, RLS
  download object, sniff bytes,   user client (owner read policy)
  sha256
  vault_complete_upload(actor,    service role only
    file, sha256, type)
```

- `vault_complete_upload` now takes the actor id and is granted to the
  service role only. The old signed-in version is dropped.
- The service-role client lives in `src/server/identity/service-client.ts`
  (server-only). It is used for this call and to sign staff download
  links, always after `authorize()` and a database check passed, and
  never with request input as a path or query.
- `SUPABASE_SERVICE_ROLE_KEY` is now required on the server
  (`.env.example`). Never prefix it with `NEXT_PUBLIC_`.

## Scan results (OD-08 still open)

`scan_record_result(file, result, sha256)` is the entry point for the
future scanner, service role only:

| Result | Effect |
|---|---|
| `clean` with the stored hash | scan `clean`; reviewers may open it |
| `clean` / `infected` with a different hash | scan `error`, not retried (`hash_mismatch`) |
| `infected` | scan `infected`, worker notified (`file.not_accepted`) |
| `error` | back to `pending` until 3 attempts, then `error` |

The review outcome is never changed by a scan. Until a scanner exists,
files stay `pending` and nobody but the owner can open them.

## Who can do what

| Action | Assigned reviewer | Unassigned reviewer | Ops admin | Worker |
|---|---|---|---|---|
| Credentials queue | assigned cases | none | all | 403 |
| Assign | 403 | 404 | yes | 403 |
| Start review (submitted) | yes | 404 | yes | 403 |
| Case view (with internal notes) | yes | 404 | yes | 403 |
| Open a file (signed URL) | clean scan | 404 | file permission + clean scan | own files |
| Decide an item (in_review) | yes | 404 | yes | 403 |

The database functions repeat every check, so a direct RPC call gets
the same answer.

## Decisions

One decision per checklist item, on the item's current file:

- `expectedVersion` is the credential's version from the case view. Two
  reviewers deciding the same item: the second gets 409
  `version_mismatch`.
- `fileId` must be the current file (409 `file_changed` after a new
  upload).
- `verify` needs a clean scan (409 `scan_not_clean`). `reject` and
  `request_resubmission` need a worker reason.
- `Idempotency-Key` makes a retry return the first result, also after
  the case closed.
- Decision row, credential outcome, audit event and, when the case
  finishes, the application status, case status, verification level
  and the worker's notification commit together.

When no item is pending:

| Items | Application | Case | Worker notification |
|---|---|---|---|
| any sent back or expired, or a required item not verified | `action_required` | `waiting_on_worker` | `credentials.action_required` |
| every required item verified | `verified` | `closed` | `credentials.verified` |

The worker then replaces only the items sent back (session 5 rules),
resubmits, and the same case reopens.

## Verification expiry

On `verify` the reviewer may enter the issue date and the printed
expiry date. The credential's `expires_at` is the earliest of:

- the day after the printed expiry date,
- issue date + the item's `validity_months` (the issue date is required
  when the item has a validity rule),
- today + 24 months (cap, OD-30).

Days are Philippine calendar days. A document that is already expired
cannot be verified (409 `document_expired`). The application's
`verification_level` is 2 when every required item is verified, 1 when
every required level-1 item is, else 0 (OD-07); its
`verification_expires_at` is the earliest expiry among those items.

`credentials_expire_due()` (service role, to be scheduled) marks
verified items past `expires_at` as `expired`, moves a verified
application to `action_required`, recomputes the level and notifies the
worker.

## API

Errors and common answers are the same as `07-intake.md`.

### `GET /api/ops/credentials-queue` (ops staff)

Same shape as the intake queue (`QueueItem[]`).

### `POST /api/applications/:id/credentials/assign` (ops admin)

`{ "reviewerId": "…" }` -> 200 `{ "caseId": "…" }`.

### `POST /api/applications/:id/credentials/start-review`

`{ "expectedVersion": 5 }` -> 200 `{ "version": 6 }`.

### `GET /api/applications/:id/credentials/review` (assigned reviewer, ops admin)

```json
{
  "application": { "id": "…", "status": "in_review", "version": 6,
    "verificationLevel": 0, "verificationExpiresAt": null, "…": "…" },
  "case": { "id": "…", "status": "open", "assigneeId": "…",
    "openedAt": "…" },
  "worker": { "firstName": "…", "lastName": "…",
    "dateOfBirth": "…", "…": "…" },
  "items": [{
    "requirementId": "…", "credentialId": "…",
    "documentType": "passport", "label": "Passport",
    "isRequired": true, "level": 1, "validityMonths": null,
    "needsTranslation": false, "reviewOutcome": "pending_review",
    "workerReason": null, "verifiedAt": null, "expiresAt": null,
    "credentialVersion": 3,
    "currentFile": { "id": "…", "versionNo": 2, "scanState": "clean",
      "…": "…" },
    "canOpenFile": true, "canDecide": true,
    "decisions": [{ "id": "…", "decision": "request_resubmission",
      "workerReason": "Upload the full bio page.",
      "internalNote": "…", "reviewerId": "…", "fileId": "…",
      "decidedAt": "…", "expiresAt": null }]
  }],
  "allowedActions": ["decide"]
}
```

### `POST /api/applications/:id/requirements/:requirementId/decision`

Header `Idempotency-Key`.

```json
{ "expectedVersion": 3, "fileId": "…", "decision": "verify",
  "documentIssuedOn": "2024-06-01", "documentExpiresOn": "2034-05-31",
  "internalNote": "Checked against the MRZ." }
```

```json
{ "expectedVersion": 3, "fileId": "…",
  "decision": "request_resubmission",
  "workerReason": "Upload the full bio page." }
```

200:

```json
{ "decisionId": "…", "credentialVersion": 4,
  "reviewOutcome": "verified", "expiresAt": "2028-11-30T16:00:00Z",
  "applicationVersion": 7, "applicationStatus": "verified",
  "replayed": false }
```

400 `validation_error` (field errors, or `details.reason`:
`worker_reason_required`, `issue_date_required`, `issued_in_future`,
`invalid_dates`, `text_too_long`). 404 for callers without access. 409
`version_mismatch` (+ `currentVersion`), `file_changed`,
`scan_not_clean` (+ `scanState`), `item_not_pending`
(+ `reviewOutcome`), `document_expired`, `invalid_state`,
`no_open_case`, `idempotency_key_reused`.

### `POST /api/files/:fileId/signed-url`

Now also for staff: 200 `{ "url", "expiresInSeconds": 60 }`. 409
`scan_not_clean`, 403 for an ops admin without the file permission,
404 for anyone else. Each issue writes `file.staff_access` (or
`file.signed_url_issued` for the owner).

## Tests

| Command | What |
|---|---|
| `npm test` | `tests/unit/review.test.ts`: start/decide/file permissions, decision contract, expiry rule incl. Manila day and month-end clamping, error mapping |
| `npm run test:integration` | `review.test.ts`: OD-26 direct complete refused and server hash stored, scan hash mismatch, queue follows assignment, case view staff-only, staff links (clean only, 404 unassigned, no direct storage read, audited), two reviewers one winner, replay, worker never sees internal notes, replace only the item sent back, verified with level 2 and expiry, replay after close, expiry job. `http.test.ts`: route-level 401 / 403 / 404 / 400 / 409 |
| pgTAP `04_credential_review.test.sql` | privileges, expiry rule values, staff file access, decision refusals, finalize, audit and outbox rows, scanner input, expiry job |

## Security and privacy review (DRAFT)

Both reviews ran on this slice (`/security-review` and the
security-legal-backend checklist, RA 10173). No high or medium
finding. Notes and follow-ups:

- Every staff file access is audited before the link is signed; links
  last 60 seconds and download as attachments. Staff have no storage
  policy, so they cannot list or read objects directly.
- Internal notes are free text about a worker and count as personal
  data. They are kept out of audit rows and all worker responses, but a
  worker's access request under RA 10173 may cover them (OD-31).
- Ops admins with the file permission can open any applicant's clean
  files. That is the matrix rule; keep the permission rare and audited
  (OD-32).
- Consent before collection (OD-22, OD-28), retention (OD-06, OD-27)
  and the scanner (OD-08) are still open. No real applicant data until
  the launch checklist passes.

## Not in this slice

Case-level rejection of a whole application (OD-29), scheduling the
expiry job and the scanner, a notification sender (OD-25), wiring the
ops screens (needs the owner's go-ahead before any frontend work).
