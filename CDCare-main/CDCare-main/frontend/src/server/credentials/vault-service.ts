import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import type {
  CompleteUploadResponse,
  FailureReason,
  FileVersionView,
  initiateUploadRequest,
  InitiateUploadResponse,
  ReviewOutcome,
  ScanState,
  SignedUrlResponse,
  UploadState,
  VaultAction,
  VaultItem,
  VaultView,
} from '@/lib/contracts/credentials';
import { ID, type SubmitResponse } from '@/lib/contracts/intake';
import { requireConsent } from '../identity/consent-service';
import { fromDbError } from '../http/db-errors';
import { AppError } from '../http/errors';
import type { Actor } from '../identity/actor';
import {
  authorize,
  type ApplicationFacts,
  type FileAction,
  type Stage,
} from '../identity/authorize';
import { RateLimiter } from '../identity/rate-limit';
import { serviceClient } from '../identity/service-client';
import { activeGrantUntil } from '../reviews/file-grants';
import {
  denyToError,
  requireApplication,
} from '../intake/application-access';
import { sha256Hex, sniffMime } from './file-check';
import { scanAndRecord } from './scan-service';
import {
  type FileState,
  type ItemFacts,
  itemOpen,
  itemStatus,
  readyToSubmit,
  STATUS_MESSAGES,
} from './item-status';

// Credential vault: checklist, private uploads with file versions, the
// owner's own signed URL, and the credentials submit. Each write runs
// authorize() for a clear answer, then one database function that
// re-checks caller, state and limits and writes the audit event in the
// same transaction.

const BUCKET = 'credentials';
const SIGNED_URL_SECONDS = 60;

// Per user, on top of the per-credential limits in the database.
// In-memory like the auth limiter (OD-18).
const uploadLimiter = new RateLimiter();
const UPLOAD_RULE = { limit: 30, windowMs: 10 * 60_000 };

type Rpc = { data: unknown; error: { code?: string } | null };

function unwrap<T>(res: Rpc): T {
  if (res.error) throw fromDbError(res.error);
  return res.data as T;
}

function lookupFailed(): never {
  throw new AppError(500, 'internal', 'Lookup failed.');
}

function notFound(): never {
  throw new AppError(404, 'not_found', 'Not found.');
}

function userIdOf(actor: Actor): string {
  if (actor.kind !== 'user') {
    throw new AppError(401, 'unauthenticated', 'Sign in again.');
  }
  return actor.userId;
}

// Rows -------------------------------------------------------------------

export type FileRow = {
  id: string;
  version_no: number;
  original_name: string;
  mime: string;
  size_bytes: number;
  upload_state: UploadState;
  scan_state: ScanState;
  failure_reason: FailureReason | null;
  initiated_at: string;
  completed_at: string | null;
  superseded_at: string | null;
};

export const FILE_COLUMNS = 'id, version_no, original_name, mime, '
  + 'size_bytes, '
  + 'upload_state, scan_state, failure_reason, initiated_at, '
  + 'completed_at, superseded_at';

type CredentialRow = {
  id: string;
  review_outcome: ReviewOutcome;
  worker_reason: string | null;
  verified_at: string | null;
  expires_at: string | null;
  current_file_id: string | null;
  credential_files: FileRow[];
};

type RequirementRow = {
  id: string;
  document_type: string;
  stage: Stage;
  is_required: boolean;
  document_types: {
    label: string;
    allowed_mime: string[];
    max_bytes: number;
  } | null;
  requirement_items: { worker_hint: string | null } | null;
  credentials: CredentialRow | null;
};

type DecisionRow = {
  credential_id: string | null;
  credential_file_id: string | null;
  decided_at: string;
};

export function toFileView(f: FileRow, currentId: string | null):
  FileVersionView {
  return {
    id: f.id,
    versionNo: f.version_no,
    originalName: f.original_name,
    mime: f.mime,
    sizeBytes: f.size_bytes,
    uploadState: f.upload_state,
    scanState: f.scan_state,
    failureReason: f.failure_reason,
    initiatedAt: f.initiated_at,
    completedAt: f.completed_at,
    supersededAt: f.superseded_at,
    isCurrent: f.id === currentId,
  };
}

function toFileState(f: FileRow | undefined): FileState | null {
  if (!f) return null;
  return {
    id: f.id,
    uploadState: f.upload_state,
    scanState: f.scan_state,
    initiatedAt: f.initiated_at,
  };
}

// Loading ------------------------------------------------------------------

