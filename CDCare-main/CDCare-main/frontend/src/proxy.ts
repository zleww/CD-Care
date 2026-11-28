import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  HOME_FOR_PORTAL,
  LOGIN_FOR_PORTAL,
  portalForPath,
} from '@/lib/routes';
import { portalOf } from '@/server/identity/actor';
import {
  secureCookieOptions,
  withSecureOptions,
} from '@/server/identity/cookies';
import { loadActor } from '@/server/identity/load-actor';

// Refreshes the Supabase session cookie and keeps each dashboard to its
// own portal. This is a routing guard only: every service still calls
// authorize(), and RLS backs both up.
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return new NextResponse('Server misconfigured', { status: 500 });
  }
  const prod = process.env.NODE_ENV === 'production';

  let response = NextResponse.next({ request });
  const client = createServerClient(url, anonKey, {
    cookieOptions: secureCookieOptions(prod),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        for (const { name, value } of toSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) {
          response.cookies.set(
            name, value, withSecureOptions(options, prod),
          );
        }
        for (const [k, v] of Object.entries(headers)) {
          response.headers.set(k, v);
        }
      },
    },
  });

  const required = portalForPath(request.nextUrl.pathname);
  if (!required) {
    // Public page: refresh the session only.
    await client.auth.getUser();
    return response;
  }

  const actor = await loadActor(client);
  if (actor.kind === 'anonymous') {
    const login = new URL(LOGIN_FOR_PORTAL[required], request.url);
    login.searchParams.set('next', request.nextUrl.pathname);
    return redirectKeepingCookies(login, response);
  }

  const portal = portalOf(actor);
  if (portal === required) return response;

  // Signed in, but this dashboard belongs to another portal.
  const target = portal === 'worker' || portal === 'ops'
    || portal === 'employer'
    ? HOME_FOR_PORTAL[portal]
    : LOGIN_FOR_PORTAL[required];
  return redirectKeepingCookies(new URL(target, request.url), response);
}

function redirectKeepingCookies(to: URL, from: NextResponse) {
  const res = NextResponse.redirect(to);
  for (const c of from.cookies.getAll()) res.cookies.set(c);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

// Must stay a plain literal: Next reads it at build time.
export const config = {
  matcher: ['/((?!api/|_next/|favicon.ico|.*\\.(?:png|jpg|svg|webp)$).*)'],
};
