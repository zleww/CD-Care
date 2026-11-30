import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { portalForPath, safeNextPath } from '@/lib/routes';
import type { Actor } from '@/server/identity/actor';
import {
  grantState,
  listFileGrants,
  listOpenReconsiderations,
  listStaff,
  toStaffList,
} from '@/server/reviews/admin-views';
import { actors } from './fixtures';

// Admin area rules without a database: who may load each list, how
// the staff list is grouped, and how grants are labelled.

// Any query would throw: the role check must come first.
const noDb = new Proxy({}, {
  get() {
    throw new Error('database touched');
  },
}) as SupabaseClient;

describe('admin area access', () => {
  it('belongs to the ops portal for routing', () => {
    expect(portalForPath('/dashboard/admin')).toBe('ops');
    expect(portalForPath('/dashboard/admin/staff/')).toBe('ops');
    expect(portalForPath('/dashboard/administrator')).toBeNull();
  });

  it('refuses every list to non-admins before any query', async () => {
    const anonymous: Actor = { kind: 'anonymous' };
    for (const a of [actors.reviewerAssigned, actors.workerA,
      actors.employer, anonymous]) {
      for (const load of [listStaff, listFileGrants,
        listOpenReconsiderations]) {
        await expect(load(noDb, a)).rejects.toMatchObject({
          status: a.kind === 'anonymous' ? 401 : 403,
        });
      }
    }
  });
});

describe('staff list', () => {
  const names = new Map([
    ['u1', { id: 'u1', display_name: 'Bea', status: 'active' }],
    ['u2', { id: 'u2', display_name: 'Ana', status: 'suspended' }],
  ]);

  it('groups roles per person and lists admins first', () => {
    const list = toStaffList([
      { user_id: 'u2', role: 'ops_reviewer',
        can_access_applicant_files: false },
      { user_id: 'u1', role: 'ops_reviewer',
        can_access_applicant_files: false },
      { user_id: 'u1', role: 'ops_admin',
        can_access_applicant_files: true },
      { user_id: 'u3', role: 'employer_admin',
        can_access_applicant_files: false },
    ], names);
    expect(list).toEqual([
      { userId: 'u1', displayName: 'Bea', status: 'active',
        roles: ['ops_admin', 'ops_reviewer'], canRequestFileAccess: true },
      { userId: 'u2', displayName: 'Ana', status: 'suspended',
        roles: ['ops_reviewer'], canRequestFileAccess: false },
    ]);
  });
});

describe('file access grants', () => {
  const now = new Date('2026-12-01T01:00:00Z');
  it('labels grants active, expired or revoked', () => {
    expect(grantState({ expires_at: '2026-12-01T01:30:00Z',
      revoked_at: null }, now)).toBe('active');
    expect(grantState({ expires_at: '2026-12-01T00:30:00Z',
      revoked_at: null }, now)).toBe('expired');
    expect(grantState({ expires_at: '2026-12-01T01:30:00Z',
      revoked_at: '2026-12-01T00:45:00Z' }, now)).toBe('revoked');
  });
});

describe('sign-in redirect target', () => {
  it('refuses paths a browser could turn into another site', () => {
    for (const bad of ['//evil.example', '/\t/evil.example',
      '/\n/evil.example', '/\\evil.example', 'https://evil.example']) {
      expect(safeNextPath(bad, '/x')).toBe('/x');
    }
    expect(safeNextPath('/dashboard/admin/staff', '/x'))
      .toBe('/dashboard/admin/staff');
  });
});
