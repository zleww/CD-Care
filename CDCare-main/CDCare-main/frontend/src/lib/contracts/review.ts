import { z } from 'zod';
import type {
  FileVersionView,
  ReviewOutcome,
} from './credentials';
import {
  ID,
  VERSION,
  type ApplicationStatus,
  type ApplicationSummary,
  type IntakeView,
} from './intake';

// Request and response contracts for Ops credential review (session
// 6). Ops only: none of these responses is ever sent to a worker, and
// the worker-facing views (vault, intake) never carry internal notes.

const isoDate = z.iso.date();
const optionalText = (max: number) =>
  z.string().trim().max(max).nullable()
    .transform((v) => (v === '' ? null : v));

export const CREDENTIAL_DECISIONS = [
  'verify', 'reject', 'request_resubmission',
] as const;
export type CredentialDecision = (typeof CREDENTIAL_DECISIONS)[number];

export const credentialDecisionRequest = z.object({
  // The credential's version from the case view (two reviewers).
  expectedVersion: VERSION,
  // The exact file version the reviewer looked at.
  fileId: ID,
  decision: z.enum(CREDENTIAL_DECISIONS),
  // Shown to the worker. Required unless verifying.
  workerReason: optionalText(1000).optional(),
  // Ops only. Never returned to the worker.
  internalNote: optionalText(2000).optional(),
  // Read from the document when verifying. The issue date is required
  // when the item has a validity rule (validityMonths).
  documentIssuedOn: isoDate.nullable().optional(),
  documentExpiresOn: isoDate.nullable().optional(),
}).strict().refine(
  (d) => d.decision === 'verify' || !!d.workerReason,
  { path: ['workerReason'], message: 'Give the worker a reason.' },
).refine(
  (d) => d.decision === 'verify'
    || (!d.documentIssuedOn && !d.documentExpiresOn),
  { path: ['decision'], message: 'Dates are only for verify.' },
);
export type CredentialDecisionRequest =
  z.input<typeof credentialDecisionRequest>;

export type CredentialDecisionResponse = {
  decisionId: string;
  credentialVersion: number;
  reviewOutcome: ReviewOutcome;
  // End of the verification (exclusive), when verified.
  expiresAt: string | null;
  applicationVersion: number;
  // in_review while other items are pending; then verified or
  // action_required.
  applicationStatus: ApplicationStatus;
  replayed: boolean;
};

// Case view --------------------------------------------------------------

export type CredentialDecisionView = {
  id: string;
  decision: CredentialDecision;
  workerReason: string | null;
  internalNote: string | null;
  reviewerId: string;
  fileId: string;
  decidedAt: string;
  expiresAt: string | null;
};

// Whole-application decisions on the credentials case (OD-29).
export type CaseDecisionView = {
  id: string;
  decision: 'reject_application';
  reasonCode: RejectReasonCode;
  workerReason: string;
  internalNote: string | null;
  reviewerId: string;
  decidedAt: string;
};

export type ReviewItem = {
  requirementId: string;
  credentialId: string | null;
  documentType: string;
  label: string;
  isRequired: boolean;
  level: 1 | 2;
  validityMonths: number | null;
  needsTranslation: boolean;
  reviewOutcome: ReviewOutcome;
  workerReason: string | null;
  verifiedAt: string | null;
  expiresAt: string | null;
  // Send as expectedVersion with a decision.
  credentialVersion: number | null;
  // The current file: the version a decision is about.
  currentFile: FileVersionView | null;
  canOpenFile: boolean;
  canDecide: boolean;
  // Newest first, with internal notes.
  decisions: CredentialDecisionView[];
};

export type ReviewAction =
  | 'assign'
  | 'start_review'
  | 'decide'
  | 'reject_application'
  | 'request_file_access';

export type CredentialReviewView = {
  application: ApplicationSummary & {
    verificationLevel: 0 | 1 | 2;
    verificationExpiresAt: string | null;
  };
  case: {
    id: string;
    status: 'open' | 'waiting_on_worker' | 'closed';
    assigneeId: string | null;
    openedAt: string;
  } | null;
  worker: IntakeView['worker'];
  items: ReviewItem[];
  caseDecisions: CaseDecisionView[];
  // End of the caller's escalation grant for this case, if any.
  fileAccessUntil: string | null;
  allowedActions: ReviewAction[];
};

// Escalation file access (OD-32), ops admin ----------------------------

export const fileAccessRequest = z.object({
  // Recorded with the grant: why an admin needs this case's files.
  reason: z.string().trim().min(10).max(500),
}).strict();
export type FileAccessRequest = z.input<typeof fileAccessRequest>;

export type FileAccessResponse = {
  grantId: string;
  caseId: string;
  expiresAt: string;
  replayed: boolean;
};

// Whole-application rejection (OD-29), ops admin ------------------------

export const REJECT_REASON_CODES = [
  'forgery_confirmed', 'eligibility_not_met',
] as const;
export type RejectReasonCode = (typeof REJECT_REASON_CODES)[number];

export const rejectApplicationRequest = z.object({
  expectedVersion: VERSION,
  reasonCode: z.enum(REJECT_REASON_CODES),
  // Shown to the worker.
  workerReason: z.string().trim().min(1).max(1000),
  // Ops only.
  internalNote: optionalText(2000).optional(),
}).strict();
export type RejectApplicationRequest =
  z.input<typeof rejectApplicationRequest>;

export type RejectApplicationResponse = {
  decisionId: string;
  version: number;
  replayed: boolean;
};

// Reconsideration -----------------------------------------------------------

export const reconsiderationRequest = z.object({
  message: z.string().trim().min(10).max(2000),
}).strict();
export type ReconsiderationRequestBody =
  z.input<typeof reconsiderationRequest>;

export const RECONSIDERATION_OUTCOMES = ['upheld', 'reopened'] as const;

export const reconsiderationDecisionRequest = z.object({
  expectedVersion: VERSION,
  outcome: z.enum(RECONSIDERATION_OUTCOMES),
  // Shown to the worker.
  reason: z.string().trim().min(1).max(1000),
}).strict();
export type ReconsiderationDecisionRequest =
  z.input<typeof reconsiderationDecisionRequest>;

export type ReconsiderationStatus = 'open' | 'upheld' | 'reopened';

// Same fields for the worker and Ops: everything here is worker-facing.
export type ReconsiderationView = {
  application: { id: string; status: ApplicationStatus;
    version: number };
  rejection: {
    decisionId: string;
    reasonCode: RejectReasonCode;
    workerReason: string;
    decidedAt: string;
    // Last moment a request is accepted.
    requestBy: string;
  } | null;
  request: {
    id: string;
    status: ReconsiderationStatus;
    message: string;
    requestedAt: string;
    resolvedAt: string | null;
    outcomeReason: string | null;
    version: number;
  } | null;
  canRequest: boolean;
};

export type ReconsiderationResponse = {
  requestId: string;
  version: number;
  replayed: boolean;
};

export type ReconsiderationDecisionResponse = {
  requestId: string;
  status: ReconsiderationStatus;
  applicationStatus: ApplicationStatus;
  version: number;
  replayed: boolean;
};
