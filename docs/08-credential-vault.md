# 08. Credential vault (session 5)

Status: built and tested locally. DRAFT for owner review.

## What this slice does

A worker uploads the intake ID and, after intake approval, each
credential on the frozen checklist. Every upload is a new file version;
the old one is kept and marked superseded. The worker reviews the
checklist, submits, and later replaces only the items Ops sends back.
Intake submit now works with a real uploaded ID.

No screens changed. The routes below are the contracts the vault
screen will be wired to.

## Upload flow

```
browser                    app server                   database / storage
  | POST .../uploads  -->  authorize(file.upload)
  |                        vault_initiate_upload  -->   credential_files row
  |                        createSignedUploadUrl  -->   (initiated, 15 min)
  | <-- fileId, token
  | PUT bytes with token  ------------------------->    storage insert policy:
  |                                                     only that path, once
  | POST /files/:id/complete
  |                        download object, check
  |                        leading bytes, sha256
  |                        vault_complete_upload  -->   size + type from
  |                                                     storage; uploaded,
  | <-- uploaded / 409                                  scan pending, current
```

- Object names are `{worker_id}/{credential_id}/{file_id}`. The worker's
  file name is stored for display only and never used in a path.
- Storage policies: a worker may insert only at a path the server
  registered for them in the last 15 minutes, and read only their own
  registered, not-quarantined files. There is no update or delete
  policy, so an object can never be overwritten after it was checked.
- Complete fails the upload (and records why) when the object is
  missing, the size or type differs from what was declared, the leading
  bytes are not the declared type, the 15 minutes passed, or the item
  closed meanwhile. The API answers 409 `upload_failed`; it never
  reports success for anything but `uploaded`.
- New files wait in scan `pending`. No scanner exists yet (OD-08), and
  reviewers cannot open files in this slice. Owner downloads use a
  60 second signed URL with `Content-Disposition: attachment`, and each
  issue writes an audit event.

## When an item takes a new file

| Application | Item | Open when |
|---|---|---|
| intake, draft or action_required | intake item (ID) | always |
| credentials, draft | credentials item | always |
| credentials, action_required | credentials item | outcome `resubmission_requested`, `rejected` or `expired` |

Anything else is 409 `item_closed`. Limits per credential: 20 versions,
3 uploads in flight. Per user: 30 upload starts per 10 minutes
(in-memory, OD-18).

## Credentials submit

- Draft: every required credentials item needs a current file that is
  uploaded with scan `pending` or `clean`. All items with such a file
  are sent and move to `pending_review`.
- Action required: only items sent back are sent, and each needs a new
  file since the last decision on it. Items under review or verified
  stay as they are.
- One transaction: submission row (exact file ids), outcomes, status
  `submitted`, credentials review case opened or reopened, audit event,
  outbox row. `Idempotency-Key` makes a retry return the first result.

## API

Errors and common answers are the same as `07-intake.md`.

### `GET /api/applications/:id/credentials` (owner, assigned reviewer, ops admin)

```json
{
  "application": { "id": "…", "stage": "credentials",
    "status": "draft", "version": 4, "…": "…" },
  "items": [{
    "requirementId": "…", "documentType": "passport",
    "label": "Passport", "stage": "credentials", "isRequired": true,
    "hint": null, "allowedMime": ["application/pdf", "image/jpeg",
      "image/png"], "maxBytes": 5242880,
    "status": "checking", "statusMessage": "Uploaded. We are checking the file.",
    "reviewOutcome": "not_submitted", "workerReason": null,
    "verifiedAt": null, "expiresAt": null,
    "currentFile": { "id": "…", "versionNo": 2,
      "originalName": "passport.pdf", "mime": "application/pdf",
      "sizeBytes": 182044, "uploadState": "uploaded",
      "scanState": "pending", "failureReason": null,
      "initiatedAt": "…", "completedAt": "…", "supersededAt": null,
      "isCurrent": true },
    "canUpload": true, "readyToSubmit": true
  }],
  "blockingDocumentTypes": ["prc_license", "lang_german"],
  "allowedActions": ["upload"]
}
```

