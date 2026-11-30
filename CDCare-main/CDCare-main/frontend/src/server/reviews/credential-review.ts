import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import type { ReviewOutcome } from '@/lib/contracts/credentials';
import { ID, type QueueItem } from '@/lib/contracts/intake';
import type {
  CaseDecisionView,
  CredentialDecision,
  CredentialDecisionResponse,
  credentialDecisionRequest,
  CredentialDecisionView,
  CredentialReviewView,
  FileAccessResponse,
  RejectApplicationResponse,
  rejectApplicationRequest,
  RejectReasonCode,
  ReviewAction,
  ReviewItem,
} from '@/lib/contracts/review';
import {
  FILE_COLUMNS,
  type FileRow,
  toFileView,
} from '../credentials/vault-service';
import { fromDbError } from '../http/db-errors';
import { AppError } from '../http/errors';
import type { Actor } from '../identity/actor';
import {
  authorize,
  type ApplicationFacts,
  type AppStatus,
} from '../identity/authorize';
import {
  denyToError,
  requireApplication,
} from '../intake/application-access';
import { loadWorker } from '../intake/intake-service';
import { activeGrantUntil } from './file-grants';
import { listReviewQueue } from './intake-queue';

// Ops credential review: the assigned queue, the case view with the
// exact file versions and decision history (internal notes included,
// staff only), assign, start review and one decision per item. Each
// write runs authorize() for a clear answer, then one database function
// that re-checks caller, state and version and writes the decision,
// outcome, audit event and outbox row in one transaction
// (supabase/migrations/20261130000200_credential_review.sql).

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

// Queue ---------------------------------------------------------------------

export function listCredentialsQueue(
  client: SupabaseClient,
  actor: Actor,
  now: Date = new Date(),
): Promise<QueueItem[]> {
  return listReviewQueue(client, actor, 'credentials', now);
}

// Case view -----------------------------------------------------------------

type ItemRow = {
  id: string;
  document_type: string;
  is_required: boolean;
  level: 1 | 2;
  validity_months: number | null;
  needs_translation: boolean;
  document_types: { label: string } | null;
  credentials: {
    id: string;
    review_outcome: ReviewOutcome;
    worker_reason: string | null;
    verified_at: string | null;
    expires_at: string | null;
    version: number;
    current_file_id: string | null;
    credential_files: FileRow[];
  } | null;
};

type DecisionRow = {
  id: string;
  credential_id: string | null;
  credential_file_id: string | null;
  decision: CredentialDecision | 'reject_application';
  reason_code: RejectReasonCode | null;
  worker_reason: string | null;
  internal_note: string | null;
  reviewer_id: string;
  decided_at: string;
  expires_at: string | null;
};

type CaseRow = {
  id: string;
  status: 'open' | 'waiting_on_worker' | 'closed';
  opened_at: string;
  review_assignments: {
    reviewer_id: string;
    unassigned_at: string | null;
  }[];
};

async function loadItems(
  client: SupabaseClient,
  appId: string,
): Promise<ItemRow[]> {
  const { data, error } = await client
    .from('application_requirements')
    .select('id, document_type, is_required, level, validity_months, '
      + 'needs_translation, document_types ( label ), '
      + 'credentials ( id, review_outcome, worker_reason, verified_at, '
      + 'expires_at, version, current_file_id, '
      + `credential_files!credential_files_credential_id_fkey ( ${
        FILE_COLUMNS} ) )`)
    .eq('application_id', appId)
    .eq('stage', 'credentials')
    .order('sort_order')
    .returns<ItemRow[]>();
  if (error) lookupFailed();
  return data ?? [];
}

// RLS: ops admins and the assignee of a live case only.
async function loadDecisions(
  client: SupabaseClient,
  appId: string,
): Promise<DecisionRow[]> {
  const { data, error } = await client
    .from('review_decisions')
    .select('id, credential_id, credential_file_id, decision, '
      + 'reason_code, worker_reason, internal_note, reviewer_id, '
      + 'decided_at, expires_at, '
      + 'review_cases!inner ( application_id, case_kind )')
    .eq('review_cases.application_id', appId)
    .eq('review_cases.case_kind', 'credentials')
    .order('decided_at', { ascending: false })
    .returns<DecisionRow[]>();
  if (error) lookupFailed();
  return data ?? [];
}

async function loadCase(
  client: SupabaseClient,
  appId: string,
): Promise<CaseRow | null> {
  const { data, error } = await client
    .from('review_cases')
    .select('id, status, opened_at, '
      + 'review_assignments ( reviewer_id, unassigned_at )')
    .eq('application_id', appId)
    .eq('case_kind', 'credentials')
    .order('opened_at', { ascending: false })
    .limit(1)
    .returns<CaseRow[]>();
  if (error) lookupFailed();
  return data?.[0] ?? null;
}

