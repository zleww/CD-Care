import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ANONYMOUS,
  type Actor,
  type Membership,
  type OrgKind,
  type OrgStatus,
  type StaffRole,
} from './actor';

type MembershipRow = {
  org_id: string;
  role: StaffRole;
  can_access_applicant_files: boolean;
  organizations: { kind: OrgKind; status: OrgStatus } | null;
};

// Builds the actor from a client that carries the caller's session.
// getUser() asks the Auth server, so a forged or revoked cookie never
// yields an actor. Membership rows are read through RLS (own rows).
export async function loadActor(client: SupabaseClient): Promise<Actor> {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return ANONYMOUS;
  const userId = data.user.id;

  const [profile, memberships] = await Promise.all([
    client.from('profiles').select('status').eq('id', userId)
      .maybeSingle(),
    client.from('memberships')
      .select(
        'org_id, role, can_access_applicant_files, '
          + 'organizations ( kind, status )',
      )
      .eq('user_id', userId)
      .is('revoked_at', null)
      .returns<MembershipRow[]>(),
  ]);

  // Fail closed: if we cannot read roles, treat the caller as inactive.
  if (profile.error || memberships.error || !profile.data) {
    return { kind: 'user', userId, active: false, memberships: [] };
  }

  const rows: Membership[] = (memberships.data ?? [])
    .filter((r) => r.organizations !== null)
    .map((r) => ({
      orgId: r.org_id,
      orgKind: r.organizations!.kind,
      orgStatus: r.organizations!.status,
      role: r.role,
      canAccessApplicantFiles: r.can_access_applicant_files,
    }));

  return {
    kind: 'user',
    userId,
    active: profile.data.status === 'active',
    memberships: rows,
  };
}
