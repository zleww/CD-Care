# 05. Status transitions

Status: DRAFT for owner review.

Three things are modelled as separate fields so one cannot overwrite
another:

1. **Application stage and status** (`applications.stage`,
   `applications.status`): where the worker is in the journey.
2. **File processing state** (`credential_files.upload_state`,
   `credential_files.scan_state`): what happened to the bytes.
3. **Review outcome** (`credentials.review_outcome`,
   `review_decisions.decision`): what a human decided.

A failed upload or a failed scan only changes (2). It never sets a
review outcome, so a scan error can never mark a credential rejected.

Every transition below is performed by one server function that checks
the current state and `version`, writes the change, writes an
`audit_events` row in the same transaction, and queues notifications
after commit. Any other transition is rejected with `409 conflict`.

## 1. Application

`stage` values for the first release: `intake`, `credentials`.
Later stages (`readiness`, `matching`, ...) are added when built.

### 1a. Stage `intake`

```mermaid
stateDiagram-v2
  [*] --> draft: worker starts
  draft --> submitted: worker submits (idempotent)
  submitted --> in_review: reviewer opens case
  in_review --> action_required: reviewer requests info
  action_required --> submitted: worker resubmits
  in_review --> approved: reviewer approves
  in_review --> rejected: reviewer rejects with reason
  draft --> withdrawn: worker withdraws
  action_required --> withdrawn: worker withdraws
  approved --> [*]: stage becomes credentials
```

- `approved` moves the application to `stage = credentials`,
  `status = draft` in the same transaction and generates the checklist
  snapshot (`application_requirements`) from the frozen requirement set.
- Worker can edit intake data only in `draft` and `action_required`.

### 1b. Stage `credentials`

```mermaid
stateDiagram-v2
  [*] --> draft: checklist generated
  draft --> submitted: all required items have a clean file, worker confirms
  submitted --> in_review: reviewer opens case
  in_review --> action_required: any item resubmission requested
  action_required --> submitted: worker replaces requested items only
  in_review --> verified: all required items verified
  in_review --> rejected: case rejected with reason
  verified --> action_required: a verified item expires
```

- Submit is allowed only when every required item has a current file with
  `upload_state = uploaded` and `scan_state in (pending, clean)`.
  Reviewers still cannot open a file until it is `clean`.
- `verified` sets `verification_level` and `verification_expires_at`
  (earliest `expires_at` of the items that count toward the level).
  Level rules come from `requirement_items.level` (OD-07).

## 2. File processing (per file version)

```mermaid
stateDiagram-v2
  [*] --> initiated: POST upload/initiate
  initiated --> uploaded: POST upload/complete, object found, size+type+hash ok
  initiated --> failed: complete finds no object or bad size/type
  initiated --> expired: not completed within 15 min
  uploaded --> [*]
```

Scan state, only for `uploaded` files:

```mermaid
stateDiagram-v2
  [*] --> pending: upload completed
  pending --> clean: scanner ok
  pending --> infected: scanner found malware
  pending --> error: scanner failed or timed out
  error --> pending: automatic retry (max 3)
```

- `infected`: file is quarantined, worker sees "We could not accept this
  file. Please upload a different copy." Review outcome is untouched.
- `error` after 3 retries: ops is alerted; worker sees "Still checking".
- Until a scanner is chosen (OD-08), files stay `pending` and reviewers
  cannot open them in production. Local development may mark files
  `clean` through a dev-only function that is not deployed.
- The UI shows "Uploaded" only after `complete` returns
  `upload_state = uploaded`. Anything else shows an error and a retry.

## 3. Review outcome (per credential)

```mermaid
stateDiagram-v2
  [*] --> not_submitted
  not_submitted --> pending_review: included in a submission
  pending_review --> verified: reviewer verifies exact file version
  pending_review --> rejected: reviewer rejects with worker reason
  pending_review --> resubmission_requested: reviewer requests a new file
  resubmission_requested --> pending_review: worker uploads + resubmits
  rejected --> pending_review: worker uploads a new file + resubmits
  verified --> expired: expires_at passes (scheduled job)
  expired --> pending_review: worker uploads renewed document
```

- Each arrow into `verified`, `rejected` or `resubmission_requested`
  inserts one `review_decisions` row pointing at the exact
  `credential_file_id`.
- Uploading a new file version sets the old version's `superseded_at`
  and leaves its decisions untouched (history is preserved).
- Only items in `resubmission_requested`, `rejected` or `expired` can
  take a new file once the application is past `draft`.

## 4. Worker-facing status (derived, not stored)

The API computes one label per checklist item from (2) and (3):

| Upload / scan | Review outcome | Worker sees | Next action |
|---|---|---|---|
| no file | not_submitted | Missing | Upload |
| initiated | any | Uploading | Wait or retry |
| failed / expired | any | Upload failed | Upload again |
| uploaded, pending | not_submitted | Checking file | Wait |
| uploaded, infected | any | File not accepted | Upload a different copy |
| uploaded, clean | not_submitted | Ready to submit | Review and submit |
| uploaded, clean/pending | pending_review | Under review | None |
| any | resubmission_requested | Needs correction (+ reason) | Replace this file |
| any | rejected | Not accepted (+ reason) | Upload a new file |
| any | verified | Verified until {date} | None |
| any | expired | Expired | Upload renewed copy |

## 5. Review case

```mermaid
stateDiagram-v2
  [*] --> open: submission received
  open --> waiting_on_worker: info or resubmission requested
  waiting_on_worker --> open: worker resubmits
  open --> closed: final decision recorded
```

## 6. Concurrency and retries

- Every mutating request carries `expectedVersion`. If it differs from
  the row's `version`, the function returns `409 conflict` with the
  current state. Two reviewers deciding at once: the second gets 409.
- Submit, complete-upload and decide carry an `Idempotency-Key` header.
  A repeated key returns the first result and creates no new decision,
  audit row or notification.
- Notifications use `dedupe_key`, so a retried job sends once.
