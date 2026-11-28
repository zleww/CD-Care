import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { LOGIN, safeNextPath } from '@/lib/routes';
import { createUserClient } from '@/server/identity/supabase';

const OTP_TYPES: EmailOtpType[] = [
  'signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email',
];

// Target of the confirmation and invite emails. Exchanges the one-time
// code for a session cookie, then sends the user on.
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNextPath(url.searchParams.get('next'), LOGIN);
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;

  const client = await createUserClient();
  let ok = false;
  if (code) {
    ok = !(await client.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type && OTP_TYPES.includes(type)) {
    ok = !(await client.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    })).error;
  }

  const target = new URL(ok ? next : LOGIN, url.origin);
  if (!ok) target.searchParams.set('error', 'link_invalid');
  return NextResponse.redirect(target);
}