async function loadRequirements(
  client: SupabaseClient,
  appId: string,
  requirementId?: string,
): Promise<RequirementRow[]> {
  let q = client
    .from('application_requirements')
    .select('id, document_type, stage, is_required, '
      + 'document_types ( label, allowed_mime, max_bytes ), '
      + 'requirement_items ( worker_hint ), '
      + 'credentials ( id, review_outcome, worker_reason, verified_at, '
      + 'expires_at, current_file_id, '
      + `credential_files!credential_files_credential_id_fkey ( ${
        FILE_COLUMNS} ) )`)
    .eq('application_id', appId);
  if (requirementId) q = q.eq('id', requirementId);
  const { data, error } = await q
    .order('stage', { ascending: false })
    .order('sort_order')
    .returns<RequirementRow[]>();
  if (error) lookupFailed();
  return data ?? [];
}

// Last decision per credential. Workers read the view without internal
// notes; staff read the table, which RLS limits to admins and the
// assignee.
async function loadDecidedFiles(
  client: SupabaseClient,
  appId: string,
  owner: boolean,
): Promise<Map<string, string | null>> {
  const res = owner
    ? await client.from('worker_review_decisions')
      .select('credential_id, credential_file_id, decided_at')
      .eq('application_id', appId)
      .not('credential_id', 'is', null)
      .order('decided_at')
      .returns<DecisionRow[]>()
    : await client.from('review_decisions')
      .select('credential_id, credential_file_id, decided_at, '
        + 'review_cases!inner ( application_id )')
      .eq('review_cases.application_id', appId)
      .not('credential_id', 'is', null)
      .order('decided_at')
      .returns<DecisionRow[]>();
  if (res.error) lookupFailed();
  const out = new Map<string, string | null>();
  for (const d of res.data ?? []) {
    if (d.credential_id) out.set(d.credential_id, d.credential_file_id);
  }
  return out;
}

function itemFacts(
  row: RequirementRow,
  decided: Map<string, string | null>,
): ItemFacts {
  const cred = row.credentials;
  const files = [...(cred?.credential_files ?? [])]
    .sort((a, b) => b.version_no - a.version_no);
  const current = files.find((f) => f.id === cred?.current_file_id);
  return {
    outcome: cred?.review_outcome ?? 'not_submitted',
    current: toFileState(current),
    latest: toFileState(files[0]),
    decidedFileId: cred ? decided.get(cred.id) ?? null : null,
  };
}

function toItem(
  row: RequirementRow,
  facts: ItemFacts,
  app: ApplicationFacts,
  owner: boolean,
): VaultItem {
  const cred = row.credentials;
  const current = cred?.credential_files
    .find((f) => f.id === cred.current_file_id);
  const status = itemStatus(facts);
  return {
    requirementId: row.id,
    documentType: row.document_type,
    label: row.document_types?.label ?? row.document_type,
    stage: row.stage,
    isRequired: row.is_required,
    hint: row.requirement_items?.worker_hint ?? null,
    allowedMime: row.document_types?.allowed_mime ?? [],
    maxBytes: row.document_types?.max_bytes ?? 0,
    status,
    statusMessage: STATUS_MESSAGES[status],
    reviewOutcome: facts.outcome,
    workerReason: cred?.worker_reason ?? null,
    verifiedAt: cred?.verified_at ?? null,
    expiresAt: cred?.expires_at ?? null,
    currentFile: current
      ? toFileView(current, cred?.current_file_id ?? null)
      : null,
    canUpload: owner && itemOpen(app, row.stage, facts.outcome),
    readyToSubmit: readyToSubmit(facts),
  };
}

// Same rule as credentials_submit(): what still blocks a submit.
function blocking(
  app: ApplicationFacts,
  rows: RequirementRow[],
  facts: ItemFacts[],
): string[] {
  if (app.stage !== 'credentials') return [];
  return rows.flatMap((r, i) => {
    if (r.stage !== 'credentials') return [];
    const f = facts[i];
    const sentBack = ['resubmission_requested', 'rejected', 'expired']
      .includes(f.outcome);
    const inScope = app.status === 'draft' ? r.is_required : sentBack;
    return inScope && !readyToSubmit(f) ? [r.document_type] : [];
  });
}

// Checklist -----------------------------------------------------------------

export async function getVault(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
): Promise<VaultView> {
  const { facts, row } = await requireApplication(
    client, actor, appId, 'checklist.read',
  );
  const owner = facts.ownerId === userIdOf(actor);
  const [rows, decided] = await Promise.all([
    loadRequirements(client, appId),
    loadDecidedFiles(client, appId, owner),
  ]);
  const perItem = rows.map((r) => itemFacts(r, decided));
  const items = rows.map((r, i) => toItem(r, perItem[i], facts, owner));
  const blockers = blocking(facts, rows, perItem);

  const actions: VaultAction[] = [];
  if (items.some((i) => i.canUpload)) actions.push('upload');
  if (authorize(actor, 'credentials.submit', facts).allowed
      && blockers.length === 0
      && items.some((i) => i.stage === 'credentials' && i.readyToSubmit)) {
    actions.push('submit');
  }

  return {
    application: {
      id: row.id,
      publicRef: row.public_ref,
      profession: row.profession,
      destination: row.destination,
      stage: row.stage,
      status: row.status,
      submittedAt: row.submitted_at,
      version: row.version,
    },
    items,
    blockingDocumentTypes: blockers,
    allowedActions: actions,
  };
}

