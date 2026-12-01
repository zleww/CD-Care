import { z } from 'zod';

// Request and response contracts for Stage 0 (intake). Shared by route
// handlers (validation) and, later, the worker and ops screens (types).
// Codes for profession and destination are data from the database,
// never a fixed list here.

export const PROFESSION_CODE = z.string().regex(/^[a-z_]{2,32}$/);
export const DESTINATION_CODE = z.string().regex(/^[A-Z]{2}$/);

const isoDate = z.iso.date();
const optionalText = (max: number) =>
  z.string().trim().max(max).nullable()
    .transform((v) => (v === '' ? null : v));

// guid(): seed ids are not RFC 4122 variants.
export const ID = z.guid();
export const VERSION = z.number().int().positive();

// Idempotency-Key header for submit and decide.
export const IDEMPOTENCY_KEY = z.string().min(8).max(128)
  .regex(/^[A-Za-z0-9._:-]+$/);

// Worker profile ----------------------------------------------------------

export const PASSPORT_SEX = ['male', 'female'] as const;
export type PassportSex = (typeof PASSPORT_SEX)[number];

export const workerProfileRequest = z.object({
  firstName: z.string().trim().min(1).max(80),
  middleName: optionalText(80).optional(),
  lastName: z.string().trim().min(1).max(80),
  dateOfBirth: isoDate,
  nationality: z.string().regex(/^[A-Z]{2}$/).default('PH'),
  addressText: optionalText(300).optional(),
  // E.164, stored unverified (OD-02).
  phone: z.string().trim().regex(/^\+[1-9][0-9]{7,14}$/,
    'Use the international format, for example +639171234567.')
    .nullable().optional(),
  // As printed on the passport. Own-only, RA 10173 sensitive. Leaving
  // it out keeps the stored value; null removes it.
  sexOnPassport: z.enum(PASSPORT_SEX).nullable().optional(),
});
export type WorkerProfileRequest = z.input<typeof workerProfileRequest>;

export type WorkerProfileView = {
  firstName: string;
  middleName: string | null;
  lastName: string;
  dateOfBirth: string;
  nationality: string;
  addressText: string | null;
  phone: string | null;
  sexOnPassport: PassportSex | null;
};

// Applications ------------------------------------------------------------

export const SOURCES = ['direct', 'cohort', 'referral'] as const;

export const createApplicationRequest = z.object({
  profession: PROFESSION_CODE,
  destination: DESTINATION_CODE,
  source: z.enum(SOURCES).default('direct'),
  // Cohort or referral code as typed by the worker (OD-04).
  sourceRef: optionalText(64).optional(),
});
export type CreateApplicationRequest =
  z.input<typeof createApplicationRequest>;

export type Stage = 'intake' | 'credentials';
export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'action_required'
  | 'approved'
  | 'verified'
  | 'rejected'
  | 'withdrawn';

export type ApplicationSummary = {
  id: string;
  publicRef: string;
  profession: string;
  destination: string;
  stage: Stage;
  status: ApplicationStatus;
  submittedAt: string | null;
  version: number;
};

// Eligibility (save draft) -----------------------------------------------

export const LICENSE_STATUSES = ['licensed', 'pending_board', 'none'] as const;
export const ENGLISH_LEVELS = [
  'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'unknown',
] as const;
export const ENGLISH_EVIDENCE = ['test', 'self_reported'] as const;

export const eligibilityAnswers = z.object({
  licenseStatus: z.enum(LICENSE_STATUSES),
  licenseNumber: optionalText(64),
  licenseExpiresOn: isoDate.nullable(),
  yearsExperience: z.number().min(0).max(60)
    .refine((n) => Number.isInteger(n * 10), 'Use one decimal place.'),
  currentEmployer: optionalText(160),
  englishLevel: z.enum(ENGLISH_LEVELS),
  englishEvidence: z.enum(ENGLISH_EVIDENCE),
  willingToRelocate: z.boolean(),
});
export type EligibilityAnswers = z.infer<typeof eligibilityAnswers>;

// Partial: a draft saves whatever the worker has filled in so far.
export const saveDraftRequest = z.object({
  expectedVersion: VERSION,
  answers: eligibilityAnswers.partial().strict()
    .refine((a) => Object.keys(a).length > 0, 'Nothing to save.')
    .refine(
      (a) => !(a.licenseNumber && a.licenseStatus
        && a.licenseStatus !== 'licensed'),
      'A licence number needs licenseStatus "licensed".',
    ),
});
export type SaveDraftRequest = z.input<typeof saveDraftRequest>;

export const versionRequest = z.object({ expectedVersion: VERSION });
export type VersionRequest = z.input<typeof versionRequest>;

// Ops ---------------------------------------------------------------------

export const assignRequest = z.object({ reviewerId: ID });
export type AssignRequest = z.input<typeof assignRequest>;

export const INTAKE_DECISIONS = [
  'approve', 'reject', 'request_info',
] as const;
export type IntakeDecision = (typeof INTAKE_DECISIONS)[number];

export const decisionRequest = z.object({
  expectedVersion: VERSION,
  decision: z.enum(INTAKE_DECISIONS),
  // Shown to the worker. Required unless approving.
  workerReason: optionalText(1000).optional(),
  // Ops only. Never returned to the worker.
  internalNote: optionalText(2000).optional(),
}).refine(
  (d) => d.decision === 'approve' || !!d.workerReason,
  { path: ['workerReason'], message: 'Give the worker a reason.' },
);
export type DecisionRequest = z.input<typeof decisionRequest>;

// Intake view -------------------------------------------------------------

export type IntakeAction =
  | 'save_draft'
  | 'submit'
  | 'withdraw'
  | 'assign'
  | 'start_review'
  | 'decide';

export type IntakeItemStatus = 'missing' | 'uploaded' | 'not_accepted';

export type IntakeChecklistItem = {
  id: string;
  documentType: string;
  label: string;
  isRequired: boolean;
  hint: string | null;
  status: IntakeItemStatus;
};

export type WorkerDecisionView = {
  decision: IntakeDecision;
  workerReason: string | null;
  decidedAt: string;
};

export type StaffDecisionView = WorkerDecisionView & {
  internalNote: string | null;
  reviewerId: string;
};

export type NextAction = {
  code:
    | 'complete_intake'
    | 'answer_request'
    | 'wait_for_review'
    | 'continue_to_credentials'
    | 'none'
    | 'review';
  message: string;
};

export type IntakeView = {
  application: ApplicationSummary;
  worker: Omit<WorkerProfileView,
    'addressText' | 'phone' | 'sexOnPassport'> | null;
  eligibility: EligibilityAnswers | null;
  checklist: IntakeChecklistItem[];
  // Workers get WorkerDecisionView; ops staff get StaffDecisionView.
  decisions: (WorkerDecisionView | StaffDecisionView)[];
  allowedActions: IntakeAction[];
  nextAction: NextAction;
};

export type SubmitResponse = {
  submissionId: string;
  version: number;
  replayed: boolean;
};

export type DecisionResponse = {
  decisionId: string;
  version: number;
  replayed: boolean;
};

export type QueueItem = {
  applicationId: string;
  publicRef: string;
  profession: string;
  destination: string;
  status: ApplicationStatus;
  caseStatus: 'open' | 'waiting_on_worker';
  priority: number;
  assigneeId: string | null;
  submittedAt: string | null;
  openedAt: string;
  reviewAgeHours: number;
  version: number;
};
