# 06. Auth, roles and the permission layer (session 3)

Status: built and tested locally. DRAFT for owner review.

## How a request is checked

1. `src/proxy.ts` refreshes the Supabase session cookie on every page
   and keeps each dashboard to its portal. Anonymous users go to that
   portal's login with `?next=`; signed-in users of another portal go
   to their own home. Routing guard only.
2. Route handlers: same-origin check (POST), Zod validation, rate
   limit, then a domain service. No DB access in route files.
3. Services build the caller with `getActor()` (verified with the Auth
   server, roles from `memberships`), load the record's facts with the
   caller's RLS-scoped client, and call `authorize()`.
4. RLS repeats the ownership checks as a backstop.

## Portals

| Portal | Who | Sign-in page | Home |
|---|---|---|---|
| worker | user with no staff membership | `/login` | `/dashboard/worker` |
| ops | active `ops_reviewer` / `ops_admin` | `/dashboard/ops/login` | `/dashboard/ops` |
| employer | member of an active employer org | `/dashboard/healthcare/login` | `/dashboard/healthcare` |

A user with any staff membership is never treated as a worker. Members
of a `pending` employer org cannot sign in yet (OD-12). The prototype's
"Employer Portal" constant pointed at the ops route; `lib/routes.ts`
now names `OPS_PORTAL` and `HEALTHCARE_PORTAL` separately.

## `authorize(actor, action, resource?)`

`src/server/identity/authorize.ts`. Pure function from
`04-permission-matrix.md`.

| Result | When |
|---|---|
| 401 | No session |
| 404 | Caller is not the owner, the assigned reviewer or an ops admin |
| 403 | Caller can see the record but the role may not do this |
| 409 | Right role, wrong state (for example submit while in review) |

## API contracts

All errors: `{ "error": { "code", "message", "details"? } }`, with
`Cache-Control: no-store`.

### `POST /api/auth/sign-in`

```json
{ "email": "worker.a@example.test", "password": "...", "portal": "worker" }
```

| Status | Body |
|---|---|
| 200 | `{ "redirectTo": "/dashboard/worker" }` + HttpOnly cookies |
| 400 | `validation_error`, `details` per field |
| 401 | `invalid_credentials` (same for unknown email) |
| 403 | `wrong_portal`, `email_not_confirmed`, `organization_pending`, `bad_origin` |
| 429 | `rate_limited`, `Retry-After` header |

### `POST /api/auth/sign-up` (workers only)

```json
{ "email": "...", "password": "...", "displayName": "..." }
```

Password: 10 to 72 characters with lower, upper and a digit (matches
`supabase/config.toml`). 202 `{ "status": "confirmation_sent" }` for new
and existing emails alike. 400 / 403 / 429 as above. The email link
goes to `/auth/callback`, which sets the session and redirects to
profile setup.

### `POST /api/auth/sign-out`

204. Revokes this device's session and clears the cookies. Other
devices stay signed in (D-10).

### `GET /api/applications/:id`

200 with `id, publicRef, profession, destination, stage, status,
submittedAt, version`. 401 anonymous, 404 for anyone else (including a
malformed id).

## Cookies and limits

- Auth cookies: `HttpOnly`, `SameSite=Lax`, `Secure` in production.
  No browser Supabase client; tokens never reach page scripts.
- Sign-in lockout: 5 wrong tries for one email from one IP (within
  15 minutes) lock sign-in for that pair for 5 minutes (`429`,
  `Retry-After: 300`). Unknown emails count the same, so the lock
  shows nothing about who has an account. A right password clears the
  count. Kept in Postgres (`sign_in_failures`, server-only functions)
  under sha256(ip | email), so every server instance agrees. Per IP +
  email on purpose: a stranger cannot lock the owner out everywhere.
  The hash can be matched back to a known email by trying IPs, so it
  is treated as personal data (RA 10173): rows older than a day are
  deleted on the next wrong try anywhere.
- Also 30 sign-in tries per 5 minutes per IP and 5 sign-ups per hour
  per IP, in memory (OD-18, OD-19).

## Tests

| Command | What |
|---|---|
| `npm test` | `authorize()` unit tests, negative cases first |
| `npm run test:integration` | Real Supabase sessions and RLS, plus HTTP tests against a running app (proxy, cookies, sign-up email round trip) |

Integration setup: `npx supabase start`, copy keys into `.env.local`
(see `.env.example`), `npm run build && npm start`, then run the tests.

## Not in this slice

Password reset (OD-20), employer self sign-up (OD-12, slice 3b), ops
staff invites, and reading real data in the dashboards (sessions 4-6).
