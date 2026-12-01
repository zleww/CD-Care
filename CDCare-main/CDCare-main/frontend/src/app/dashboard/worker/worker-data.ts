import type { Tone } from '@/components/ui';
import type {
  ItemStatus,
  VaultItem,
} from '@/lib/contracts/credentials';
import type {
  ApplicationStatus,
  ApplicationSummary,
  EligibilityAnswers,
} from '@/lib/contracts/intake';

// Labels for the worker screens. Codes match the database; the server
// rejects anything it does not know.

export const DESTINATIONS = [
  { code: 'DE', label: 'Germany' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'US', label: 'United States' },
  { code: 'AU', label: 'Australia' },
  { code: 'JP', label: 'Japan' },
  { code: 'ME', label: 'Middle East' },
] as const;

export const PROFESSIONS = [
  { value: 'nurse', label: 'Registered nurse (BSN)' },
  { value: 'caregiver', label: 'Caregiver' },
  { value: 'student', label: 'Student' },
] as const;

export function destinationLabel(code: string): string {
  return DESTINATIONS.find((d) => d.code === code)?.label ?? code;
}

export function professionLabel(code: string): string {
  return PROFESSIONS.find((p) => p.value === code)?.label ?? code;
}

export const ITEM_STATUS: Record<ItemStatus, { tone: Tone; label: string }> =
  {
    missing: { tone: 'neutral', label: 'Missing' },
    uploading: { tone: 'info', label: 'Uploading' },
    upload_failed: { tone: 'bad', label: 'Upload failed' },
    checking: { tone: 'info', label: 'Checking file' },
    file_not_accepted: { tone: 'bad', label: 'File not accepted' },
    ready: { tone: 'info', label: 'Ready to submit' },
    under_review: { tone: 'info', label: 'Under review' },
    needs_correction: { tone: 'bad', label: 'Needs a new file' },
    rejected: { tone: 'bad', label: 'Not accepted' },
    verified: { tone: 'ok', label: 'Verified' },
    expired: { tone: 'warn', label: 'Expired' },
  };

// The ID is decided with the intake, not as a credential, so its item
// status alone does not say whether it was checked.
export function displayStatus(
  item: VaultItem,
  app: ApplicationSummary,
): { tone: Tone; label: string } {
  if (item.stage === 'intake') {
    if (app.stage === 'credentials') {
      return { tone: 'ok', label: 'Checked' };
    }
    if (['submitted', 'in_review'].includes(app.status)
      && item.status === 'ready') {
      return ITEM_STATUS.under_review;
    }
  }
  return ITEM_STATUS[item.status];
}

export const APPLICATION_STATUS: Record<ApplicationStatus, string> = {
  draft: 'Not sent yet',
  submitted: 'Waiting for review',
  in_review: 'Under review',
  action_required: 'Needs your action',
  approved: 'ID checked',
  verified: 'Verified',
  rejected: 'Not accepted',
  withdrawn: 'Withdrawn',
};

// DRAFT worker wording per notification template (OD-25).
const NOTE_COPY: Record<string, { title: string; tone: Tone }> = {
  'intake.submitted': { title: 'We received your ID', tone: 'info' },
  'intake.approve': {
    title: 'ID checked. Upload your documents next', tone: 'ok',
  },
  'intake.request_info': {
    title: 'We need more from you before we continue', tone: 'bad',
  },
  'intake.reject': { title: 'Your application was not accepted',
    tone: 'bad' },
  'credentials.submitted': { title: 'We received your documents',
    tone: 'info' },
  'credentials.action_required': {
    title: 'A document needs a new file', tone: 'bad',
  },
  'credentials.verified': { title: 'Your documents are verified',
    tone: 'ok' },
  'credentials.application_rejected': {
    title: 'Your application was not accepted', tone: 'bad',
  },
  'credential.expired': { title: 'A verified document expired',
    tone: 'warn' },
  'file.not_accepted': { title: 'A file could not be accepted',
    tone: 'bad' },
  'reconsideration.reopened': { title: 'Your application was reopened',
    tone: 'ok' },
  'reconsideration.upheld': {
    title: 'We reviewed your request. The decision stands', tone: 'bad',
  },
};

export function notificationCopy(template: string) {
  return NOTE_COPY[template]
    ?? { title: 'Your application was updated', tone: 'info' as Tone };
}

// Work answers typed on the profile screen before an application
// exists. Kept in this tab only and applied when the application is
// created on the documents screen. Storage can be unavailable.

export type WorkDraft = {
  profession: string;
  answers: Partial<EligibilityAnswers>;
};

const WORK_KEY = 'cdcare_work_draft';
const ROLE_KEY = 'cdcare_profession';

function session(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function saveWorkDraft(draft: WorkDraft) {
  try {
    session()?.setItem(WORK_KEY, JSON.stringify(draft));
  } catch {
    // Not stored; the worker can fill these in again.
  }
}

export function readWorkDraft(): WorkDraft | null {
  try {
    const raw = session()?.getItem(WORK_KEY);
    return raw ? (JSON.parse(raw) as WorkDraft) : null;
  } catch {
    return null;
  }
}

export function clearWorkDraft() {
  try {
    session()?.removeItem(WORK_KEY);
  } catch {
    // Nothing to clear.
  }
}

export function saveChosenProfession(code: string) {
  try {
    session()?.setItem(ROLE_KEY, code);
  } catch {
    // Not stored; the profile screen asks again.
  }
}

export function readChosenProfession(): string | null {
  try {
    return session()?.getItem(ROLE_KEY) ?? null;
  } catch {
    return null;
  }
}

// "2026-06-28T..." -> "28 Jun 2026".
export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}
