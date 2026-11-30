# Open decisions

Product and policy questions that must not be hard-coded as assumptions.
Each needs an owner decision (and an adviser where noted). Record the
answer, date and who decided, then update the affected docs.

Status of this file: DRAFT, updated 2026-11-30.

## Decided

| ID | Decision | Date | By |
|---|---|---|---|
| D-01 | Providers: Supabase (Postgres, Auth, Storage) | 2026-11-28 | Owner |
| D-02 | Pilot professions: nurse, caregiver, student. Allied is future | 2026-11-28 | Owner |
| D-03 | Pilot destinations: Germany, UK, USA, Australia, Japan, Middle East (18 requirement sets) | 2026-11-28 | Owner |
| D-04 | Upgrade Next.js 16.2.9 to 16.4.6 (and `eslint-config-next`) to clear the critical `npm audit` finding (was OD-17) | 2026-11-28 | Owner |
| D-05 | Upload complete runs with the service role only; the scanner re-checks the hash (was OD-26). Done in session 6 | 2026-11-30 | Built from the OD-26 proposed default after the owner said go on session 6; confirm |

## Open

| ID | Question | Why it matters | Proposed default (until decided) |
|---|---|---|---|
| OD-01 | Is NBI / police clearance required, and for which profession x destination? Prototype: mandatory everywhere. Brief: "later". | Changes every checklist | Stored as a normal requirement item per set. Seed marks it optional and flags the set for review. |
| OD-02 | SMS OTP verification in the pilot? | Cost, provider choice | Email verification only; phone stored unverified. |
| OD-03 | Selfie / liveness collection? | Extra biometric data under RA 10173 | Not collected. Manual review of a government ID. |
| OD-04 | School cohort import (CSV) and invite codes in the first release? | New tables and partner role | Deferred. `source = cohort` with a free-text code. |
| OD-05 | Translation and notarisation scope for the pilot | Partner access, extra file links | `needs_translation` flag on items only; no translator access yet. |
| OD-06 | Retention periods for applications, files, audit events, revoked accounts; deletion request procedure | RA 10173 compliance | DRAFT: application data 5 years after last activity, audit 7 years. Needs adviser. |
| OD-07 | What do Verified Level 1 and Level 2 cover per destination? | Badge meaning shown to employers | Level 1 = all required level-1 items verified; Level 2 = all required items verified. |
| OD-08 | Malware scanner (Supabase has none) and budget | Files must be scanned before reviewers see them | Files stay hidden from reviewers until a scanner exists. (Marked answered in the plan doc; answer not recorded in the repo yet.) |
| OD-09 | One destination per application, or several? Vault lets a worker select many. | Checklist and review scope | One application per profession x destination; a worker may hold several applications. |
| OD-10 | Actual document list per profession x destination (18 sets). Prototype lists are nurse-only. | Workers get the wrong checklist | Sets seeded as `draft`; owner signs off each before publishing. |
| OD-11 | Is "Middle East" one destination or split by country (KSA, UAE, Qatar...)? | Requirements differ by country | One destination for now; data model allows splitting. |
| OD-12 | Do employers sign up themselves (approved by ops) or are they created by ops? | Public sign-up surface | Self sign-up creates a `pending` org; ops approves. (Marked answered in the plan doc; answer not recorded in the repo yet.) |
| OD-13 | Admin tiers: is `ops_reviewer` + `ops_admin` the right split for "Standard Admin" / "Super Admin"? | Role model | Yes, plus a separate applicant-file permission flag. (Marked answered in the plan doc; answer not recorded in the repo yet.) |
| OD-14 | Consent and privacy notice text, data sharing with employers | RA 10173 | DRAFT text only; worker opts in to employer sharing. Needs adviser. |
| OD-15 | Supabase project region and plan for the pilot | Data location, pausing on free tier | Singapore region; free tier for development only. |
| OD-16 | Where does the `supabase/` folder live, and should the nested `CDCare-main/CDCare-main/frontend` path be flattened? | Folder structure change needs owner approval | Keep nesting; put `supabase/` inside `frontend/`. |
| OD-18 | Shared store for app-level auth rate limits (sign-in, sign-up, later reset and OTP) | The in-memory limiter is per server process; several instances each allow the full limit | In-memory for development. Before launch: a Postgres table behind a server function, or a hosted KV. |
| OD-19 | Supabase sees the app server's IP for every server-side sign-in, so its per-IP auth limits are shared by all users | Real users could be blocked together at peak | Check hosted limits and client-IP forwarding before launch; add CAPTCHA (Supabase setting) if needed. |
| OD-20 | Password reset and the "Forgot password" link (still a prototype alert) | Users locked out; reset must be rate limited | Next auth slice: email reset link through `/auth/callback`, same limits as sign-in. |
| OD-21 | The registration form's profession choice (nurse / caregiver / student) is not stored at sign-up | Needed to start the first application | Done in session 4: `POST /api/applications` takes profession and destination. The registration form still needs wiring to it. |
| OD-22 | Must a worker accept the privacy notice and consent text before creating or submitting an application? | RA 10173: lawful basis for processing ID and licence data | Not enforced yet: consent text is DRAFT (OD-14). Before real data, block submit until `worker_profiles.consented_at` is set. |
| OD-23 | Can a worker change name or date of birth after submitting intake? | Ops compares them with the ID document | Allowed for now (no lock). Proposed: lock after submit, changes through an Ops request. |
| OD-24 | Is the ID document the only required intake item, and which IDs are accepted? | Submit is blocked until every required intake item has a file | Seed: `ph_gov_id` required at intake for nurse sets. Owner to confirm per pathway (OD-10). |
| OD-25 | Who sends notifications, through which channel, and with what wording? | Workers need to know about decisions | Rows are queued `in_app` with a template code; no sender yet. |
| OD-27 | Clean-up of failed, expired and superseded file versions | Bytes from failed uploads stay in the bucket; old versions are kept for decision history. RA 10173 proportionality and retention (OD-06) | Keep everything for now. Add a service-role job that expires stale uploads (`private.vault_expire_stale()`), removes objects of failed or expired rows, and purges old versions per OD-06. |
| OD-28 | Must consent be recorded before a worker uploads an ID or licence? | Government IDs are sensitive personal information under RA 10173 | Not enforced (consent text is DRAFT, OD-14, OD-22). Proposed: block upload initiate until `worker_profiles.consented_at` is set, once the text is approved. |
| OD-29 | Can Ops reject a whole credentials application (for example a forged document), not only single items? | The state machine has `in_review -> rejected`, but decisions are per item today | Not built. Items can be rejected; the worker may upload again. Proposed: an ops-admin-only case rejection with reason, audited. |
| OD-30 | How long may a verification last when a document has no printed expiry or validity rule? And which items have validity rules (police clearance, medical, language)? | Sets `expires_at` and the badge expiry shown to employers | Cap of 24 months from the verification day (`private.review_limits()`). No `validity_months` seeded; owner to set them per item (with OD-10). |
| OD-31 | Do internal review notes fall under a worker's RA 10173 access request? | Notes are personal data about the worker | Notes are never shown in the app. Handle access requests manually with the adviser; tell reviewers to write notes as if the worker could read them. |
| OD-32 | Should applicant-file access for ops admins be global, and should an ops admin without the permission be assignable as a reviewer? | Admin with the permission can open every applicant's clean files; an assigned admin without it cannot open files of their own case | Matrix rule kept as is. Proposed: grant the permission to few people, review grants monthly, and assign only `ops_reviewer` staff to cases. |
