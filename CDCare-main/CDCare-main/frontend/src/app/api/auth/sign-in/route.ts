import type { NextRequest } from 'next/server';
import {
  signInRequest,
  type SignInResponse,
} from '@/lib/contracts/auth';
import { AppError } from '@/server/http/errors';
import {
  assertSameOrigin,
  clientIp,
  errorResponse,
  json,
  parseJson,
} from '@/server/http/respond';
import { signIn } from '@/server/identity/auth-service';
import { AUTH_RULES, authLimiter } from '@/server/identity/rate-limit';
import {
  clearFailures,
  lockedError,
  lockoutKey,
  lockSeconds,
  recordFailure,
} from '@/server/identity/sign-in-lockout';
import { createUserClient } from '@/server/identity/supabase';

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, signInRequest);
    const ip = clientIp(request);
    const ipWait = authLimiter.hit(`sign-in:ip:${ip}`,
      AUTH_RULES.signInPerIp);
    if (ipWait > 0) {
      throw new AppError(429, 'rate_limited',
        'Too many attempts. Try again in a few minutes.',
        undefined, ipWait);
    }
    const key = lockoutKey(ip, input.email);
    const locked = await lockSeconds(key);
    if (locked > 0) throw lockedError(locked);

    const client = await createUserClient();
    let result: SignInResponse;
    try {
      result = await signIn(client, input);
    } catch (err) {
      if (err instanceof AppError && err.code === 'invalid_credentials') {
        const lock = await recordFailure(key);
        if (lock > 0) throw lockedError(lock);
      } else if (err instanceof AppError && err.status === 403) {
        // Right password, wrong portal or unconfirmed email.
        await clearFailures(key);
      }
      throw err;
    }
    await clearFailures(key);
    return json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
