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

// Accepts the current privacy notice, Terms and consent (D-11) as
// the signed-in worker.
export async function consentAs(
  client: ReturnType<typeof anonClient>,
) {
  const { data, error } = await client.from('legal_documents')
    .select('kind, version').eq('is_current', true);
  if (error || !data) throw new Error('could not read legal documents');
  const v = (k: string) => data.find((d) => d.kind === k)?.version;
  const res = await client.rpc('consent_accept', {
    p_privacy_notice: v('privacy_notice'),
    p_terms: v('terms'),
    p_processing: v('processing_consent'),
  });
  if (res.error) throw new Error('could not record consent');
}

// A new confirmed worker who has already consented, as most tests
// need. Same answer shape as auth.admin.createUser.
export async function createWorker(input: {
  email: string; password: string; email_confirm: true;
}) {
  const res = await serviceClient().auth.admin.createUser(input);
  if (res.error) return res;
  const client = anonClient();
  const signedIn = await client.auth.signInWithPassword({
    email: input.email, password: input.password,
  });
  if (signedIn.error) throw new Error('could not sign in new worker');
  await consentAs(client);
  await client.auth.signOut({ scope: 'local' });
  return res;
}
