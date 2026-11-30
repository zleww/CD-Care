import type {
  ItemStatus,
  ReviewOutcome,
  ScanState,
  UploadState,
} from '@/lib/contracts/credentials';
import type { AppStatus, Stage } from '../identity/authorize';

// Pure rules for one checklist item. The database functions in
// supabase/migrations/20261130000100_credential_vault.sql enforce the
// same rules; these give screens a clear answer without a round trip.

export const UPLOAD_WINDOW_MS = 15 * 60_000;

const SENT_BACK: ReviewOutcome[] = [
  'resubmission_requested', 'rejected', 'expired',
];

// Same as private.vault_item_open().
export function itemOpen(
  app: { stage: Stage; status: AppStatus },
  itemStage: Stage,
  outcome: ReviewOutcome,
): boolean {
  if (app.stage !== itemStage) return false;
  if (app.status !== 'draft' && app.status !== 'action_required') {
    return false;
  }
  return app.stage === 'intake'
    || app.status === 'draft'
    || SENT_BACK.includes(outcome);
}

export type FileState = {
  id: string;
  uploadState: UploadState;
  scanState: ScanState;
  initiatedAt: string;
};

export type ItemFacts = {
  outcome: ReviewOutcome;
  current: FileState | null;
  // Newest version, which may be an upload still in flight or failed.
  latest: FileState | null;
  // File the last review decision looked at.
  decidedFileId: string | null;
};

function fileReady(f: FileState | null): boolean {
  return !!f && f.uploadState === 'uploaded'
    && (f.scanState === 'pending' || f.scanState === 'clean');
}

// The current file is new since the item was sent back.
function replaced(facts: ItemFacts): boolean {
  return !!facts.current && facts.current.id !== facts.decidedFileId;
}

export function readyToSubmit(facts: ItemFacts): boolean {
  if (!fileReady(facts.current)) return false;
  if (SENT_BACK.includes(facts.outcome)) return replaced(facts);
  return facts.outcome === 'not_submitted';
}

export function itemStatus(facts: ItemFacts, now = Date.now()):
  ItemStatus {
  const { current, latest, outcome } = facts;

  // A newer attempt than the current file decides first, so a failed
  // upload never shows as success.
  if (latest && latest.id !== current?.id) {
    if (latest.uploadState === 'initiated') {
      const age = now - Date.parse(latest.initiatedAt);
      if (age < UPLOAD_WINDOW_MS) return 'uploading';
      return 'upload_failed';
    }
    if (latest.uploadState !== 'uploaded') return 'upload_failed';
  }

  switch (outcome) {
    case 'verified':
      return 'verified';
    case 'pending_review':
      return 'under_review';
    case 'resubmission_requested':
      if (!replaced(facts)) return 'needs_correction';
      break;
    case 'rejected':
      if (!replaced(facts)) return 'rejected';
      break;
    case 'expired':
      if (!replaced(facts)) return 'expired';
      break;
    case 'not_submitted':
      break;
  }

  if (!current) return 'missing';
  if (current.scanState === 'infected') return 'file_not_accepted';
  if (current.scanState === 'clean') return 'ready';
  return 'checking';
}

export const STATUS_MESSAGES: Record<ItemStatus, string> = {
  missing: 'Not uploaded yet.',
  uploading: 'Uploading. Finish the upload or try again.',
  upload_failed: 'The upload did not go through. Upload the file again.',
  checking: 'Uploaded. We are checking the file.',
  file_not_accepted:
    'We could not accept this file. Please upload a different copy.',
  ready: 'Ready to submit.',
  under_review: 'CD Care Ops is reviewing this document.',
  needs_correction: 'Needs correction. Replace this file.',
  rejected: 'Not accepted. Upload a new file.',
  verified: 'Verified.',
  expired: 'Expired. Upload a renewed copy.',
};