async function loadVerification(
  client: SupabaseClient,
  appId: string,
) {
  const { data, error } = await client
    .from('applications')
    .select('verification_level, verification_expires_at')
    .eq('id', appId)
    .maybeSingle<{
      verification_level: 0 | 1 | 2;
      verification_expires_at: string | null;
    }>();
  if (error || !data) lookupFailed();
  return data;
}

function toDecisionView(d: DecisionRow): CredentialDecisionView {
  return {
    id: d.id,
    decision: d.decision as CredentialDecision,
    workerReason: d.worker_reason,
    internalNote: d.internal_note,
    reviewerId: d.reviewer_id,
    fileId: d.credential_file_id ?? '',
    decidedAt: d.decided_at,
    expiresAt: d.expires_at,
  };
}

function toCaseDecisionView(d: DecisionRow): CaseDecisionView {
  return {
    id: d.id,
    decision: 'reject_application',
    reasonCode: d.reason_code as RejectReasonCode,
    workerReason: d.worker_reason ?? '',
    internalNote: d.internal_note,
    reviewerId: d.reviewer_id,
    decidedAt: d.decided_at,
  };
}

function toReviewItem(
  actor: Actor,
  app: ApplicationFacts,
  row: ItemRow,
  decisions: DecisionRow[],
  escalationGrant: boolean,
): ReviewItem {
  const cred = row.credentials;
  const current = cred?.credential_files
    .find((f) => f.id === cred.current_file_id);
  const outcome = cred?.review_outcome ?? 'not_submitted';
  const canOpenFile = !!current
    && current.upload_state === 'uploaded'
    && authorize(actor, 'file.read_content', {
      type: 'file',
      application: app,
      scanState: current.scan_state,
      itemOpen: false,
      escalationGrant,
    }).allowed;
  const canDecide = !!current
    && outcome === 'pending_review'
    && authorize(actor, 'credentials.decide', app).allowed;
  return {
    requirementId: row.id,
    credentialId: cred?.id ?? null,
    documentType: row.document_type,
    label: row.document_types?.label ?? row.document_type,
    isRequired: row.is_required,
    level: row.level,
    validityMonths: row.validity_months,
    needsTranslation: row.needs_translation,
    reviewOutcome: outcome,
    workerReason: cred?.worker_reason ?? null,
    verifiedAt: cred?.verified_at ?? null,
    expiresAt: cred?.expires_at ?? null,
    credentialVersion: cred?.version ?? null,
    currentFile: current
      ? toFileView(current, cred?.current_file_id ?? null)
      : null,
    canOpenFile,
    canDecide,
    decisions: decisions
      .filter((d) => !!cred && d.credential_id === cred.id)
      .map(toDecisionView),
  };
}

export async function getCredentialReview(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
): Promise<CredentialReviewView> {
  // Staff only: the owner gets 403, anyone unrelated 404.
  const { facts, row } = await requireApplication(
    client, actor, appId, 'review.read_internal_note',
  );
  const [items, decisions, rc, verification, worker, grantUntil] =
    await Promise.all([
      loadItems(client, appId),
      loadDecisions(client, appId),
      loadCase(client, appId),
      loadVerification(client, appId),
      loadWorker(client, row.worker_id),
      activeGrantUntil(client, actor, appId),
    ]);

  const reviewItems = items.map(
    (r) => toReviewItem(actor, facts, r, decisions, !!grantUntil),
  );
  const actions: ReviewAction[] = [];
  if (rc && rc.status !== 'closed'
      && authorize(actor, 'application.assign', facts).allowed) {
    actions.push('assign');
  }
  if (authorize(actor, 'credentials.start_review', facts).allowed) {
    actions.push('start_review');
  }
  if (reviewItems.some((i) => i.canDecide)) actions.push('decide');
  if (rc && rc.status !== 'closed' && authorize(actor,
    'credentials.reject_application', facts).allowed) {
    actions.push('reject_application');
  }
  if (rc && rc.status !== 'closed' && !grantUntil
      && facts.assignedReviewerId !== (actor.kind === 'user'
        ? actor.userId : null)
      && authorize(actor, 'files.request_access', facts).allowed) {
    actions.push('request_file_access');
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
      verificationLevel: verification.verification_level,
      verificationExpiresAt: verification.verification_expires_at,
    },
    case: rc
      ? {
        id: rc.id,
        status: rc.status,
        assigneeId: rc.review_assignments
          .find((a) => a.unassigned_at === null)?.reviewer_id ?? null,
        openedAt: rc.opened_at,
      }
      : null,
    worker,
    items: reviewItems,
    caseDecisions: decisions
      .filter((d) => d.decision === 'reject_application')
      .map(toCaseDecisionView),
    fileAccessUntil: grantUntil,
    allowedActions: actions,
  };
}

