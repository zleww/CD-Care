import type { SupabaseClient } from '@supabase/supabase-js';
import type { SignInPortal } from '@/lib/contracts/auth';
import { HOME_FOR_PORTAL } from '@/lib/routes';
import { AppError } from '../http/errors';
import { portalOf } from './actor';
import { loadActor } from './load-actor';

// Sign-in, sign-up and sign-out. The client passed in carries the
// request's cookies, so a successful sign-in sets HttpOnly cookies.

export async function signIn(
  client: SupabaseClient,
  input: { email: string; password: string; portal: SignInPortal },
): Promise<{ redirectTo: string }> {
  const { error } = await client.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });
  if (error) {
    if (error.code === 'email_not_confirmed') {
      throw new AppError(403, 'email_not_confirmed',
        'Confirm your email first. Check your inbox for the link.');
    }
    if (error.status === 429) {
      throw new AppError(429, 'rate_limited',
        'Too many attempts. Try again in a few minutes.');
    }
    // Same answer for unknown email and wrong password.
    throw new AppError(401, 'invalid_credentials',
      'Email or password is incorrect.');
  }

  const actor = await loadActor(client);
  const portal = portalOf(actor);

  if (portal === input.portal) {
    return { redirectTo: HOME_FOR_PORTAL[portal] };
  }

  // Signed in to the wrong door: drop the session again. The caller
  // proved the password, so naming the problem leaks nothing.
  await client.auth.signOut({ scope: 'local' });
  if (portal === 'employer_pending' && input.portal === 'employer') {
    throw new AppError(403, 'organization_pending',
      'Your organisation is waiting for CD Care approval.');
  }
  throw new AppError(403, 'wrong_portal',
    'This account cannot sign in here. Use the matching portal.');
}

export async function signUpWorker(
  client: SupabaseClient,
  input: { email: string; password: string; displayName: string },
  callbackUrl: string,
): Promise<void> {
  const { error } = await client.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: callbackUrl,
      // Display only. Roles never come from user metadata.
      data: { display_name: input.displayName },
    },
  });
  if (!error) return;
  if (error.status === 429) {
    throw new AppError(429, 'rate_limited',
      'Too many sign-ups. Try again later.');
  }
  if (error.code === 'weak_password') {
    throw new AppError(400, 'validation_error',
      'Password is too weak.', { password: [error.message] });
  }
  // An existing email gets the same answer as a new one (Supabase
  // returns a fake user), so other errors are real failures.
  throw new AppError(502, 'internal',
    'Sign-up is unavailable. Try again later.');
}

export async function signOut(client: SupabaseClient): Promise<void> {
  // This device only (D-10): revokes this session's refresh token;
  // cookies are cleared through setAll. Other devices stay signed in.
  await client.auth.signOut({ scope: 'local' });
}