`status` values follow `05-status-transitions.md` section 4:
`missing`, `uploading`, `upload_failed`, `checking`,
`file_not_accepted`, `ready`, `under_review`, `needs_correction`,
`rejected`, `verified`, `expired`. Screens should show `statusMessage`
and use `canUpload` and `allowedActions` instead of deriving them.

### `POST /api/applications/:id/requirements/:requirementId/uploads` (owner, item open)

Header `Idempotency-Key`.

```json
{ "fileName": "passport.pdf", "mime": "application/pdf",
  "sizeBytes": 182044 }
```

201:

```json
{ "fileId": "…", "versionNo": 2, "uploadState": "initiated",
  "replayed": false,
  "upload": { "path": "…", "token": "…", "signedUrl": "…" } }
```

Send the bytes with `supabase.storage.from('credentials')
.uploadToSignedUrl(path, token, file, { contentType })`, then call
complete. 400 `type_not_allowed` (+ `allowedMime`), `size_not_allowed`
(+ `maxBytes`), `invalid_file_name`. 409 `item_closed`,
`too_many_uploads`, `version_limit`. 429 with `Retry-After`.

### `POST /api/files/:fileId/complete` (owner)

200 `{ "fileId", "versionNo", "uploadState": "uploaded",
"scanState": "pending", "replayed": false }`. Safe to retry.

409:

```json
{ "error": { "code": "conflict",
  "message": "The upload did not go through. Upload the file again.",
  "details": { "reason": "upload_failed", "fileId": "…",
    "uploadState": "failed", "failureReason": "content_mismatch" } } }
```

`failureReason`: `object_missing`, `size_mismatch`, `type_mismatch`,
`too_large`, `content_mismatch`, `item_closed`, `expired`.

### `GET /api/applications/:id/requirements/:requirementId/files` (owner, assigned reviewer, ops admin)

Every version of one item, newest first, metadata only
(`FileVersionView[]`).

### `POST /api/files/:fileId/signed-url` (owner)

200 `{ "url": "…", "expiresInSeconds": 60 }`. 409
`file_not_uploaded`, `file_quarantined`. Staff get 403 `owner_only`
until the review slice adds audited staff access.

### `POST /api/applications/:id/credentials/submit` (owner)

Header `Idempotency-Key`. Body `{ "expectedVersion": 4 }`.
200 `{ "submissionId", "version", "replayed" }`. 409
`missing_required_items` (+ `documentTypes`), `nothing_to_submit`,
`invalid_state`, `version_mismatch`.

## Tests

| Command | What |
|---|---|
| `npm test` | `tests/unit/vault.test.ts`: item open rules, status table, failed upload never shows success, scan error never becomes an outcome, byte checks |
| `npm run test:integration` | `vault.test.ts`: real uploads to local Storage, failed uploads (missing, wrong bytes, wrong size), replay, no overwrite or stray writes, owner link + audit, versions, 404 for others (service, Storage and RPC), intake submit with the real ID, quarantined file, credentials submit and replay, replace only the item sent back. `http.test.ts`: route-level 401 / 404 / 400 / 403 / 409 |
| pgTAP `03_credential_vault.test.sql` | privileges, direct RPC denials, allow-lists, storage insert policy, failure recorded |

The resubmission test stands in for the session 6 reviewer decision by
writing the decision rows with the service role.

## Security and privacy review (DRAFT)

Both reviews ran on this slice. Findings and follow-ups:

- A worker can call `vault_complete_upload` directly and skip the
  server's byte check and hash for their own file. The file still waits
  in scan `pending`, hidden from reviewers. Must be closed before staff
  can open files (OD-26).
- Failed upload bytes and old versions stay in the bucket (OD-27).
- Consent before uploading government IDs is not enforced yet (OD-28,
  OD-22). No real applicant data until the launch checklist passes.

## Not in this slice

Malware scanning (OD-08), staff signed URLs and review decisions
(session 6), the clean-up job (OD-27), wiring the vault screen.
