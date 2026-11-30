import type {
  ReviewOutcome,
  ScanState,
} from '@/lib/contracts/credentials';
import type { ApplicationStatus, Stage } from '@/lib/contracts/intake';

// Display text for codes the Ops console shows. Unknown codes fall
// back to the code itself; the server's values are the source of truth.

const PROFESSIONS: Record<string, string> = {
  nurse: 'Registered Nurse',
  caregiver: 'Caregiver',
  student: 'Student',
  allied: 'Allied Health',
};

const DESTINATIONS: Record<string, string> = {
  DE: 'Germany',
  GB: 'United Kingdom',
  US: 'United States',
  AU: 'Australia',
  JP: 'Japan',
  ME: 'Middle East',
};

const STATUSES: Record<ApplicationStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  in_review: 'Under Review',
  action_required: 'Waiting on Worker',
  approved: 'Intake Approved',
  verified: 'Verified',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

const OUTCOMES: Record<ReviewOutcome, string> = {
  not_submitted: 'Not submitted',
  pending_review: 'Pending review',
  verified: 'Verified',
  rejected: 'Rejected',
  resubmission_requested: 'Resubmission requested',
  expired: 'Expired',
};

const SCANS: Record<ScanState, string> = {
  not_scanned: 'Not scanned',
  pending: 'Scan pending',
  clean: 'Scan clean',
  infected: 'Infected',
  error: 'Scan error',
};

export const professionLabel = (c: string) => PROFESSIONS[c] ?? c;
export const destinationLabel = (c: string) => DESTINATIONS[c] ?? c;
export const statusLabel = (s: ApplicationStatus) => STATUSES[s] ?? s;
export const outcomeLabel = (o: ReviewOutcome) => OUTCOMES[o] ?? o;
export const scanLabel = (s: ScanState) => SCANS[s] ?? s;
export const stageLabel = (s: Stage) =>
  s === 'intake' ? 'Intake' : 'Credentials';

// The prototype's three pill colours: green, red, cyan.
export type Tone = 'good' | 'bad' | 'neutral';

export function statusTone(s: ApplicationStatus): Tone {
  if (s === 'verified' || s === 'approved') return 'good';
  if (s === 'rejected' || s === 'action_required') return 'bad';
  return 'neutral';
}

export function outcomeTone(o: ReviewOutcome): Tone {
  if (o === 'verified') return 'good';
  if (o === 'pending_review' || o === 'not_submitted') return 'neutral';
  return 'bad';
}

export function ageLabel(hours: number): string {
  if (hours < 1) return 'just now';
  if (hours < 24) return `${Math.floor(hours)}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
