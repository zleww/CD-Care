import type { NextRequest } from 'next/server';
import { passwordResetRequest } from '@/lib/contracts/auth';
import { RESET_PASSWORD } from '@/lib/routes';
import { AppError } from '@/server/http/errors';
import {
  assertSameOrigin,
  clientIp,
  errorResponse,
  json,
  parseJson,
} from '@/server/http/respond';
import { requestPasswordReset } from '@/server/identity/auth-service';
import { AUTH_RULES, authLimiter } from '@/server/identity/rate-limit';
import { createUserClient } from '@/server/identity/supabase';

// Step 1 of OD-20: email a reset link. Same 202 for known and unknown
// emails.
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, passwordResetRequest);
    const ip = clientIp(request);
    const wait = Math.max(
      authLimiter.hit(`reset:ip:${ip}`, AUTH_RULES.resetPerIp),
      authLimiter.hit(
        `reset:ip-acct:${ip}:${input.email}`,
        AUTH_RULES.resetPerIpAccount,
      ),
    );
    if (wait > 0) {
      throw new AppError(429, 'rate_limited',
        'Too many reset emails. Try again later.', undefined, wait);
    }
    const next = `${RESET_PASSWORD}?portal=${input.portal}`;
    const callback = new URL('/auth/callback', request.nextUrl.origin);
    callback.searchParams.set('next', next);

    const client = await createUserClient();
    await requestPasswordReset(client, input.email, callback.toString());
    return json({ status: 'email_sent' }, 202);
  } catch (err) {
    return errorResponse(err);
  }
}
