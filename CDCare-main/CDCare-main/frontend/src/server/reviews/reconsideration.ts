import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import { ID } from '@/lib/contracts/intake';
import type {
  ReconsiderationDecisionResponse,
  reconsiderationDecisionRequest,
  ReconsiderationResponse,
  ReconsiderationStatus,
  ReconsiderationView,
  RejectReasonCode,
} from '@/lib/contracts/review';
import { fromDbError } from '../http/db-errors';
import { AppError } from '../http/errors';
import { type Actor, isOpsAdmin } from '../identity/actor';
import { authorize, type AppStatus } from '../identity/authorize';
import {
  denyToError,
  requireApplication,
} from '../intake/application-access';

// Reconsideration of a whole-application rejection (OD-29). The worker
// asks once per rejection within RECONSIDERATION_DAYS; an ops admin
// upholds the rejection or reopens the review. Everything in this view
// is worker-facing: the rejection's internal note is never loaded here.
// Database rules: reconsideration_request / reconsideration_decide in
// supabase/migrations/20261130000200_credential_review.sql.

// Same as review_limits() ->> 'reconsideration_days' (OD-34).
export const RECONSIDERATION_DAYS = 30;
const DAY_MS = 86_400_000;

type Rpc = { data: unknown; error: { code?: string } | null };

function unwrap<T>(res: Rpc): T {
  if (res.error) throw fromDbError(res.error);
  return res.data as T;
}

function lookupFailed(): never {
  throw new AppError(500, 'internal', 'Lookup failed.');
}

type RejectionRow = {
  id: string;
  reason_code: RejectReasonCode;
  worker_reason: string;
  decided_at: string;
};

type RequestRow = {
  id: string;
  decision_id: string;
  status: ReconsiderationStatus;
  message: string;
  requested_at: string;
  resolved_at: string | null;
  outcome_reason: string | null;
  version: number;
};

// Owners read the decision view (no internal note, no reviewer); ops
// admins read the table but only the worker-facing columns.
async function loadRejection(
  client: SupabaseClient,
  appId: string,
  owner: boolean,
): Promise<RejectionRow | null> {
  const q = owner
    ? client.from('worker_review_decisions')
      .select('id, reason_code, worker_reason, decided_at')
      .eq('application_id', appId)
    : client.from('review_decisions')
      .select('id, reason_code, worker_reason, decided_at, '
        + 'review_cases!inner ( application_id )')
      .eq('review_cases.application_id', appId);
  const { data, error } = await q
    .eq('decision', 'reject_application')
    .order('decided_at', { ascending: false })
    .limit(1)
    .returns<RejectionRow[]>();
  if (error) lookupFailed();
  return data?.[0] ?? null;
}

async function loadRequest(
  client: SupabaseClient,
  decisionId: string,
): Promise<RequestRow | null> {
  const { data, error } = await client
    .from('reconsideration_requests')
    .select('id, decision_id, status, message, requested_at, '
      + 'resolved_at, outcome_reason, version')
    .eq('decision_id', decisionId)
    .maybeSingle<RequestRow>();
  if (error) lookupFailed();
  return data;
}

export async function getReconsideration(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  now: Date = new Date(),
): Promise<ReconsiderationView> {
  const { facts, row } = await requireApplication(
    client, actor, appId, 'application.read',
  );
  const owner = actor.kind === 'user' && facts.ownerId === actor.userId;
  // Owner and ops admins only; an assigned reviewer has no part here.
  if (!owner
      && !authorize(actor, 'reconsideration.decide', facts).allowed) {
    throw new AppError(403, 'forbidden', 'Not allowed.');
  }
  const rejection = await loadRejection(client, appId, owner);
  const request = rejection
    ? await loadRequest(client, rejection.id)
    : null;
  const requestBy = rejection
    ? new Date(new Date(rejection.decided_at).getTime()
      + RECONSIDERATION_DAYS * DAY_MS).toISOString()
    : null;

  return {
    application: {
      id: row.id, status: row.status, version: row.version,
    },
    rejection: rejection && requestBy
      ? {
        decisionId: rejection.id,
        reasonCode: rejection.reason_code,
        workerReason: rejection.worker_reason,
        decidedAt: rejection.decided_at,
        requestBy,
      }
      : null,
    request: request
      ? {
        id: request.id,
        status: request.status,
        message: request.message,
        requestedAt: request.requested_at,
        resolvedAt: request.resolved_at,
        outcomeReason: request.outcome_reason,
        version: request.version,
      }
      : null,
    canRequest: owner && !!requestBy && !request
      && row.status === 'rejected'
      && now.getTime() < new Date(requestBy).getTime(),
  };
}

export async function requestReconsideration(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  message: string,
  idempotencyKey: string,
): Promise<ReconsiderationResponse> {
  const { facts } = await requireApplication(
    client, actor, appId, 'application.read',
  );
  const res = await client.rpc('reconsideration_request', {
    p_app_id: appId,
    p_message: message,
    p_idempotency_key: idempotencyKey,
  });
  // A retry after the request went through is answered from the key.
  if (res.error) {
    const d = authorize(actor, 'reconsideration.request', facts);
    if (!d.allowed) throw denyToError(d);
  }
  const out = unwrap<{
    request_id: string; version: number; replayed: boolean;
  }>(res);
  return {
    requestId: out.request_id,
    version: out.version,
    replayed: out.replayed,
  };
}

export async function decideReconsideration(
  client: SupabaseClient,
  actor: Actor,
  requestId: string,
  input: z.output<typeof reconsiderationDecisionRequest>,
  idempotencyKey: string,
): Promise<ReconsiderationDecisionResponse> {
  if (actor.kind === 'anonymous') {
    throw new AppError(401, 'unauthenticated', 'Sign in again.');
  }
  // Ops admins only. Everyone else gets 404, from here and from the
  // database function, so a request's existence is not revealed.
  if (!isOpsAdmin(actor) || !ID.safeParse(requestId).success) {
    throw new AppError(404, 'not_found', 'Not found.');
  }
  const out = unwrap<{
    request_id: string; status: ReconsiderationStatus;
    application_status: AppStatus; version: number; replayed: boolean;
  }>(await client.rpc('reconsideration_decide', {
    p_request_id: requestId,
    p_expected_version: input.expectedVersion,
    p_outcome: input.outcome,
    p_reason: input.reason,
    p_idempotency_key: idempotencyKey,
  }));
  return {
    requestId: out.request_id,
    status: out.status,
    applicationStatus: out.application_status,
    version: out.version,
    replayed: out.replayed,
  };
}
