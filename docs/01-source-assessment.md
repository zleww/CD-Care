# 01. Source assessment

Status: DRAFT for owner review. Checked on branch `main` at commit
`842f9b1` (2026-11-28). All paths are relative to
`CDCare-main/CDCare-main/frontend/src/` unless stated.

## 1. Summary

The repository is a front-end-only Next.js prototype. Every screen works
from React state, hardcoded arrays or `localStorage`. There is no server
code, database, authentication, file storage, test suite or environment
file. All five findings listed in `CLAUDE.md` are confirmed below, with
some extra issues that affect the backend design.

Baseline stack (from `frontend/package.json`): Next.js 16.2.9, React
19.2.4, Tailwind 4, TypeScript 5, lucide-react. Next 16 renames
`middleware.ts` to `proxy.ts` (confirmed in
`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`,
line 11).

## 2. Verified findings from CLAUDE.md

### 2.1 Simulated sign-in (confirmed)

| Screen | Location | Behaviour |
|---|---|---|
| Worker login | `app/login/page.tsx:29-39` | `setTimeout` 1 s, then `router.push('/dashboard/worker')` for any non-empty input |
| Worker sign-up | `app/dashboard/worker/registration/page.tsx:49-61` | Opens an "email confirmation" modal; nothing is sent; continue goes to profile setup |
| Employer login | `app/dashboard/healthcare/login/page.tsx:13-19` | Plain `router.push('/dashboard/healthcare')` |
| Employer sign-up | `app/dashboard/healthcare/signup/page.tsx:15-21` | Plain `router.push` ("Simulate account creation") |
| Ops login | `app/dashboard/ops/login/page.tsx:13-19` | Plain `router.push('/dashboard/ops')` |
| Logout | `app/dashboard/worker/page.tsx:296` | `router.push('/')`; no session to end |

No route is protected. Any visitor can open `/dashboard/ops` directly.

### 2.2 Browser-only jobs and inquiries (confirmed)

- `cdcare_job_posts`: written in `app/dashboard/healthcare/page.tsx:165`
  and `:186`, read in `:146` and on the landing page `app/page.tsx:64`.
  Falls back to `DEFAULT_FACILITY_JOBS` (`healthcare/page.tsx:99`) and
  `DEFAULT_JOBS` (`app/page.tsx:32`).
- `cdcare_ops_inquiries`: written in `healthcare/page.tsx:203-212`, read
  in `app/dashboard/ops/page.tsx:74`.
- Reads go through `lib/useLocalStorageItem.ts` (added in the lint fix).

Effect: data never leaves one browser. An employer's job post is not
visible to anyone else, and ops never sees a real inquiry.

### 2.3 Hardcoded sample data (confirmed)

| Data | Location |
|---|---|
| Worker dashboard identity and statuses | `app/dashboard/worker/page.tsx:97-109` (`'Jane Marie Doe'`, fixed `vaultStatuses` incl. an ops comment) |
| Ops triage queue | `app/dashboard/ops/page.tsx:40-45` (`INITIAL_CANDIDATES`) |
| Ops user management | `app/dashboard/ops/page.tsx:47-53` (`INITIAL_SYSTEM_USERS`) |
| Ops applicants list | `app/dashboard/ops/applicants/page.tsx:16-21` |
| Ops applicant detail | `app/dashboard/ops/applicants/[id]/page.tsx:30-36` |
| Employer candidate cards | `app/dashboard/healthcare/page.tsx:36` (`MOCK_CANDIDATES`) |

The same IDs show different statuses on different screens (for example
`CD-94021` is "Under Review" in `ops/page.tsx:41` and "Verified" in
`ops/applicants/page.tsx:17`). Sample people have realistic names and
emails; seed data must use clearly synthetic values instead.

### 2.4 Vault stores no file (confirmed)

`app/dashboard/worker/upload-credentials/page.tsx:241-262`:
`handleFileUpload` checks `file.size > 5 MB` in the browser, then keeps
only `{ name, size }` in React state and sets status `'Uploaded'`. The
file bytes are discarded. "Submit & Go to Dashboard" (`:623-631`) only
opens a success modal. A reload loses everything. There is no type check,
no server check, and success is shown without any upload.

### 2.5 Police / NBI clearance mandatory everywhere (confirmed)

`upload-credentials/page.tsx:61-66` defines `nbi_clearance` with
`category: 'ph_baseline'`, `isMandatory: true` and all six destinations.
The landing page copy repeats it (`app/page.tsx:256`), the ops screens
show it as uploaded (`ops/page.tsx:509`, `ops/applicants/[id]/page.tsx:32`)
and the employer view claims it is verified (`healthcare/page.tsx:575`).
The brief lists it as "(later)". Left unresolved; see
`open-decisions.md` OD-01.

