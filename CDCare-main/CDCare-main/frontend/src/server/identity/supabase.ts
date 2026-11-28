import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { serverEnv } from '../env';
import { secureCookieOptions, withSecureOptions } from './cookies';

// User-scoped client for Server Components and Route Handlers. Every
// query runs as the signed-in user, so RLS applies.
export async function createUserClient() {
  const env = serverEnv();
  const prod = env.NODE_ENV === 'production';
  const store = await cookies();

  return createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookieOptions: secureCookieOptions(prod),
      cookies: {
        getAll: () => store.getAll(),
        setAll: (toSet) => {
          try {
            for (const { name, value, options } of toSet) {
              store.set(name, value, withSecureOptions(options, prod));
            }
          } catch {
            // Server Components cannot set cookies. The proxy
            // refreshes the session, so this is safe to ignore there.
          }
        },
      },
    },
  );
}

export type UserClient = Awaited<ReturnType<typeof createUserClient>>;
