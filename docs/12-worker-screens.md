# 12. Worker screens wiring

Status: built and tested locally. DRAFT for owner review.

The owner approved wiring the worker screens on 2026-12-01. The
screens keep their look; their data and buttons now go through the
backend from sessions 3 to 6. Every rule stays on the server: screens
show `allowedActions`, `canUpload` and item statuses as returned.

## Screens

| Screen | Data | Actions |
|---|---|---|
| `/dashboard/worker/registration` | already used `POST /api/auth/sign-up` | keeps the chosen profession in this browser tab (OD-21) |
| `/dashboard/worker/profile-setup` | `GET /api/worker/profile`, the live application's intake answers | `PUT /api/worker/profile` (with phone); `PATCH .../intake` while intake is open, else the answers wait in the tab until the application exists |
| `/dashboard/worker/upload-credentials` | `GET /api/applications`, `GET .../credentials`, `GET .../intake` | pick one destination and create the application; upload (start, send bytes with the signed token, complete); submit intake or credentials with an `Idempotency-Key`; replace only items sent back |
| `/dashboard/worker` | profile, live application checklist, notifications | mark notifications read |

- A file shows as uploaded only after `complete` answers 200. A failed
  upload shows "Upload failed" with the server's message.
- While a file is being checked, the documents screen looks again
  every 10 seconds (only when the tab is visible).
- The ID is decided with the intake, so in the credentials stage it
  shows "Checked".
- Removed from the prototype: gender (OD-41; added back as sex as on
  passport, D-13), partner course links
  (OD-43), sample names, statuses and notifications, the "48 working
  hours" promise, the multi-country selection (one destination per
  application, OD-09).
- Fixed: on phones, the Next button on the last-but-one part submitted
  the form (React reused the button element as the submit button).

## New routes

### `GET /api/notifications` (any signed-in user)

200 `{ "items": [{ "id", "template", "applicationId", "createdAt",
"readAt" }], "unread": 3 }`. Own in-app notifications only, newest 20.
The payload is reduced to the application id. Screens choose the words
per template (DRAFT copy, OD-25). 401 anonymous.

### `POST /api/notifications/:id/read` (owner)

Same-site only. 200 `{ "id", "readAt" }`; already read returns the
first `readAt`. 404 for someone else's or an unknown id.

### `PUT /api/worker/profile`: `phone`

Optional `phone` in E.164 (`+639171234567`), stored unverified on the
account (OD-02). Leaving it out keeps the stored one; `null` clears it.
The intake view shown to staff does not include it.

## Tests

| Command | What |
|---|---|
| `npm test` | `notification.read_own`: allowed for every active role, 401 anonymous, 403 suspended |
| `npm run test:integration` | `worker-api.test.ts`: notifications own-only, no raw payload, 404 for others, cross-site refused, read once; phone validation, keep and clear; staff refused |
| Browser run (Playwright, not committed) | new worker on desktop 1280 and phone 390: sign in, profile, destination, failed upload then good upload, intake submit, Ops approves (API), all credentials, submit, Ops sends the passport back, dashboard and documents show the reason and no internal note, replace and resubmit |
