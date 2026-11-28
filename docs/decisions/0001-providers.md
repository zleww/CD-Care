# 0001. Providers: Supabase

- Status: accepted by the owner on 2026-11-28
- Context: `docs/assignment.md` section 5 asks to choose and document the
  auth, storage and database providers before provider-specific code.

## Decision

Use Supabase for all three:

- **Database:** Supabase Postgres. Versioned SQL migrations in git,
  RLS on every table, synthetic seed only.
- **Auth:** Supabase Auth, email + password with email confirmation.
  Cookie sessions through `@supabase/ssr`, HttpOnly, Secure, SameSite.
  Roles live in our `memberships` table, not in user-editable metadata.
- **Storage:** one private bucket for credential files, size and mime
  limits on the bucket, uploads through signed upload URLs, reads
  through short-lived signed URLs issued by the server.

The app stays one deployable Next.js 16 project. Server code under
`src/server/` uses a user-scoped client (RLS applies) by default and the
service-role client only inside audited server functions.

## Alternatives considered

- Neon + Auth.js + S3-compatible storage: more control, but three
  providers to wire and secure, and no row-level security integrated
  with auth.

## Consequences

- No built-in malware scanning: a scanner must be added (OD-08).
- Free tier pauses after inactivity: fine for development only.
- Multi-step writes (decision + audit) run inside Postgres functions,
  because the JS client cannot hold a transaction.
- Secrets: `SUPABASE_SERVICE_ROLE_KEY` is server-only and never gets a
  `NEXT_PUBLIC_` prefix. Only the URL and anon key are public.
