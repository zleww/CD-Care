# CDCare: project rules for Claude Code

Place this file at the repo root (next to README.md). `CDCare-main/CDCare-main/frontend/CLAUDE.md` and `AGENTS.md` already exist; keep them. Next.js 16.2.9 has breaking changes, so read `node_modules/next/dist/docs/` before writing Next code.

## What this is
Recruitment and credential verification platform for Philippine healthcare workers going abroad. First pilot: Philippine registered nurses targeting Germany. Full requirements: `docs/assignment.md` (scope) and `docs/brief.md` (product brief). If either is missing, stop and ask.

## Scope of the current assignment
Product requirements, database, backend, frontend integration contracts. NOT visual design, branding, layout or animation. Do not restyle existing screens. Only wire them to the backend when a task says so.

## Starting state (verify on the branch before relying on it)
- Next.js 16.2.9, React 19, Tailwind 4, TypeScript. No backend, DB, auth, tests, `.env`, or middleware/proxy.
- Login pages redirect after a `setTimeout` or a plain `router.push`. No real sign-in.
- Jobs and ops inquiries live in `localStorage` (`cdcare_job_posts`, `cdcare_ops_inquiries`).
- Worker dashboard, ops applicants list and vault statuses are hardcoded sample data.
- Vault upload keeps only a file name and size in React state. No file is stored.
- Prototype requirements mark NBI / police clearance mandatory for all countries. The brief lists it later. UNRESOLVED: do not hard-code either, make it configurable data.
- The prototype labels the ops route as "Employer Portal". Fix the naming mismatch when wiring roles.

## Architecture rules
- One deployable Next.js app. Domain modules under `src/server/` (server-only): identity, intake, credentials, reviews, organizations, notifications, audit.
- Route handlers stay thin: validate (Zod) -> authenticate -> authorize -> call a domain service -> typed response. No DB access or business rules in components or route files.
- Postgres, versioned migrations in git, synthetic seed only. Money (if any) in integer centavos, timestamps as timestamptz.
- Model application stage, file processing state and review outcome as separate fields. A failed scan must never mark a credential rejected.
- Every read, mutation and file access: server checks role, org membership, ownership or assignment, and record state. Return only permitted fields. Default deny. Use 404 where 403 would leak existence.
- Submission and review writes are transactional. Decision + audit event commit together. Notifications queue after commit. Use idempotency keys and optimistic locking (version column) for retries and two reviewers on one case.
- Internal ops notes and worker-facing reasons are separate fields with separate permissions.
- Files: private storage, short-lived signed URLs, type/size allow-list, scan before reviewers can see. Never log file contents, credentials or secrets.

## Security and legal (Philippine context)
- No secrets in frontend, chat, or git. `.env` ignored, `.env.example` committed. Never prefix secrets with `NEXT_PUBLIC_`.
- Rate limit login, signup, reset and OTP. Hash passwords via the auth provider. HttpOnly, Secure, SameSite cookies.
- Applicant data includes government IDs and credentials. Treat as sensitive personal information under RA 10173. Retention, consent text and data-sharing rules need the project owner and an adviser. Draft them, label them DRAFT, never present as final.
- No real applicant data until the launch checklist passes.

## Working rules
- Ask before changing the stack, provider or folder structure, or deleting anything.
- Never claim a command ran or passed unless you ran it and saw the output. Report exact commands and results.
- Keep changes small and scoped. One vertical slice per session, commit per slice.
- Done means: `npm run build`, `npm run lint`, `npx tsc --noEmit`, integration tests, and `npm audit` all run and reported.
- Unresolved product decisions go in `docs/open-decisions.md`, not into code as assumptions.
