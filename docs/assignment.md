# Assignment: rebuild CDCare (scope)

> Source: assignment text pasted by the project owner on 2026-11-28. Wording kept as given; only Markdown headings, lists and tables were added.

Act as the lead software architect and backend engineer for CDCare. Rebuild the prototype into a production-ready recruitment and credential verification platform. Use the project brief to understand the intended product and the GitHub repository to understand the starting codebase.

This assignment covers product requirements, database design, backend implementation, and frontend integration architecture. Leave visual design, branding, layouts, animations, and styled screen implementation for a separate assignment.

## 1. What CDCare is and who it serves

CDCare helps Philippine healthcare professionals prepare for work abroad. It gives applicants one place to complete intake, prepare credentials, submit documents, and see what happens next. CDCare Operations verifies credentials and coordinates the handoff to approved healthcare employers.

The primary users are registered nurses, caregivers, and healthcare students. Allied health professionals are a future category. Design the workflow for busy, often mobile-first applicants, including adults aged 30–50. Use plain-language status messages and make the next required action explicit. Other users include hospital recruiters, school and training partners, and CDCare staff.

**First release goal:** A worker can complete intake, submit the right credentials, receive a specific correction request, replace one document, and see the resulting decision after signing in again. An authorized Ops reviewer can complete their side of the same workflow from a separate account.

Use Philippine registered nurses targeting Germany as the proposed first pilot. Validate that scope against the project owner's plans. Model profession and destination as configurable data so caregiver, student, UK, and Australia pathways can be added without duplicating the workflow.

## 2. Sources and current state

