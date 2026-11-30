import type { SupabaseClient } from '@supabase/supabase-js';
import type { OpsSessionView, ReviewerOption } from '@/lib/contracts/ops';
import { AppError } from '../http/errors';
import {
  type Actor,
  hasApplicantFileAccess,
  isOpsAdmin,
  opsRoles,
} from '../identity/actor';
import { authorize } from '../identity/authorize';
import { denyToError } from '../intake/application-access';

// The Ops console's own data: the signed-in staff member, and the
// reviewers an ops admin may assign (D-09: assignees hold
// ops_reviewer). Roles come from the actor, never from the browser.

function lookupFailed(): never {
  throw new AppError(500, 'internal', 'Lookup failed.');
}

export async function getOpsSession(
  client: SupabaseClient,
  actor: Actor,
): Promise<OpsSessionView> {
  const d = authorize(actor, 'queue.read');
  if (!d.allowed) throw denyToError(d);
  if (actor.kind !== 'user') {
    throw new AppError(401, 'unauthenticated', 'Sign in again.');
  }
  const { data, error } = await client
    .from('profiles')
    .select('display_name')
    .eq('id', actor.userId)
    .maybeSingle<{ display_name: string }>();
  if (error) lookupFailed();
  const roles = opsRoles(actor);
  return {
    userId: actor.userId,
    displayName: data?.display_name ?? '',
    isAdmin: isOpsAdmin(actor),
    isReviewer: roles.includes('ops_reviewer'),
    canRequestFileAccess: hasApplicantFileAccess(actor),
  };
}

type MemberRow = { user_id: string };
type ProfileRow = { id: string; display_name: string; status: string };

export async function listReviewers(
  client: SupabaseClient,
  actor: Actor,
): Promise<ReviewerOption[]> {
  const d = authorize(actor, 'staff.list');
  if (!d.allowed) throw denyToError(d);

  // RLS: ops admins read memberships and profiles.
  const members = await client
    .from('memberships')
    .select('user_id, organizations!inner ( kind, status )')
    .eq('role', 'ops_reviewer')
    .is('revoked_at', null)
    .eq('organizations.kind', 'cdcare_ops')
    .eq('organizations.status', 'active')
    .returns<MemberRow[]>();
  if (members.error) lookupFailed();
  const ids = [...new Set((members.data ?? []).map((m) => m.user_id))];
  if (ids.length === 0) return [];

  const profiles = await client
    .from('profiles')
    .select('id, display_name, status')
    .in('id', ids)
    .returns<ProfileRow[]>();
  if (profiles.error) lookupFailed();
  return (profiles.data ?? [])
    .filter((p) => p.status === 'active')
    .map((p) => ({ userId: p.id, displayName: p.display_name }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}
