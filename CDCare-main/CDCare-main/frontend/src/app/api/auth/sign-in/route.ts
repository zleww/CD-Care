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
import { createUserClient } from '@/server/identity/supabase';

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, signInRequest);
    const ip = clientIp(request);
    const wait = Math.max(
      authLimiter.hit(`sign-in:ip:${ip}`, AUTH_RULES.signInPerIp),
      authLimiter.hit(
        `sign-in:ip-acct:${ip}:${input.email}`,
        AUTH_RULES.signInPerIpAccount,
      ),
    );
    if (wait > 0) {
      throw new AppError(429, 'rate_limited',
        'Too many attempts. Try again in a few minutes.',
        undefined, wait);
    }
    const client = await createUserClient();
    const result: SignInResponse = await signIn(client, input);
    return json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
