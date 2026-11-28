import type { CookieOptions } from '@supabase/ssr';

// Auth cookies are never readable from page scripts. All sign-in work
// happens on the server, so no browser Supabase client is needed.
export function secureCookieOptions(
  isProduction: boolean,
): CookieOptions {
  return {
    path: '/',
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
  };
}

export function withSecureOptions(
  options: CookieOptions,
  isProduction: boolean,
): CookieOptions {
  return { ...options, ...secureCookieOptions(isProduction) };
}
