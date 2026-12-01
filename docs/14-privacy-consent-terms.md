# 14. Privacy notice, consent, Terms and retention

Status: built and tested locally. All legal text is DRAFT until the
owner and an adviser approve it (D-11, OD-06, OD-14, OD-22, OD-28,
OD-38). Items marked "To be decided" on the pages are decisions, not
wording to ship.

## Pages

| Path | What |
|---|---|
| `/privacy` | Privacy notice (public). Lists everything the code collects, including sex as on passport (D-13) and the ClamAV upload scan (D-12), who can see it, retention and RA 10173 rights |
| `/terms` | Terms of use (public) |
| `/dashboard/worker/consent` | Consent screen before any personal details; once accepted, shows what was accepted and lets the worker withdraw |

The landing footer and the registration form link both pages (closes
the missing links in OD-38). Text lives in `src/lib/legal/`, versioned
in git. Each wording change is a new version that workers accept again.

## Consent (OD-22, OD-28)

Data: `public.legal_documents` (current version per kind, readable by
anyone) and `public.consent_records` (one row per worker, document and
version; own rows only, no staff access). Writes only through
`consent_accept()` and `consent_withdraw()`, which write the audit
event in the same transaction.

Rule: a worker must hold a live acceptance of the current privacy
notice, Terms and processing consent before they can save profile
details or sex as on passport, start an application, save intake
answers, upload a file or submit. The server answers `403
consent_required`; triggers on `worker_profiles`,
`worker_passport_details`, `applications`, `eligibility_records`,
`credential_files` and `submissions` repeat the rule in the database.
Reading their own data is never blocked (right of access).

| Route | |
|---|---|
| `GET /api/worker/consent` | Current versions, which are accepted, `complete` |
| `POST /api/worker/consent` | `{ privacyNotice, terms, processingConsent }`: the versions shown. A stale version gets `409 consent_outdated` and nothing is written. Repeat is a no-op |
| `POST /api/worker/consent/withdraw` | Withdraws all live acceptances. History is kept |

Workers only (`consent.manage`); staff get 403. The screens send a
worker without consent from the profile and documents screens to the
consent screen and back. Existing `worker_profiles.consent_version`
and `consented_at` are no longer used (OD-48).

## Retention (D-14, D-15)

Periods are rows in `private.retention_rules`, mirrored in
`src/lib/legal/retention.ts` for the privacy notice; a test checks
they match. `retention_report()` (service role only) counts records
past their period. The owner approved the periods (D-14) and the
deletion method (D-15) on 2026-12-01. Nothing is deleted
automatically yet: the purge job is still to be built, before launch.

The controller is named as CDCare, United States (D-16). Changing
the wording made new versions (`2026-12-01.2-draft`) of the privacy
notice and Terms, so workers accept them again.

| Data | Period | From | Then |
|---|---|---|---|
| Failed, expired or refused uploads | 30 days | upload start | delete |
| Notifications | 1 year | created | delete |
| Withdrawn or rejected applications | 5 years | closed | review |
| Inactive accounts | 2 years | last activity | review |
| Audit events | 7 years | event | review |
| Consent records | 7 years | withdrawal | review |

## Tests

| Command | What |
|---|---|
| `npm test` | `legal.test.ts`: versions, sections, notice lists sex and ClamAV and every retention rule, contract, `consent.manage` workers only |
| `npm run test:integration` | `consent.test.ts`: DB versions and retention match the code; before consent profile and application get 403; stale version 409; accept, repeat, withdraw, re-accept; reading stays allowed; cross-site 403; staff 403; anon 401; pages public with the DRAFT banner. Other suites create workers who have consented |
| `npx supabase test db` | `07_consent.test.sql`: triggers block writes after withdrawal, stale versions refused, history kept, no direct inserts, staff cannot consent or read, a new version needs consent again, anon cannot run the report |