### 2.6 "Employer Portal" naming mismatch (confirmed)

`lib/routes.ts:10-15` exports `EMPLOYER_PORTAL = '/dashboard/ops'` and
aliases `OPS_PORTAL` to it. The real employer screens live under
`/dashboard/healthcare`. In data, roles will be named `employer_*` and
`ops_*`; route constants get fixed when roles are wired (session 3).

## 3. Additional findings

1. **Two requirement lists disagree.** `worker/page.tsx:48-86`
   (`COUNTRY_REQUIREMENTS`) and `upload-credentials/page.tsx:50-194`
   (`documentDefinitions`) list different documents for the same country.
   Example: the dashboard puts Diploma and TOR in Germany's list; the
   vault treats them as optional boosters (`:171-191`, `requiredFor: []`).
2. **Requirements are nurse-only.** Lists assume PRC licence, NCLEX,
   NMC, AHPRA. Caregiver and student pathways (in pilot scope) have no
   requirement content yet, except Japan's TESDA caregiver item.
3. **Profession options do not match the brief.**
   `worker/profile-setup/page.tsx:283-285` offers nurse, caregiver and
   "Student / Allied Health" (`value="allied"`). The brief treats student
   as a pilot profession and allied as future.
4. **Multiple destinations per worker.** The vault lets a worker select
   several countries at once (`upload-credentials/page.tsx:46`,
   `:198-207`). The assignment models one destination per application.
   See OD-09.
5. **No intake source.** Nothing records direct / cohort / referral, and
   profile setup (`profile-setup/page.tsx:50-53`) only navigates.
6. **Review actions are local only.** `ops/applicants/[id]/page.tsx:43-50`
   sets a local status and shows a toast. The comment box mixes the
   worker-facing reason and the internal note into one field.
7. **Dead code.** `ops/applicants/[id]/CandidateProfileClient.tsx` is
   not imported anywhere.
8. **Client-side role switch.** `ops/page.tsx:59` lets the viewer flip
   between "Super Admin" and "Standard Admin" in state; role changes
   (`:89-113`) change nothing outside the page.
9. **Status vocabularies are inconsistent.** Worker dashboard uses
   Verified / Under Review / Missing / Rejected; vault adds Uploaded and
   Expired; ops uses Flagged / Pending Audit / Approved. The backend will
   own one vocabulary (see `05-status-transitions.md`) and the UI will
   render what the server reports.

## 4. Gaps against the brief and assignment (Stage 0-1)

| Needed | Present |
|---|---|
| Real accounts, sessions, roles per organisation | None |
| Draft save and resume of intake | None (state lost on reload) |
| Contact verification (email; SMS open) | Fake modal only |
| Identity evidence with manual review | Not modelled |
| Eligibility record (licence, experience, English, relocate) | Form fields exist, not saved |
| Intake decision: approve / reject / request info | None |
| Versioned checklist per profession x destination | Two hardcoded lists |
| Private storage, file versions, scan | None |
| Worker review-before-submit, replace one item | None |
| Assigned ops queue, decision with reason + internal note | Local toast |
| Verification level and expiry | None |
| Audit trail, notifications | None |
| Tests, CI, `.env.example` | None |

## 5. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Sensitive personal data (RA 10173) collected before policies are approved | Legal exposure | No real applicant data until launch checklist passes; consent and retention texts marked DRAFT |
| Service-role key leaks to the browser | Full DB bypass | Import only under `src/server/`; never `NEXT_PUBLIC_`; grep check in CI |
| Files shown before a malware scan | Reviewer compromise | Reviewers get a signed URL only when `scan_state = clean` |
| Requirement content for 18 profession x destination pairs is unknown | Wrong checklist for workers | Requirement sets are data, published by ops admin; owner signs off each set (OD-10) |
| Free-tier Supabase pauses after inactivity | Demo downtime | Accept for development; review plan before pilot |
| Nested folder `CDCare-main/CDCare-main/frontend` | Tooling friction | Keep for now; flattening needs owner approval |
| `npm audit` (2026-11-28): 18 vulnerabilities, 1 critical in `next` 16.2.9; fix is 16.4.6 (not a major bump) | Known framework flaws | Resolved: upgraded to 16.4.6 with owner approval (D-04); `npm audit` now reports 0 |
| Two reviewers act on one case | Duplicate or lost decisions | Version column + idempotency keys |
