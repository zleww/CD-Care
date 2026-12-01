# 15. Password reset (OD-20)

All three sign-in pages (worker, Ops, employer) link to
`/forgot-password?portal=<portal>`.

## Flow

1. `POST /api/auth/password-reset` `{ email, portal }`. Same-origin
   check, Zod, rate limits (10 per IP and 3 per IP + email, per hour,
   on top of Supabase's own). Calls `resetPasswordForEmail` with
   `/auth/callback?next=/reset-password?portal=<portal>`. Always
   `202`, so the form never reveals whether an account exists. Supabase
   errors (including its per-email 429, which only real accounts hit)
   are ignored for the same reason.
2. The email link goes through the existing `/auth/callback`, which
   exchanges the code for a session cookie and opens
   `/reset-password`.
3. `POST /api/auth/password` `{ password }`. Needs a session whose
   `amr` holds `recovery`: a normal signed-in session gets `403`, no
   session gets `401`. Same password rules as sign-up. After the
   change every session of the user is revoked (`scope: 'global'`),
   and the page sends them to their portal's sign-in.

## Limits

- PKCE: the link works only in the browser that asked for it, within
  one hour (`otp_expiry` default). Same as sign-up confirmation.
- Rate limits are in memory (OD-18).
- Hosted launch needs a custom SMTP sender; Supabase's built-in one
  is for testing only.

## Tests

`tests/integration/http.test.ts`, "password reset (OD-20)": unknown
email, no session, normal session, full round trip through Mailpit
(old password refused, new accepted, other device signed out), and
the per-address rate limit.
