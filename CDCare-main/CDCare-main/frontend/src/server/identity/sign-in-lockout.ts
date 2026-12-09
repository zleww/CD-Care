import 'server-only';
import { createHash } from 'node:crypto';
import { AppError } from '../http/errors';
import { serviceClient } from './service-client';

// 5 wrong tries for one email from one network lock sign-in for that
// pair for 5 minutes (limits live in the sign_in_record_failure SQL
// defaults). Per network + email, so a stranger cannot lock the real
// owner out from everywhere. Stored in Postgres so every server
// instance shares the count.

export function lockoutKey(ip: string, email: string): string {
  return createHash('sha256').update(`${ip}|${email}`).digest('hex');
}

export function lockedError(seconds: number): AppError {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return new AppError(429, 'rate_limited',
    'Too many wrong attempts. Try again in '
    + `${minutes} minute${minutes === 1 ? '' : 's'}.`,
    undefined, seconds);
}

async function rpc<T>(fn: string, args: object): Promise<T> {
  const { data, error } = await serviceClient().rpc(fn, args);
  // Fail closed: without the counter we cannot enforce the lock.
  if (error) {
    throw new AppError(503, 'internal',
      'Sign-in is unavailable. Try again later.');
  }
  return data as T;
}

export const lockSeconds = (key: string) =>
  rpc<number>('sign_in_lock_seconds', { p_key: key });

export const recordFailure = (key: string) =>
  rpc<number>('sign_in_record_failure', { p_key: key });

export const clearFailures = (key: string) =>
  rpc<null>('sign_in_clear_failures', { p_key: key });