- Use the product brief for the Stage 0–6 roadmap, role expectations, and intended outcomes. Identify policy questions before converting examples into fixed business rules. CDCare product brief: [`docs/brief.md`](brief.md)
- Use the GitHub repository for the existing Next.js and TypeScript structure and prototype behavior. The audit found simulated sign-in, browser-only job and inquiry storage, sample applicant records, and a vault that reports success without storing files. Verify those findings against the branch you are working on. CDCare GitHub repository: `zleww/CD-Care`
- Use the supplied security and backend guide as a reference when available. Confirm data collection, retention, access, and launch obligations with the project owner and appropriate advisers before enabling real intake. Security, Legal, Database & Backend Guide: `SECURITY_LEGAL_BACKEND.md` (on the owner's machine; not yet in this repo)

## 3. Roles and permissions

| Role | Responsibilities and access |
|---|---|
| Worker | Owns their profile, applications, credentials, and responses to correction requests. Sees their status, worker-facing review reasons, and next action. |
| Employer | Acts within a verified facility organization. Manages its hiring requests and sees candidate summaries approved for sharing. Can request an introduction or additional evidence through Ops. |
| Ops reviewer | Reviews authorized cases, verifies documents, requests resubmission, and records decisions. Keep internal notes and worker-facing reasons in separate fields with distinct permissions. |
| Partner | Performs explicitly assigned work. A school coordinator manages their own cohorts and invitations. A translator sees only the files required for an assigned translation. |
| Admin | Manages staff roles, organization access, and approved operational settings. Grant access to applicant files through a separate permission. |

Enforce permissions on the server for every read, mutation, and document access request. Check the actor's role, organization membership, ownership or assignment, and the action allowed in the record's current state. Return only fields the actor may see.

## 4. Build the core workflow first

### Stage 0 — Intake

1. Explain what the worker needs to prepare. Let them select a profession and destination and record whether they came directly, through a cohort, or by referral.
2. Create the worker account and verify contact information. Save the intake as a draft so the worker can resume after signing in again.
3. Capture the approved identity evidence and eligibility information, such as license or qualification status, experience, English proficiency, and willingness to relocate.
4. Send completed intake to Ops. Support approval, rejection with a reason, and requests for more information. Intake approval unlocks the credential verification stage.

Use manual identity review for the initial pilot unless an identity provider has been approved. Resolve the scope of SMS verification, selfie collection, and school cohort import before implementing those features.

### Stage 1 — Credential vault and verification

1. Generate a versioned checklist based on profession, destination, and applicable requirements. Distinguish required and optional documents.
2. Support private uploads and file versions. Show what is missing, what is ready to submit, and what needs correction. Let the worker review the submission before sending it to Ops.
3. Give Ops an assigned queue and access to the correct applicant, requirements, and file version. Support verification, rejection, and resubmission requests with a documented reason.
4. Let the worker replace only the requested item. Preserve the previous version and decision history. Surface the next action and send an appropriate notification.
5. Derive verification levels from approved rules and current document validity. Show what was verified and when the verification expires. Scope translation and notarization to the pilot requirements.

Resolve discrepancies in requirements before launch. For example, the brief lists police clearance as a later item while the prototype makes it mandatory. Make an explicit, approved decision by profession and destination.

## 5. Structure the database and backend

Use a relational database such as PostgreSQL as the proposed default. Keep Next.js and TypeScript as the existing application baseline. Start with one deployable application and clear domain modules for identity, intake, credentials, reviews, organizations, notifications, and audit history. Choose and document the authentication, storage, and database providers before implementing provider-specific logic.

| Database area | Initial records and relationships |
|---|---|
| Identity and access | users, worker_profiles, organizations, memberships, and role_assignments. A user can have different permissions in different organizations. |
| Intake | applications, eligibility_records, and intake decisions. An application belongs to a worker and records its profession, destination, source, and lifecycle state. Add cohort, invitation, and referral records as those flows are enabled. |
| Requirements | requirement_sets, requirement_items, and application_requirements. Keep the checklist version applied to each application so future rule changes preserve the original review context. |
| Credentials | credentials, credential_files, and submission records. One logical credential can have multiple file versions. Keep file metadata and private storage references in the database. |
| Review and operations | review_cases, review_assignments, review_decisions, audit_events, and notifications. Each decision references the exact file version reviewed. |

For each table, define keys, constraints, indexes, ownership, and retention behavior. Provide migrations and synthetic seed data. Model application stage, file processing state, and review outcome separately. This should allow, for example, a file scan to fail without accidentally marking a worker's credential rejected.

Keep route handlers thin. Validate input, authorize the actor, call a domain service, and return a typed response. Make submission and review writes transactional. Handle retries, duplicate requests, and two reviewers acting on the same record. Record the decision and its audit event together, and queue notifications after the decision commits.

Use private storage with authorized, short-lived file access. Validate and scan uploads before making them available to reviewers. Keep file contents, credentials, and secrets out of logs and frontend responses. Establish backup and restore testing, operational monitoring, and a procedure for access revocation and data correction or deletion requests.

## 6. Define frontend integration contracts

Document the routes and data the eventual frontend will use for public information, intake, the worker dashboard, the document vault, the Ops queue and review, and later employer, partner, and admin areas. Keep database access and business rules in server-only modules.

Provide typed contracts for saving a draft, retrieving the checklist, initiating and completing uploads, submitting an application, requesting a correction, resubmitting a document, and retrieving status. Include examples for success, validation errors, expired sessions, forbidden access, conflicts, and failed uploads.

The worker dashboard response should include current stage, document status, outstanding requests, the next permitted action, and any worker-facing explanation. The Ops queue should expose authorized cases, priority, assignee, and review age. Employer responses should use a distinct approved summary with only the fields needed for recruiting. The frontend should render server-reported status and actions so each dashboard tells the same story.

Public content should explain who CDCare serves, how the process works, what applicants need to prepare, what verification covers, and how to get support. Publish only approved vacancies, employer claims, and policy text.

## 7. Sequence the rest of the makeover

- **First release — Stages 0–1.** Authentication, roles, intake, credential vault, Ops review, audit history, and essential status notifications.
- **Second release — Stages 2–3.** Readiness milestones, language evidence, training progress, employer hiring requests, shortlists, and explainable rules-based matching. Record match reasons and human overrides.
- **Third release — Stage 4.** Offer and contract access, visa case tracking, relocation tasks, secure messaging, and milestone reminders.
- **Later releases — Stages 5–6.** Onboarding, retention, wellbeing, restricted incident reporting, scholarships, and reinvestment reporting. Build separate access policies for incident records and show employers privacy-safe aggregate reporting.

Instrument the first release for intake drop-off and verification turnaround. Add placement, offer acceptance, retention, and reinvestment metrics as the events behind each metric become available.

## 8. Deliverables and acceptance criteria

Start with a short source assessment, a phased implementation plan, a proposed entity relationship diagram, a permission matrix, and the core status transitions. Then implement the Stage 0–1 workflow end to end. Provide database migrations, synthetic seed data, API contracts, environment setup, and instructions for running and verifying the system locally.

Consider the first release complete when separate worker and Ops accounts can:

1. Save and resume an application, complete intake, and submit the required credentials.
2. Receive a correction request with a worker-facing reason and resubmit the affected document.
3. Review the replacement, record a decision, and see the same result after sign-out and sign-in.
4. Demonstrate that another worker, an unrelated employer, and an unassigned reviewer are denied access to restricted records and files.
5. Retry a submission without creating duplicate decisions or notifications, and recover from a failed upload without showing false success.

Run the build, lint, type checks, integration tests, and dependency audit. Report the commands and results, unresolved product decisions, and any remaining blockers. Keep the first release focused on a workflow that works across accounts before expanding the roadmap.
