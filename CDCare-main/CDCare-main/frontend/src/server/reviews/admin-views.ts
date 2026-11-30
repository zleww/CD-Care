import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  FileGrantView,
  OpenReconsiderationView,
  StaffMemberView,
  StaffRole,
} from '@/lib/contracts/admin';
import { AppError } from '../http/errors';
import type { Actor } from '../identity/actor';
import { authorize } from '../identity/authorize';
import { denyToError } from '../intake/application-access';

// Read-only views for the ops admin area. Each call checks the ops
// admin role first; RLS (is_ops_admin) is the backstop. Lists are
// capped and carry no documents, file links or worker messages.

const LIST_LIMIT = 100;

function lookupFailed(): never {
  throw new AppError(500, 'internal', 'Lookup failed.');
}

function requireAdmin(actor: Actor, action: 'staff.list' | 'audit.read') {
  const d = authorize(actor, action);
  if (!d.allowed) throw denyToError(d);
}

type ProfileRow = { id: string; display_name: string; status: string };

async function loadNames(
  client: SupabaseClient,
  ids: string[],
): Promise<Map<string, ProfileRow>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await client
    .from('profiles')
    .select('id, display_name, status')
    .in('id', ids)
    .returns<ProfileRow[]>();
  if (error) lookupFailed();
  return new Map((data ?? []).map((p) => [p.id, p]));
}

// Staff -----------------------------------------------------------------

export type StaffMemberRow = {
  user_id: string;
  role: string;
  can_access_applicant_files: boolean;
};

// One entry per person, admins first, then by name. Pure, for tests.
export function toStaffList(
  members: StaffMemberRow[],
  profiles: Map<string, ProfileRow>,
): StaffMemberView[] {
  const byUser = new Map<string, StaffMemberView>();
  for (const m of members) {
    if (m.role !== 'ops_admin' && m.role !== 'ops_reviewer') continue;
    const p = profiles.get(m.user_id);
    const entry = byUser.get(m.user_id) ?? {
      userId: m.user_id,
      displayName: p?.display_name || 'Unnamed',
      status: p?.status === 'suspended' ? 'suspended' : 'active',
      roles: [] as StaffRole[],
      canRequestFileAccess: false,
    };
    if (!entry.roles.includes(m.role)) entry.roles.push(m.role);
    if (m.role === 'ops_admin' && m.can_access_applicant_files) {
      entry.canRequestFileAccess = true;
    }
    byUser.set(m.user_id, entry);
  }
  const rank = (s: StaffMemberView) =>
    s.roles.includes('ops_admin') ? 0 : 1;
  return [...byUser.values()]
    .map((s) => ({ ...s, roles: [...s.roles].sort() }))
    .sort((a, b) => rank(a) - rank(b)
      || a.displayName.localeCompare(b.displayName));
}

export async function listStaff(
  client: SupabaseClient,
  actor: Actor,
): Promise<StaffMemberView[]> {
  requireAdmin(actor, 'staff.list');
  const { data, error } = await client
    .from('memberships')
    .select('user_id, role, can_access_applicant_files, '
      + 'organizations!inner ( kind, status )')
    .in('role', ['ops_admin', 'ops_reviewer'])
    .is('revoked_at', null)
    .eq('organizations.kind', 'cdcare_ops')
    .eq('organizations.status', 'active')
    .returns<StaffMemberRow[]>();
  if (error) lookupFailed();
  const rows = data ?? [];
  const names = await loadNames(client, [
    ...new Set(rows.map((r) => r.user_id)),
  ]);
  return toStaffList(rows, names);
}

// File access grants (OD-32) --------------------------------------------

export function grantState(
  g: { expires_at: string; revoked_at: string | null },
  now: Date,
): FileGrantView['state'] {
  if (g.revoked_at) return 'revoked';
  return new Date(g.expires_at) > now ? 'active' : 'expired';
}

type GrantRow = {
  id: string;
  application_id: string;
  grantee_id: string;
  reason: string;
  granted_at: string;
  expires_at: string;
  revoked_at: string | null;
  applications: { public_ref: string } | null;
};

// Newest first: who opened which case's files, why, and until when.
export async function listFileGrants(
  client: SupabaseClient,
  actor: Actor,
  now = new Date(),
): Promise<FileGrantView[]> {
  requireAdmin(actor, 'audit.read');
  const { data, error } = await client
    .from('file_access_grants')
    .select('id, application_id, grantee_id, reason, granted_at, '
      + 'expires_at, revoked_at, applications!inner ( public_ref )')
    .order('granted_at', { ascending: false })
    .limit(LIST_LIMIT)
    .returns<GrantRow[]>();
  if (error) lookupFailed();
  const rows = data ?? [];
  const names = await loadNames(client, [
    ...new Set(rows.map((r) => r.grantee_id)),
  ]);
  return rows.map((g) => ({
    id: g.id,
    applicationId: g.application_id,
    publicRef: g.applications?.public_ref ?? '',
    granteeName: names.get(g.grantee_id)?.display_name || 'Unnamed',
    reason: g.reason,
    grantedAt: g.granted_at,
    expiresAt: g.expires_at,
    state: grantState(g, now),
  }));
}

// Open reconsideration requests (OD-29) ----------------------------------

type RequestRow = {
  id: string;
  application_id: string;
  requested_at: string;
  applications: { public_ref: string } | null;
};

// Oldest first, so the longest wait is on top. The worker's message
// and the decision are read on the case page, not here.
export async function listOpenReconsiderations(
  client: SupabaseClient,
  actor: Actor,
): Promise<OpenReconsiderationView[]> {
  requireAdmin(actor, 'audit.read');
  const { data, error } = await client
    .from('reconsideration_requests')
    .select('id, application_id, requested_at, '
      + 'applications!inner ( public_ref )')
    .eq('status', 'open')
    .order('requested_at', { ascending: true })
    .limit(LIST_LIMIT)
    .returns<RequestRow[]>();
  if (error) lookupFailed();
  return (data ?? []).map((r) => ({
    id: r.id,
    applicationId: r.application_id,
    publicRef: r.applications?.public_ref ?? '',
    requestedAt: r.requested_at,
  }));
}
