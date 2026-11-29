import type { NextRequest } from 'next/server';
import {
  workerSignUpRequest,
  type SignUpResponse,
} from '@/lib/contracts/auth';
import { WORKER_PROFILE_SETUP } from '@/lib/routes';
import { AppError } from '@/server/http/errors';
import {
  assertSameOrigin,
  clientIp,
  errorResponse,
  json,
  parseJson,
} from '@/server/http/respond';
import { signUpWorker } from '@/server/identity/auth-service';
import { AUTH_RULES, authLimiter } from '@/server/identity/rate-limit';
import { createUserClient } from '@/server/identity/supabase';

// Worker self sign-up only. Ops staff are invited; employer sign-up
// waits on OD-12.
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, workerSignUpRequest);
    const wait = authLimiter.hit(
      `sign-up:ip:${clientIp(request)}`,
      AUTH_RULES.signUpPerIp,
    );
    if (wait > 0) {
      throw new AppError(429, 'rate_limited',
        'Too many sign-ups. Try again later.', undefined, wait);
    }
    const callback = new URL('/auth/callback', request.nextUrl.origin);
    callback.searchParams.set('next', WORKER_PROFILE_SETUP);

    const client = await createUserClient();
    await signUpWorker(client, input, callback.toString());
    const body: SignUpResponse = { status: 'confirmation_sent' };
    return json(body, 202);
  } catch (err) {
    return errorResponse(err);
  }
}
