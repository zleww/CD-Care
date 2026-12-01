'use client';

import type {
  SignInPortal,
  SignInResponse,
  SignUpResponse,
  WorkerSignUpRequest,
} from './contracts/auth';
import { safeNextPath } from './routes';

// Browser side of /api/auth/*. No tokens touch page scripts: the
// server sets HttpOnly cookies on these responses.

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; message: string };

async function post<T>(path: string, body?: unknown): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    });
  } catch {
    return {
      ok: false, status: 0, code: 'network',
      message: 'Network error. Check your connection.',
    };
  }
  if (res.status === 204) return { ok: true, data: undefined as T };
  const json = await res.json().catch(() => null);
  if (res.ok) return { ok: true, data: json as T };
  const err = json?.error;
  const field = err?.details && Object.values(err.details)[0];
  return {
    ok: false,
    status: res.status,
    code: err?.code ?? 'internal',
    message: (Array.isArray(field) && field[0]) || err?.message
      || 'Something went wrong.',
  };
}

export function signIn(email: string, password: string,
  portal: SignInPortal) {
  return post<SignInResponse>('/api/auth/sign-in',
    { email, password, portal });
}

export function signUpWorker(input: WorkerSignUpRequest) {
  return post<SignUpResponse>('/api/auth/sign-up', input);
}

export function requestPasswordReset(email: string,
  portal: SignInPortal) {
  return post<{ status: 'email_sent' }>('/api/auth/password-reset',
    { email, portal });
}

export function setNewPassword(password: string) {
  return post<void>('/api/auth/password', { password });
}

export function signOut() {
  return post<void>('/api/auth/sign-out');
}

// Where to go after sign-in: the `next` the proxy added, if it is a
// same-site path, else the portal home.
export function afterSignIn(fallback: string): string {
  const next = new URLSearchParams(window.location.search).get('next');
  return safeNextPath(next, fallback);
}
