# Open decisions

Product and policy questions that must not be hard-coded as assumptions.
Each needs an owner decision (and an adviser where noted). Record the
answer, date and who decided, then update the affected docs.

Status of this file: DRAFT, updated 2026-12-01.

## Decided

| ID | Decision | Date | By |
|---|---|---|---|
| D-01 | Providers: Supabase (Postgres, Auth, Storage) | 2026-11-28 | Owner |
| D-02 | Pilot professions: nurse, caregiver, student. Allied is future | 2026-11-28 | Owner |
| D-03 | Pilot destinations: Germany, UK, USA, Australia, Japan, Middle East (18 requirement sets) | 2026-11-28 | Owner |
| D-04 | Upgrade Next.js 16.2.9 to 16.4.6 (and `eslint-config-next`) to clear the critical `npm audit` finding (was OD-17) | 2026-11-28 | Owner |
| D-05 | OD-26 confirmed: the app server reads the upload, checks its type from the bytes and computes SHA-256; upload complete is service role only; the scan-result handler rejects a mismatched hash. Reviewer access stays blocked until a clean scan; the scanner itself is still OD-08 | 2026-11-30 | Owner (Jy) |
| D-06 | OD-29: whole-application rejection is an exception. Assigned reviewers decide documents and request corrections; only an authorised ops admin rejects the whole application, for a documented case-level reason (confirmed forgery, required eligibility not met), with a worker-facing reason, an audit entry and a reconsideration route. Built in session 6 | 2026-11-30 | Owner (Jy) |
| D-07 | OD-30: 24 months is the maximum age of a verification. Expiry is the earliest of the issuer's expiry, an approved freshness rule, or 24 months from verification. Issuer expiry for passports, expiring IDs and licences; freshness periods for police clearances, medical certificates and language evidence where the destination or receiving body requires one; none for diplomas, transcripts and past employment certificates unless a pathway requires it. Exact periods go in the approved checklists (OD-10) | 2026-11-30 | Owner (Jy) |
| D-08 | OD-31: internal notes are included in the privacy review of a verified RA 10173 access request. Kept out of the routine dashboard and automatic export. The DPO reviews the notes by content, provides the worker's personal data within the right of access, redacts third-party information and documents any withholding | 2026-11-30 | Owner (Jy) |
| D-09 | OD-32: ops admins get queue oversight; file access is case-scoped. Assigned reviewers open clean files of their own cases. An ops admin needing a file for an escalation gets explicit, time-limited access to that case with a recorded reason and an access log. Admins are assigned as reviewers only when they also hold the reviewer role. The admin file permission is off by default. Built in session 6 | 2026-11-30 | Owner (Jy) |
| D-10 | OD-40: signing out ends only the session on the current device. Other devices stay signed in until they sign out or their session expires. | 2026-12-01 | Owner |
| D-11 | Launch gates: no real applicant data until a malware scanner is live (OD-08), and the privacy notice, consent text, retention rules (OD-06, OD-14, OD-22, OD-28) and Terms and agreement are final. | 2026-12-01 | Owner |
| D-12 | OD-08: the malware scanner is ClamAV (clamd) on a small server we run, so uploaded IDs never leave our setup. The app scans each upload right after its hash is checked; a retry job scans files left pending. Host and budget (about US$10 a month) are chosen with app hosting. | 2026-12-01 | Owner (Jy) |
| D-13 | OD-41 reopened: collect "Sex (as on passport)", Male or Female, because visa and employer forms abroad ask for it. Handled as sensitive personal information under RA 10173 (adviser to confirm): stored in its own table that only the worker reads or writes, and listed in the privacy notice (OD-14). | 2026-12-01 | Owner (Jy) |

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
| OD-21 | The registration form's profession choice (nurse / caregiver / student) is not stored at sign-up | Needed to start the first application | Wired in the worker screens slice: the choice is kept in the browser tab and pre-fills the profile screen; the application is created with it on the documents screen. Not stored on the account. |
| OD-22 | Must a worker accept the privacy notice and consent text before creating or submitting an application? | RA 10173: lawful basis for processing ID and licence data | Not enforced yet: consent text is DRAFT (OD-14). Before real data, block submit until `worker_profiles.consented_at` is set. |
| OD-23 | Can a worker change name or date of birth after submitting intake? | Ops compares them with the ID document | Allowed for now (no lock). Proposed: lock after submit, changes through an Ops request. |
| OD-24 | Is the ID document the only required intake item, and which IDs are accepted? | Submit is blocked until every required intake item has a file | Seed: `ph_gov_id` required at intake for nurse sets. Owner to confirm per pathway (OD-10). |
| OD-25 | Who sends notifications, through which channel, and with what wording? | Workers need to know about decisions | Rows are queued `in_app` with a template code; no sender yet. |
| OD-27 | Clean-up of failed, expired and superseded file versions | Bytes from failed uploads stay in the bucket; old versions are kept for decision history. RA 10173 proportionality and retention (OD-06) | Keep everything for now. Add a service-role job that expires stale uploads (`private.vault_expire_stale()`), removes objects of failed or expired rows, and purges old versions per OD-06. |
| OD-28 | Must consent be recorded before a worker uploads an ID or licence? | Government IDs are sensitive personal information under RA 10173 | Not enforced (consent text is DRAFT, OD-14, OD-22). Proposed: block upload initiate until `worker_profiles.consented_at` is set, once the text is approved. |
| OD-33 | Escalation grants (D-09): who approves them, and for how long? | Today an ops admin with the file permission grants themselves access to one case for 60 minutes, with a reason | Self-service with a recorded reason, 60 minutes (`private.review_limits()`). Review grants weekly. Possible later: a second admin approves. |
| OD-34 | Reconsideration (D-06): how long may a worker ask, and must a different admin decide it? | Fairness and four-eyes review | 30 days after the rejection; any ops admin may decide. Proposed: a different admin from the one who rejected, once Ops has more than one admin. |
| OD-35 | Adding ops staff, changing roles and the file-access permission from the admin area | Role changes decide who sees applicant data; they need an audit trail and protection against an admin removing the last admin | The admin area lists staff read only. Changes are made in the database by the project owner. Proposed: a `staff.manage` screen with reason, audit event and a last-admin guard. |
| OD-36 | Should the Ops console's prototype "Staff and roles" tab (sample data) be removed now that `/dashboard/admin/staff` shows real staff? | Two places that look like staff management, one fake | Kept for now with its "sample data" notice. Proposed: remove it. |
| OD-37 | Who may read file-access grant reasons, and how long are grants kept? | The reason is free text that every ops admin sees in `/dashboard/admin/file-access`; RA 10173 retention and proportionality (OD-06) | DRAFT: all ops admins read it; the form asks admins to leave out personal details; rows are kept with the audit log until OD-06 sets retention. |
| OD-38 | Landing page wording about privacy and checks ("stored privately", "a person checks every file", "not shared with facilities"), and the missing Terms and privacy notice links | Public claims on a page that collects government IDs must match what the system does (RA 10173 transparency) | DRAFT copy, backed by the current design (private storage, ops review, no facility file access). Owner and adviser to approve the final wording and add Terms and privacy notice pages before launch. |
| OD-39 | Landing job feed reads posts from the browser's localStorage | Posts are not reviewed and not shared between devices | Example listings are labelled as examples. Proposed: a server endpoint that serves only reviewed job posts, wired with the employer job slice. |
| OD-42 | Destination and profession lists on the worker screens are fixed in the frontend, and only the nurse x Germany set is published locally | Screens can offer a pathway the server refuses | The server answers 409 for an unpublished pathway and the screen says it is not open yet. Proposed: an endpoint listing published pathways. |
| OD-43 | Partner course links on the upload screen (Goethe, NCLEX, OET and others) | The prototype showed partner names and placeholder links that no agreement backs | Removed from the wired screen. Add back only with real partners and links. |
| OD-44 | Who else may see sex as on passport: reviewers matching it to the passport, or employers once sharing exists? | RA 10173 proportionality; employer forms need it | Worker only. Reviewers check it on the passport itself. Sharing waits for the consent flow (OD-14). |
| OD-45 | Where the scanner and the retry job run, and how often | clamd has no login, so it must sit on a private network with the app; files wait unscanned while it is down | Same private network as the app; the retry job every 5 minutes. Decide with app hosting. |
