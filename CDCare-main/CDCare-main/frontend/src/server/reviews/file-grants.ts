import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '../http/errors';
import { type Actor, isOpsAdmin } from '../identity/actor';

// The caller's live escalation grant for an application (OD-32), read
// with the caller's own client: RLS shows a user only their own grants
// (ops admins see all, so filter by grantee). The database function
// review_file_access() checks the grant again, including that its case
// is still open.
export async function activeGrantUntil(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
): Promise<string | null> {
  if (actor.kind !== 'user' || !isOpsAdmin(actor)) return null;
  const { data, error } = await client
    .from('file_access_grants')
    .select('expires_at, review_cases!inner ( status )')
    .eq('application_id', appId)
    .eq('grantee_id', actor.userId)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .neq('review_cases.status', 'closed')
    .order('expires_at', { ascending: false })
    .limit(1)
    .returns<{ expires_at: string }[]>();
  if (error) throw new AppError(500, 'internal', 'Lookup failed.');
  return data?.[0]?.expires_at ?? null;
}