async function requireItem(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  requirementId: string,
  action: FileAction,
) {
  const { facts } = await requireApplication(
    client, actor, appId, 'checklist.read',
  );
  if (!ID.safeParse(requirementId).success) notFound();
  const [row] = await loadRequirements(client, appId, requirementId);
  if (!row) notFound();
  const outcome = row.credentials?.review_outcome ?? 'not_submitted';
  const d = authorize(actor, action, {
    type: 'file',
    application: facts,
    scanState: 'not_scanned',
    itemOpen: itemOpen(facts, row.stage, outcome),
  });
  if (!d.allowed) throw denyToError(d);
  return row;
}

export async function listFileVersions(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  requirementId: string,
): Promise<FileVersionView[]> {
  const row = await requireItem(
    client, actor, appId, requirementId, 'file.read_metadata',
  );
  const cred = row.credentials;
  return [...(cred?.credential_files ?? [])]
    .sort((a, b) => b.version_no - a.version_no)
    .map((f) => toFileView(f, cred?.current_file_id ?? null));
}

// Upload ------------------------------------------------------------------

export async function initiateUpload(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  requirementId: string,
  input: z.output<typeof initiateUploadRequest>,
  idempotencyKey: string,
): Promise<InitiateUploadResponse> {
  const uid = userIdOf(actor);
  const wait = uploadLimiter.hit(`upload:${uid}`, UPLOAD_RULE);
  if (wait > 0) {
    throw new AppError(429, 'rate_limited',
      'Too many uploads. Try again later.', undefined, wait);
  }
  const row = await requireItem(
    client, actor, appId, requirementId, 'file.upload',
  );
  await requireConsent(client, actor);
  // Clear answers before the database repeats the checks.
  const type = row.document_types;
  if (type && !type.allowed_mime.includes(input.mime)) {
    throw new AppError(400, 'validation_error',
      'This file type is not accepted.',
      { reason: 'type_not_allowed', allowedMime: type.allowed_mime });
  }
  if (type && input.sizeBytes > type.max_bytes) {
    throw new AppError(400, 'validation_error', 'This file is too large.',
      { reason: 'size_not_allowed', maxBytes: type.max_bytes });
  }

  const out = unwrap<{
    file_id: string; storage_path: string; version_no: number;
    upload_state: UploadState; replayed: boolean;
  }>(await client.rpc('vault_initiate_upload', {
    p_requirement_id: requirementId,
    p_file_name: input.fileName,
    p_mime: input.mime,
    p_size_bytes: input.sizeBytes,
    p_idempotency_key: idempotencyKey,
  }));

  let upload: InitiateUploadResponse['upload'] = null;
  if (out.upload_state === 'initiated') {
    // Signed as the worker: the storage insert policy accepts only this
    // registered path, and never an overwrite.
    const { data, error } = await client.storage.from(BUCKET)
      .createSignedUploadUrl(out.storage_path);
    if (error || !data) {
      throw new AppError(500, 'internal', 'Could not start the upload.');
    }
    upload = {
      path: data.path, token: data.token, signedUrl: data.signedUrl,
    };
  }
  return {
    fileId: out.file_id,
    versionNo: out.version_no,
    uploadState: out.upload_state,
    replayed: out.replayed,
    upload,
  };
}

type OwnFileRow = {
  id: string;
  storage_path: string;
  mime: string;
  size_bytes: number;
  upload_state: UploadState;
  scan_state: ScanState;
  credentials: {
    application_id: string;
    application_requirement_id: string;
  } | null;
};

// Loads a file the caller may know about and checks `action` on it.
async function requireFile(
  client: SupabaseClient,
  actor: Actor,
  fileId: string,
  action: FileAction,
) {
  userIdOf(actor);
  if (!ID.safeParse(fileId).success) notFound();
  const { data, error } = await client
    .from('credential_files')
    .select('id, storage_path, mime, size_bytes, upload_state, '
      + 'scan_state, credentials!credential_files_credential_id_fkey '
      + '( application_id, application_requirement_id )')
    .eq('id', fileId)
    .maybeSingle<OwnFileRow>();
  if (error) lookupFailed();
  if (!data?.credentials) notFound();
  const { facts } = await requireApplication(
    client, actor, data.credentials.application_id, 'checklist.read',
  );
  const d = authorize(actor, action, {
    type: 'file',
    application: facts,
    scanState: data.scan_state,
    // Complete records a closed item as a failed upload itself.
    itemOpen: true,
    escalationGrant: action === 'file.read_content'
      && !!(await activeGrantUntil(
        client, actor, data.credentials.application_id)),
  });
  if (!d.allowed) throw denyToError(d);
  return { file: data, facts };
}

