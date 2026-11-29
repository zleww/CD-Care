// Who is calling. Built from the verified Supabase session plus the
// caller's own memberships. Roles never come from user metadata.

export type StaffRole =
  | 'employer_member'
  | 'employer_admin'
  | 'ops_reviewer'
  | 'ops_admin'
  | 'school_coordinator'
  | 'translator';

export type OrgKind = 'cdcare_ops' | 'employer' | 'school' | 'translator';
export type OrgStatus = 'pending' | 'active' | 'suspended';

export type Membership = {
  orgId: string;
  orgKind: OrgKind;
  orgStatus: OrgStatus;
  role: StaffRole;
  canAccessApplicantFiles: boolean;
};

export type AnonymousActor = { kind: 'anonymous' };

export type UserActor = {
  kind: 'user';
  userId: string;
  // false when the profile is suspended: every action is denied.
  active: boolean;
  // Unrevoked memberships only.
  memberships: Membership[];
};

export type Actor = AnonymousActor | UserActor;

export const ANONYMOUS: AnonymousActor = { kind: 'anonymous' };

// Which portal a user belongs to. A user with any staff membership is
// never treated as a worker, even while their organisation is pending.
export type Portal =
  | 'worker'
  | 'ops'
  | 'employer'
  | 'employer_pending'
  | 'none';

function activeIn(m: Membership, kind: OrgKind): boolean {
  return m.orgKind === kind && m.orgStatus === 'active';
}

export function opsRoles(actor: Actor): StaffRole[] {
  if (actor.kind !== 'user' || !actor.active) return [];
  return actor.memberships
    .filter((m) => activeIn(m, 'cdcare_ops'))
    .map((m) => m.role);
}

export function isOpsAdmin(actor: Actor): boolean {
  return opsRoles(actor).includes('ops_admin');
}

export function isOpsStaff(actor: Actor): boolean {
  const roles = opsRoles(actor);
  return roles.includes('ops_admin') || roles.includes('ops_reviewer');
}

export function hasApplicantFileAccess(actor: Actor): boolean {
  if (actor.kind !== 'user' || !actor.active) return false;
  return actor.memberships.some(
    (m) =>
      activeIn(m, 'cdcare_ops') &&
      m.role === 'ops_admin' &&
      m.canAccessApplicantFiles,
  );
}

export function portalOf(actor: Actor): Portal {
  if (actor.kind !== 'user' || !actor.active) return 'none';
  if (actor.memberships.length === 0) return 'worker';
  if (isOpsStaff(actor)) return 'ops';
  const employer = actor.memberships.filter(
    (m) => m.orgKind === 'employer',
  );
  if (employer.some((m) => m.orgStatus === 'active')) return 'employer';
  if (employer.some((m) => m.orgStatus === 'pending')) {
    return 'employer_pending';
  }
  return 'none';
}
