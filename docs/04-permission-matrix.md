# 04. Permission matrix (Stage 0-1)

Status: DRAFT for owner review.

Rules that apply to every row:

- Default deny. The server checks role, organisation membership,
  ownership or assignment, and record state on every read, write and
  file access, then RLS repeats the ownership check as a backstop.
- When a caller may not know a record exists, return `404`, not `403`.
- Responses return only the fields listed for that role.
- Applicant files are served only as signed URLs valid for about 60
  seconds, and each URL issue writes an audit event.

## Actors

| Actor | How it is determined |
|---|---|
| Anonymous | No session |
| Worker (owner) | Session user owns the `worker_profiles` row behind the record |
| Other worker | Signed-in worker who does not own the record |
| Employer member | Active `employer_member` / `employer_admin` membership in a verified employer org |
| Reviewer, assigned | `ops_reviewer` with an active `review_assignments` row for the case |
| Reviewer, unassigned | `ops_reviewer` without an assignment for the case |
| Ops admin | `ops_admin` membership in the CD Care ops org |
| Ops admin + file permission | Ops admin with `can_access_applicant_files = true` |
| Partner | `school_coordinator` / `translator` (later; no Stage 0-1 access) |

Legend: **Y** allowed, **-** denied (404 when it would reveal existence),
**own** only own records, **S** allowed only in the listed state.

## Identity and configuration

| Resource / action | Anon | Worker | Other worker | Employer | Rev. assigned | Rev. unassigned | Ops admin |
|---|---|---|---|---|---|---|---|
| Sign up as worker | Y | - | - | - | - | - | - |
| Sign up employer org (pending) | OD-12 | - | - | - | - | - | - |
| Read own profile | - | own | - | own | own | own | own |
| Read worker personal data | - | own | - | - | Y (case only) | - | Y |
| Invite ops staff, change roles | - | - | - | - | - | - | Y |
| Grant applicant-file permission | - | - | - | - | - | - | Y (not to self) |
| Approve employer org | - | - | - | - | - | - | Y |
| Read published requirement sets | Y (public summary) | Y | Y | Y | Y | Y | Y |
| Create / publish requirement set | - | - | - | - | - | - | Y |

## Applications and intake

| Resource / action | Worker | Other worker | Employer | Rev. assigned | Rev. unassigned | Ops admin |
|---|---|---|---|---|---|---|
| Create application | Y | - | - | - | - | - |
| Read application + eligibility | own | - | - | Y | - | Y |
| Save draft | own, S: draft, action_required | - | - | - | - | - |
| Submit intake | own, S: draft, action_required | - | - | - | - | - |
| Withdraw | own, S: draft, action_required | - | - | - | - | - |
| See intake queue | - | - | - | assigned only | - | Y (all) |
| Assign / reassign case | - | - | - | - | - | Y |
| Approve / reject / request info | - | - | - | Y, S: in_review | - | Y, S: in_review |

## Credentials and files

| Resource / action | Worker | Other worker | Employer | Rev. assigned | Rev. unassigned | Ops admin |
|---|---|---|---|---|---|---|
| Read checklist + item statuses | own | - | - | Y | - | Y |
| Initiate / complete upload | own, S: item open* | - | - | - | - | - |
| Read own file (signed URL) | own | - | - | - | - | - |
| Read applicant file (signed URL) | - | - | - | Y, scan clean | - | file permission + live case grant with reason (D-09) + scan clean |
| Read file metadata | own | - | - | Y | - | Y |
| Submit credentials | own, S: draft, action_required | - | - | - | - | - |
| Verify / reject / request resubmission | - | - | - | Y, S: in_review | - | Y, S: in_review |
| See verification badge summary | own | - | approved summary only** | Y | - | Y |

\* Item open: application credentials status `draft`, or item outcome
`resubmission_requested`, `rejected` or `expired`.

\*\* Employers see a candidate summary only when the worker has opted in
(`share_with_employers`) and is verified: code name, profession, years,
destination, language level, verification level and expiry. No names,
contact details, files or reasons. Delivered in slice 3b.

## Review records

| Field | Worker | Employer | Rev. assigned | Rev. unassigned | Ops admin |
|---|---|---|---|---|---|
| `decision`, `decided_at` | own | - | Y | - | Y |
| `worker_reason` | own | - | Y | - | Y |
| `internal_note` | - | - | Y | - | Y |
| `reviewer_id` | - (shown as "CD Care Ops") | - | Y | - | Y |

## Audit and notifications

| Resource / action | Worker | Employer | Reviewer | Ops admin |
|---|---|---|---|---|
| Read audit events | - | - | - | Y |
| Write audit events | server only | server only | server only | server only |
| Read own notifications | own | own | own | own |

## Acceptance check (assignment section 8, item 4)

Integration tests must show, for one worker's application and file:

- Another worker: application, checklist, file metadata and signed URL
  all return 404.
- An unrelated employer: same, 404.
- An unassigned reviewer: same, 404; decide action returns 404.
- The assigned reviewer: read allowed; internal note visible.
- The owner worker: internal note never present in any response.
