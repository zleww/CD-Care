# Product brief: CDCare app platform

> Source: "Cdcare prototype.docx" (project owner's Google Drive), transcribed to Markdown on 2026-11-28. Wording kept as in the original; only headings and list formatting were added.

## Stage 0 — Sourcing & Intake

### Worker features
- **Signup & Role Selection**
  - Nurse / Caregiver / Student / Allied (future)
  - Source: Direct / School cohort / Referral
- **Identity Verification (KYC-lite)**
  - Selfie + ID upload (passport/PhilID)
  - Basic liveness check (or manual review Minimum Viable Product)
  - Contact verification (email + SMS OTP)
- **Eligibility Screener**
  - License status (PRC RN? caregiver cert?)
  - Years of experience
  - English proficiency baseline
  - Willingness to relocate + target country preference (Germany default, add United Kingdom and Australia)
- **Cohort Intake (School Partner)**
  - Bulk upload candidates (CSV)
  - Invite links + cohort code

### Employer features (optional in MVP)
- Employer signup + facility profile (basic)

### Ops features
- Intake review queue
- Approve / reject / request info
- Tagging (e.g., "Potential RN", "Needs docs", "High priority")

### Screens
- Worker: Welcome → Signup → Identity → Eligibility → Dashboard
- Ops: Intake Queue → Candidate Detail → Decision Panel
- Partner: Cohort Upload → Invite Status

### Data objects
User, WorkerProfile, IdentityDoc, EligibilityRecord, Cohort, Referral

### Outputs
- Worker status: Intake Complete / Needs Review / Rejected
- Stage progression unlocks Stage 1

## Stage 1 — Credential Vault + Verification

### Worker features
- **Credential Vault**
  - Upload documents:
    - PRC license card / board rating
    - Diploma / TOR
    - Employment certificates
    - Passport
    - NBI/Police clearance (later)
  - Document categories + required/optional checklists
- **Document Status Tracker**
  - Pending upload / uploaded / under review / verified / rejected
- **Translation + Notarization Tracker**
  - "Needs translation" toggle per doc
  - Assign to partner translator (Ops)
  - Store translated version as linked document
- **Verified Badge**
  - Badge shows when minimum credential set verified
  - Verification expiry dates (license renewal etc.)

### Employer features
- View "Verified" badge and what it covers (read-only)
- Request additional docs (button sends task to worker)

### Ops features
- **Verification Queue**
  - Queue by doc type and priority
  - Reviewer actions: verify / reject / request resubmission
  - Notes + reasons
- **Audit Log (start here)**
  - Log every verification action

### Screens
- Worker: Credential Vault → Upload → Status Timeline
- Employer: Candidate Profile → Verification Summary
- Ops: Verification Queue → Doc Review Screen

### Data objects
Credential, CredentialFile, VerificationRecord, VerificationChecklist, AuditLog

### Outputs
- Worker status: Verified (Level 1/2)
  (Level 1 = basic verified, Level 2 = Germany-ready set)

## Stage 2 — Readiness Pathway

### Worker features
- **Readiness Roadmap (Checklist)**
  - Language requirement path: A1 → A2 → B1 → B2 → C1
  - Germany clinical readiness modules
  - Cultural onboarding modules
  - Skills refresher (IV, documentation, patient safety)
- **Language Tracker**
  - Current level + target level
  - Upload certificates (Goethe/TELC/ÖSD etc.)
  - Test schedule planning (dates)
  - Daily/weekly progress logs (lightweight MVP)
- **Learning Modules (MVP simple)**
  - Video/PDF modules + quiz
  - Completion badges
- **Readiness Score**
  - Composite score: credentials + language + modules + experience

### Employer features
- View readiness level and expected "ready by" date
- Filter candidates by readiness score

### Ops features
- Assign training plans
- Approve language proof
- Cohort dashboard: who is stuck at which level

### Screens
- Worker: Readiness Roadmap → Language Tracker → Module Player → Quiz
- Employer: Talent Pool Filters → Candidate Readiness Card
- Ops: Training Dashboard → Cohort Progress

### Data objects
ReadinessMilestone, LanguageRecord, TrainingModule, ModuleProgress, ReadinessScore

### Outputs
- Worker status: Ready Now / Ready Soon / In Training

## Stage 3 — Priority-Based Matching (P1→P2→P3)

### Employer features
- **Hiring Request Form**
  - Role: RN / caregiver
  - Specialty/unit (ICU, elderly care, general ward)
  - Location
  - Start date
  - Contract type
  - Salary range & benefits
  - Required language level
  - Headcount
- **Pipeline Dashboard**
  - Ready now (0–30 days)
  - Ready soon (30–90)
  - Pipeline (90–180+)
- **Shortlist + Interview Requests**
  - Shortlist candidates
  - Send interview invite
  - Request missing readiness items (auto creates tasks)

### Worker features
- **Match Feed**
  - Instant matches (apply/accept)
  - Conditional matches (show what's missing + timeline)
  - Pipeline matches (cohort invitation)
- **Offer Interest Signal**
  - "Interested" / "Not now"
  - Schedule interview

### Ops features
- Matching rules configuration (MVP manual override)
- Match approval for sensitive placements
- Manage interview scheduling support

### Matching engine (MVP rules-based)
- Filters:
  - Verified badge
  - Language level
  - Experience
  - Availability date
  - Location preference
- Outputs:
  - MatchScore (simple 1–100)
  - MatchType (instant/conditional/pipeline)

### Screens
- Employer: Create Request → Matches → Shortlist → Interviews
- Worker: Match Feed → Match Detail → Tasks to qualify
- Ops: Match Console → Approve/Adjust Matches

### Data objects
JobRequest, MatchRecord, Interview, Shortlist, MatchScoreExplanation

### Outputs
- Candidate status: Matched / Interviewing / Selected

## Stage 4 — Visa + Contract + Relocation

### Worker features
- **Offer Letter + Contract Viewer**
  - Plain-language contract summary
  - Full contract PDF
  - Salary breakdown:
    - base pay
    - allowances
    - expected deductions (tax, insurance)
    - overtime terms
- **Visa Checklist Timeline**
  - Checklist by stage:
    - document submission
    - appointment dates
    - embassy steps
    - health checks
  - Automated reminders
- **Relocation Planner**
  - Housing options (links)
  - Arrival checklist
  - Airport pickup details (optional)
  - Address registration steps (Germany)
- **Secure Messaging**
  - Worker ↔ Ops ↔ Employer

### Employer features
- Contract template upload
- Offer approval workflow
- Visa progress visibility (read-only)

### Ops features
- Case management board (Kanban)
- Document generation / checklists
- Partner assignment (visa agent, translator)
- Escalation handling

### Screens
- Worker: Offer Detail → Accept/Sign → Visa Timeline → Relocation Checklist
- Employer: Offer Builder → Candidate Visa Status
- Ops: Case Board → Worker Case Detail

### Data objects
Contract, SalaryBreakdown, VisaCase, VisaMilestone, RelocationTask, MessageThread

### Outputs
- Deployment readiness: Visa Approved / Travel Booked

## Stage 5 — Onboarding, Retention & Wellbeing

### Worker features
- **Onboarding Checklist (First 30/60/90 days)**
  - Facility orientation
  - Documentation protocols
  - Clinical shadowing completion
  - Supervisor sign-offs
- **Mentorship Module**
  - Assign mentor (internal or partner)
  - Monthly check-ins
  - Notes + goals
- **Wellbeing & Burnout Signals**
  - Weekly pulse check (1–2 minutes)
  - Flag risks:
    - schedule overload
    - stress
    - conflict
  - One-tap request support
- **Incident Reporting (Ethics/Abuse/Contract Violation)**
  - Confidential report
  - Category + description + attachments
  - Escalation routing to Ops + governance policy
- **Upskilling Ladder**
  - Courses for specialization
  - Skill badges (elder care, wound care, etc.)
  - Promotions path (future)

### Employer features
- Retention dashboard:
  - 30/90/180 day retention
  - risk flags (aggregated, privacy-safe)
- Employer rating and feedback
- Staffing stability analytics

### Ops features
- Retention case management
- Incident resolution workflows
- Employer score governance
- Quarterly quality review

### Screens
- Worker: Onboarding → Mentor → Wellbeing Check → Report Issue
- Employer: Retention Dashboard → Feedback → Support Requests
- Ops: Retention Console → Incident Queue

### Data objects
OnboardingTask, MentorshipMatch, WellbeingCheck, RetentionSignal, IncidentReport, EmployerRating

### Outputs
- Retention outcome: Stable / Needs Support / At Risk
- Employer trust score updated

## Stage 6 — Reinvestment Module (SDG Engine)

(You can label it as Stage 6 even if it runs in parallel.)

### Features
- **Capacity Fund Ledger**
  - % of each placement fee allocated
  - Transparent ledger: collected → allocated → delivered
- **Scholarship & Training Seats**
  - Create programs (e.g., B2 training scholarships)
  - Application + selection workflow
  - Track graduates
- **Return-to-Teach**
  - Experienced deployed nurses volunteer/paid teaching sessions
  - Scheduling + module library
  - Impact tracking
- **Impact Dashboard (Public + Partner Views)**
  - trained
  - scholarships funded
  - modules delivered
  - reinvestment by region

### Data objects
CapacityFundTransaction, ScholarshipProgram, TrainingSeat, MentorSession, ImpactMetric

## Cross-cutting features (must-haves)

These are not a "stage," but engineering needs them early.

1. **Roles & Permissions**
   - Worker / Employer / Ops / Partner / Admin
   - Fine-grained access control (especially incidents + contracts)
2. **Notifications**
   - Email + in-app (SMS optional)
   - Triggered by milestones, rejections, missing docs, interviews, visa deadlines
3. **Audit Trail**
   - Every sensitive action logged:
     - verification decisions
     - contract updates
     - case status changes
     - incident handling
4. **Analytics & Metrics Dashboard (MVP minimal)**
   - Time-to-deployment
   - Drop-off per stage
   - Verification cycle time
   - Offer acceptance rate
   - Retention at 3/6/12 months
   - Agency savings estimator (employer-facing)

## MVP build order (so your engineer can start clean)

- **Sprint 1–2 (Core)**
  - Auth + roles
  - Worker intake (Stage 0)
  - Credential vault + verification queue (Stage 1)
- **Sprint 3–4 (Value)**
  - Readiness roadmap + language tracker (Stage 2)
  - Employer hiring request + shortlist (Stage 3 basic)
- **Sprint 5–6 (Monetizable)**
  - Contract viewer + visa case tracker (Stage 4)
  - Messaging + notifications
- **Sprint 7+ (Moat)**
  - Retention & incident module (Stage 5)
  - Reinvestment dashboard (Stage 6)
- AI layer later (V2)
