'use client';

import type { ApiResult } from './auth-client';
import type {
  SignedUrlResponse,
} from './contracts/credentials';
import type {
  ApplicationSummary,
  DecisionRequest,
  DecisionResponse,
  IntakeView,
  QueueItem,
  Stage,
} from './contracts/intake';
import type { OpsSessionView, ReviewerOption } from './contracts/ops';
import type {
  CredentialDecisionRequest,
  CredentialDecisionResponse,
  CredentialReviewView,
  FileAccessResponse,
  ReconsiderationDecisionRequest,
  ReconsiderationDecisionResponse,
  ReconsiderationView,
  RejectApplicationRequest,
  RejectApplicationResponse,
} from './contracts/review';

// Browser side of the Ops review API. Session cookies are HttpOnly and
// sent by the browser; this file never sees a token. Every rule is
// enforced by the server: the console only hides what it would refuse.

type Options = { body?: unknown; idempotent?: boolean };

async function call<T>(
  method: 'GET' | 'POST',
  path: string,
  { body, idempotent }: Options = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  // One key per user action: a network retry of the same call replays.
  if (idempotent) headers['Idempotency-Key'] = crypto.randomUUID();
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    return {
      ok: false, status: 0, code: 'network',
      message: 'Network error. Check your connection.',
    };
  }
  const json = await res.json().catch(() => null);
  if (res.ok) return { ok: true, data: json as T };
  const err = json?.error;
  const field = err?.details && Object.values(err.details)[0];
  return {
    ok: false,
    status: res.status,
    code: err?.details?.reason ?? err?.code ?? 'internal',
    message: (Array.isArray(field) && field[0]) || err?.message
      || 'Something went wrong.',
  };
}

const app = (id: string) => `/api/applications/${encodeURIComponent(id)}`;

export const opsApi = {
  me: () => call<OpsSessionView>('GET', '/api/ops/me'),
  reviewers: () => call<ReviewerOption[]>('GET', '/api/ops/reviewers'),
  queue: (stage: Stage) => call<QueueItem[]>('GET',
    stage === 'intake' ? '/api/ops/intake-queue'
      : '/api/ops/credentials-queue'),

  application: (id: string) =>
    call<ApplicationSummary>('GET', app(id)),
  intake: (id: string) => call<IntakeView>('GET', `${app(id)}/intake`),
  review: (id: string) =>
    call<CredentialReviewView>('GET', `${app(id)}/credentials/review`),

  assign: (stage: Stage, id: string, reviewerId: string) =>
    call<{ caseId: string }>('POST', `${app(id)}/${stage}/assign`,
      { body: { reviewerId } }),
  startReview: (stage: Stage, id: string, expectedVersion: number) =>
    call<{ version: number }>('POST',
      `${app(id)}/${stage}/start-review`,
      { body: { expectedVersion } }),

  decideIntake: (id: string, body: DecisionRequest) =>
    call<DecisionResponse>('POST', `${app(id)}/intake/decision`,
      { body, idempotent: true }),
  decideCredential: (
    id: string, requirementId: string, body: CredentialDecisionRequest,
  ) => call<CredentialDecisionResponse>('POST',
    `${app(id)}/requirements/${encodeURIComponent(requirementId)}`
      + '/decision',
    { body, idempotent: true }),
  rejectApplication: (id: string, body: RejectApplicationRequest) =>
    call<RejectApplicationResponse>('POST',
      `${app(id)}/credentials/reject`, { body, idempotent: true }),

  requestFileAccess: (id: string, reason: string) =>
    call<FileAccessResponse>('POST', `${app(id)}/file-access`,
      { body: { reason } }),
  fileUrl: (fileId: string) => call<SignedUrlResponse>('POST',
    `/api/files/${encodeURIComponent(fileId)}/signed-url`),

  reconsideration: (id: string) =>
    call<ReconsiderationView>('GET', `${app(id)}/reconsideration`),
  decideReconsideration: (
    requestId: string, body: ReconsiderationDecisionRequest,
  ) => call<ReconsiderationDecisionResponse>('POST',
    `/api/reconsiderations/${encodeURIComponent(requestId)}/decision`,
    { body, idempotent: true }),
};

// Both live queues, newest stage first per application.
export type QueueRow = QueueItem & { stage: Stage };

export async function loadQueues(): Promise<ApiResult<QueueRow[]>> {
  const [intake, creds] = await Promise.all([
    opsApi.queue('intake'), opsApi.queue('credentials'),
  ]);
  if (!intake.ok) return intake;
  if (!creds.ok) return creds;
  return {
    ok: true,
    data: [
      ...creds.data.map((q) => ({ ...q, stage: 'credentials' as const })),
      ...intake.data.map((q) => ({ ...q, stage: 'intake' as const })),
    ],
  };
}
