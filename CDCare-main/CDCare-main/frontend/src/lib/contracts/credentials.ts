import { z } from 'zod';
import type { ApplicationSummary, Stage } from './intake';

// Request and response contracts for the credential vault (Stage 1 and
// the intake ID upload). Allowed file types and sizes are data from
// document_types, never a fixed list here; the server re-checks them.

// Display name of the worker's file. No path separators or control
// characters; the stored object name never uses it.
export const FILE_NAME = z.string().trim().min(1).max(255)
  .refine((s) => !/[/\\\p{Cc}]/u.test(s), 'Invalid file name.');

export const MIME = z.string().regex(/^[a-z]+\/[a-z0-9.+-]{1,64}$/);

export const initiateUploadRequest = z.object({
  fileName: FILE_NAME,
  mime: MIME,
  sizeBytes: z.number().int().positive().max(20_971_520),
}).strict();
export type InitiateUploadRequest = z.input<typeof initiateUploadRequest>;

export type UploadState = 'initiated' | 'uploaded' | 'failed' | 'expired';
export type ScanState =
  | 'not_scanned'
  | 'pending'
  | 'clean'
  | 'infected'
  | 'error';
export type FailureReason =
  | 'object_missing'
  | 'size_mismatch'
  | 'type_mismatch'
  | 'too_large'
  | 'content_mismatch'
  | 'item_closed'
  | 'expired';

export type InitiateUploadResponse = {
  fileId: string;
  versionNo: number;
  uploadState: UploadState;
  replayed: boolean;
  // Present while the upload is still open. Send the bytes with
  // supabase-js uploadToSignedUrl(path, token, file), or a PUT to
  // signedUrl with the same Content-Type, then call complete within
  // 15 minutes.
  upload: { path: string; token: string; signedUrl: string } | null;
};

export type CompleteUploadResponse = {
  fileId: string;
  versionNo: number;
  uploadState: 'uploaded';
  scanState: ScanState;
  replayed: boolean;
};

export type SignedUrlResponse = { url: string; expiresInSeconds: number };

export type ReviewOutcome =
  | 'not_submitted'
  | 'pending_review'
  | 'verified'
  | 'rejected'
  | 'resubmission_requested'
  | 'expired';

// Worker-facing label per item, docs/05-status-transitions.md section 4.
export type ItemStatus =
  | 'missing'
  | 'uploading'
  | 'upload_failed'
  | 'checking'
  | 'file_not_accepted'
  | 'ready'
  | 'under_review'
  | 'needs_correction'
  | 'rejected'
  | 'verified'
  | 'expired';

export type FileVersionView = {
  id: string;
  versionNo: number;
  originalName: string;
  mime: string;
  sizeBytes: number;
  uploadState: UploadState;
  scanState: ScanState;
  failureReason: FailureReason | null;
  initiatedAt: string;
  completedAt: string | null;
  supersededAt: string | null;
  isCurrent: boolean;
};

export type VaultItem = {
  requirementId: string;
  documentType: string;
  label: string;
  stage: Stage;
  isRequired: boolean;
  hint: string | null;
  allowedMime: string[];
  maxBytes: number;
  status: ItemStatus;
  statusMessage: string;
  reviewOutcome: ReviewOutcome;
  // Reason shown to the worker when an item was sent back.
  workerReason: string | null;
  verifiedAt: string | null;
  expiresAt: string | null;
  currentFile: FileVersionView | null;
  canUpload: boolean;
  // This item's file would be sent by a submit now.
  readyToSubmit: boolean;
};

export type VaultAction = 'upload' | 'submit';

export type VaultView = {
  application: ApplicationSummary;
  items: VaultItem[];
  // Required items (or items sent back) that still block submit.
  blockingDocumentTypes: string[];
  allowedActions: VaultAction[];
};