// Writes ------------------------------------------------------------------

export async function assignCredentials(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  reviewerId: string,
): Promise<{ caseId: string }> {
  await requireApplication(client, actor, appId, 'application.assign');
  const caseId = unwrap<string>(await client.rpc('credentials_assign', {
    p_app_id: appId,
    p_reviewer_id: reviewerId,
  }));
  return { caseId };
}

export async function startCredentialsReview(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  expectedVersion: number,
): Promise<{ version: number }> {
  await requireApplication(
    client, actor, appId, 'credentials.start_review',
  );
  const version = unwrap<number>(await client.rpc(
    'credentials_start_review', {
      p_app_id: appId,
      p_expected_version: expectedVersion,
    }));
  return { version };
}

export async function decideCredential(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  requirementId: string,
  input: z.output<typeof credentialDecisionRequest>,
  idempotencyKey: string,
): Promise<CredentialDecisionResponse> {
  // As with intake: the database checks caller, state and version
  // before any write, and answers a retry from the stored key even
  // after the last decision closed the case. authorize() runs after a
  // failure, so both paths give the same status.
  if (actor.kind === 'anonymous') {
    throw new AppError(401, 'unauthenticated', 'Sign in again.');
  }
  if (!ID.safeParse(appId).success
      || !ID.safeParse(requirementId).success) {
    notFound();
  }
  const res = await client.rpc('credentials_decide', {
    p_app_id: appId,
    p_requirement_id: requirementId,
    p_file_id: input.fileId,
    p_expected_version: input.expectedVersion,
    p_decision: input.decision,
    p_worker_reason: input.workerReason ?? null,
    p_internal_note: input.internalNote ?? null,
    p_issued_on: input.documentIssuedOn ?? null,
    p_expires_on: input.documentExpiresOn ?? null,
    p_idempotency_key: idempotencyKey,
  });
  if (res.error) {
    const { facts } = await requireApplication(
      client, actor, appId, 'application.read',
    );
    const d = authorize(actor, 'credentials.decide', facts);
    if (!d.allowed) throw denyToError(d);
  }
  const out = unwrap<{
    decision_id: string;
    credential_version: number;
    review_outcome: ReviewOutcome;
    expires_at: string | null;
    application_version: number;
    application_status: AppStatus;
    replayed: boolean;
  }>(res);
  return {
    decisionId: out.decision_id,
    credentialVersion: out.credential_version,
    reviewOutcome: out.review_outcome,
    expiresAt: out.expires_at,
    applicationVersion: out.application_version,
    applicationStatus: out.application_status,
    replayed: out.replayed,
  };
}

// OD-32: an ops admin asks for time-limited access to one case's files,
// with a reason that is stored with the grant.
export async function requestFileAccess(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  reason: string,
): Promise<FileAccessResponse> {
  await requireApplication(client, actor, appId, 'files.request_access');
  const out = unwrap<{
    grant_id: string; case_id: string; expires_at: string;
    replayed: boolean;
  }>(await client.rpc('file_access_request', {
    p_app_id: appId,
    p_reason: reason,
  }));
  return {
    grantId: out.grant_id,
    caseId: out.case_id,
    expiresAt: out.expires_at,
    replayed: out.replayed,
  };
}

// OD-29: an ops admin rejects the whole credentials application for a
// documented reason. Replay works after the case closed, so the full
// check runs only when the call fails, as with decisions.
export async function rejectApplication(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  input: z.output<typeof rejectApplicationRequest>,
  idempotencyKey: string,
): Promise<RejectApplicationResponse> {
  if (actor.kind === 'anonymous') {
    throw new AppError(401, 'unauthenticated', 'Sign in again.');
  }
  if (!ID.safeParse(appId).success) notFound();
  const res = await client.rpc('credentials_reject_application', {
    p_app_id: appId,
    p_expected_version: input.expectedVersion,
    p_reason_code: input.reasonCode,
    p_worker_reason: input.workerReason,
    p_internal_note: input.internalNote ?? null,
    p_idempotency_key: idempotencyKey,
  });
  if (res.error) {
    const { facts } = await requireApplication(
      client, actor, appId, 'application.read',
    );
    const d = authorize(actor, 'credentials.reject_application', facts);
    if (!d.allowed) throw denyToError(d);
  }
  const out = unwrap<{
    decision_id: string; version: number; replayed: boolean;
  }>(res);
  return {
    decisionId: out.decision_id,
    version: out.version,
    replayed: out.replayed,
  };
}