// Reads the object back as the worker and checks the real bytes.
async function inspectObject(
  client: SupabaseClient,
  file: OwnFileRow,
): Promise<Inspected> {
  const none = { sha256: null, mime: null, bytes: null };
  const { data, error } = await client.storage.from(BUCKET)
    .download(file.storage_path);
  if (error || !data) return none;
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (bytes.length !== file.size_bytes) return none;
  return { sha256: sha256Hex(bytes), mime: sniffMime(bytes), bytes };
}

type Inspected = {
  sha256: string | null;
  mime: string | null;
  bytes: Uint8Array | null;
};

export async function completeUpload(
  client: SupabaseClient,
  actor: Actor,
  fileId: string,
): Promise<CompleteUploadResponse> {
  const { file } = await requireFile(
    client, actor, fileId, 'file.upload',
  );
  const seen = file.upload_state === 'initiated'
    ? await inspectObject(client, file)
    : { sha256: null, mime: null, bytes: null };

  // Service role (OD-26): workers cannot call complete themselves, so
  // the hash and type stored are the ones this server measured. The
  // function still checks that the actor owns the file and the item.
  const out = unwrap<{
    file_id: string; version_no: number; upload_state: UploadState;
    scan_state: ScanState; failure_reason: FailureReason | null;
    replayed: boolean;
  }>(await serviceClient().rpc('vault_complete_upload', {
    p_actor: userIdOf(actor),
    p_file_id: fileId,
    p_sha256: seen.sha256,
    p_sniffed_mime: seen.mime,
  }));

  // Never report success for anything but an uploaded file.
  if (out.upload_state !== 'uploaded') {
    throw new AppError(409, 'conflict',
      'The upload did not go through. Upload the file again.', {
        reason: 'upload_failed',
        fileId: out.file_id,
        uploadState: out.upload_state,
        failureReason: out.failure_reason,
      });
  }

  // Scan the bytes just hashed. A scanner that is down or not set up
  // leaves the file 'pending' for the retry job; the upload itself
  // has gone through either way.
  let scanState = out.scan_state;
  if (!out.replayed && scanState === 'pending'
      && seen.bytes && seen.sha256) {
    try {
      scanState = await scanAndRecord(
        out.file_id, seen.bytes, seen.sha256,
      ) ?? scanState;
    } catch {
      // Left pending; never log file contents.
    }
  }
  return {
    fileId: out.file_id,
    versionNo: out.version_no,
    uploadState: 'uploaded',
    scanState,
    replayed: out.replayed,
  };
}

// File access ---------------------------------------------------------------

// A 60 second download link. The owner signs with their own session
// (storage read policy). Staff go through review_file_access(), which
// checks assignment, or for an ops admin the file permission and a live
// case grant (OD-32), and a clean scan, and writes the audit event; only then does the server sign with the
// service role, because staff have no storage policy of their own.
export async function fileUrl(
  client: SupabaseClient,
  actor: Actor,
  fileId: string,
): Promise<SignedUrlResponse> {
  const { facts } = await requireFile(
    client, actor, fileId, 'file.read_content',
  );
  const owner = facts.ownerId === userIdOf(actor);
  const path = unwrap<string>(await client.rpc(
    owner ? 'vault_file_access' : 'review_file_access',
    { p_file_id: fileId },
  ));
  const signer = owner ? client : serviceClient();
  const { data, error } = await signer.storage.from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS, { download: true });
  if (error || !data) {
    throw new AppError(500, 'internal', 'Could not open the file.');
  }
  return { url: data.signedUrl, expiresInSeconds: SIGNED_URL_SECONDS };
}

// Submit ----------------------------------------------------------------------

export async function submitCredentials(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  expectedVersion: number,
  idempotencyKey: string,
): Promise<SubmitResponse> {
  const { facts } = await requireApplication(
    client, actor, appId, 'application.read',
  );
  const res = await client.rpc('credentials_submit', {
    p_app_id: appId,
    p_expected_version: expectedVersion,
    p_idempotency_key: idempotencyKey,
  });
  // A retry of a submit that went through is answered from the stored
  // key, so the state check only runs when the call fails.
  if (res.error) {
    const d = authorize(actor, 'credentials.submit', facts);
    if (!d.allowed) throw denyToError(d);
  }
  const out = unwrap<{
    submission_id: string; version: number; replayed: boolean;
  }>(res);
  return {
    submissionId: out.submission_id,
    version: out.version,
    replayed: out.replayed,
  };
}
