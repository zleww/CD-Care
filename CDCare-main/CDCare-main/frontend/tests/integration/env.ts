import { existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

// Integration tests run against local Supabase (`npx supabase start`)
// and, for HTTP tests, a running app. Values come from .env.local.
if (existsSync('.env.local')) process.loadEnvFile('.env.local');

export function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set (see supabase/README.md)`);
  return v;
}

export const SUPABASE_URL = need('NEXT_PUBLIC_SUPABASE_URL');
export const ANON_KEY = need('NEXT_PUBLIC_SUPABASE_ANON_KEY');

export const PASSWORD = 'password123';

export const EMAILS = {
  workerA: 'worker.a@example.test',
  workerB: 'worker.b@example.test',
  reviewerAssigned: 'reviewer.assigned@example.test',
  reviewerOther: 'reviewer.other@example.test',
  admin: 'admin@example.test',
  employer: 'employer@example.test',
} as const;

export const APP_A = '00000000-0000-4000-d000-00000000000a';

export function anonClient() {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function signedIn(email: string) {
  const client = anonClient();
  const { error } = await client.auth.signInWithPassword({
    email,
    password: PASSWORD,
  });
  if (error) throw new Error(`sign-in failed for ${email}`);
  return client;
}

// Test-only: reads facts while bypassing RLS, to prove authorize()
// denies on its own.
export function serviceClient() {
  return createClient(SUPABASE_URL, need('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
