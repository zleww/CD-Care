'use client';

import { createClient } from '@supabase/supabase-js';
import type { ApiResult } from './auth-client';
import type {
  CompleteUploadResponse,
  InitiateUploadResponse,
  VaultItem,
  VaultView,
} from './contracts/credentials';
import type {
  ApplicationSummary,
  CreateApplicationRequest,
  EligibilityAnswers,
  IntakeView,
  SubmitResponse,
  WorkerProfileRequest,
  WorkerProfileView,
} from './contracts/intake';
import type {
  ConsentStatus,
  consentAcceptRequest,
} from './contracts/consent';
import type { NotificationList } from './contracts/notifications';
import type { z } from 'zod';

// Browser side of the worker API. Session cookies are HttpOnly and sent
// by the browser; this file never sees a session token. The server
// decides every rule; screens show what it returns.

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH';
type Options = { body?: unknown; idempotencyKey?: string };

async function call<T>(
  method: Method,
  path: string,
  { body, idempotencyKey }: Options = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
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
  const field = err?.details && typeof err.details === 'object'
    && Object.values(err.details)[0];
  return {
    ok: false,
    status: res.status,
    code: err?.details?.reason ?? err?.code ?? 'internal',
    message: (Array.isArray(field) && field[0]) || err?.message
      || 'Something went wrong.',
  };
}

const app = (id: string) => `/api/applications/${encodeURIComponent(id)}`;

export const workerApi = {
  profile: () => call<{ profile: WorkerProfileView | null }>('GET',
    '/api/worker/profile'),
  saveProfile: (body: WorkerProfileRequest) =>
    call<WorkerProfileView>('PUT', '/api/worker/profile', { body }),

  applications: () => call<ApplicationSummary[]>('GET',
    '/api/applications'),
  createApplication: (body: CreateApplicationRequest) =>
    call<ApplicationSummary>('POST', '/api/applications', { body }),

  intake: (id: string) => call<IntakeView>('GET', `${app(id)}/intake`),
  saveIntake: (id: string, expectedVersion: number,
    answers: Partial<EligibilityAnswers>) =>
    call<{ version: number }>('PATCH', `${app(id)}/intake`,
      { body: { expectedVersion, answers } }),
  submitIntake: (id: string, expectedVersion: number, key: string) =>
    call<SubmitResponse>('POST', `${app(id)}/intake/submit`,
      { body: { expectedVersion }, idempotencyKey: key }),

  vault: (id: string) => call<VaultView>('GET', `${app(id)}/credentials`),
  submitCredentials: (id: string, expectedVersion: number, key: string) =>
    call<SubmitResponse>('POST', `${app(id)}/credentials/submit`,
      { body: { expectedVersion }, idempotencyKey: key }),

  consent: () => call<ConsentStatus>('GET', '/api/worker/consent'),
  acceptConsent: (body: z.input<typeof consentAcceptRequest>) =>
    call<ConsentStatus>('POST', '/api/worker/consent', { body }),
  withdrawConsent: () => call<ConsentStatus>('POST',
    '/api/worker/consent/withdraw', { body: {} }),

  notifications: () => call<NotificationList>('GET', '/api/notifications'),
  markRead: (id: string) => call<{ id: string; readAt: string }>('POST',
    `/api/notifications/${encodeURIComponent(id)}/read`, { body: {} }),
};

// The live application: the newest one that is not withdrawn. One
// application per profession and destination (OD-09).
export function currentApplication(
  list: ApplicationSummary[],
): ApplicationSummary | null {
  return list.find((a) => a.status !== 'withdrawn') ?? null;
}

// Storage only sees the signed upload token the server issued for this
// one object; no session is used here.
let storage: ReturnType<typeof createClient> | null = null;
function storageClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  storage ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return storage;
}

const UPLOAD_FAILED =
  'The upload did not go through. Upload the file again.';

// Start, send the bytes, complete. Success only when the server says
// the file is uploaded; anything else is reported as a failure.
export async function uploadFile(
  appId: string,
  item: VaultItem,
  file: File,
): Promise<ApiResult<CompleteUploadResponse>> {
  const started = await call<InitiateUploadResponse>('POST',
    `${app(appId)}/requirements/${encodeURIComponent(item.requirementId)}`
    + '/uploads', {
      body: { fileName: file.name, mime: file.type, sizeBytes: file.size },
      idempotencyKey: crypto.randomUUID(),
    });
  if (!started.ok) return started;
  const target = started.data.upload;
  const client = storageClient();
  if (!target || !client) {
    return { ok: false, status: 0, code: 'upload_failed',
      message: UPLOAD_FAILED };
  }
  await client.storage.from('credentials')
    .uploadToSignedUrl(target.path, target.token, file,
      { contentType: file.type });
  // Complete even when sending failed: the server checks the stored
  // bytes and records why it failed, so the item shows "upload failed"
  // instead of hanging in "uploading".
  return call<CompleteUploadResponse>('POST',
    `/api/files/${encodeURIComponent(started.data.fileId)}/complete`,
    { body: {} });
}
