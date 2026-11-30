import { beforeAll, describe, expect, it } from 'vitest';
import { loadActor } from '@/server/identity/load-actor';
import {
  listFileGrants,
  listOpenReconsiderations,
  listStaff,
} from '@/server/reviews/admin-views';
import { EMAILS, signedIn } from './env';

// Admin area lists against local Supabase with the seeded users: the
// ops admin reads them, everyone else is refused by the service, and
// RLS hides other people's grants from a reviewer's own client.

const ADMIN = '00000000-0000-4000-a000-0000000000ad';
const REVIEWER = '00000000-0000-4000-a000-0000000000c1';

async function as(email: string) {
  const client = await signedIn(email);
  return { client, actor: await loadActor(client) };
}

type Session = Awaited<ReturnType<typeof as>>;

describe('admin area', () => {
  let admin: Session;
  let rev: Session;
  let worker: Session;

  beforeAll(async () => {
    [admin, rev, worker] = await Promise.all([
      as(EMAILS.admin), as(EMAILS.reviewerAssigned), as(EMAILS.workerA),
    ]);
  });

  it('lists ops staff with their roles', async () => {
    const staff = await listStaff(admin.client, admin.actor);
    expect(staff.find((s) => s.userId === ADMIN)?.roles)
      .toContain('ops_admin');
    expect(staff.find((s) => s.userId === REVIEWER)?.roles)
      .toEqual(['ops_reviewer']);
    expect(staff.every((s) => s.displayName.length > 0)).toBe(true);
  });

  it('lists file grants and open reconsiderations', async () => {
    const grants = await listFileGrants(admin.client, admin.actor);
    for (const g of grants) {
      expect(g.publicRef).toMatch(/^CD-/);
      expect(['active', 'expired', 'revoked']).toContain(g.state);
    }
    const open = await listOpenReconsiderations(admin.client,
      admin.actor);
    for (const r of open) expect(r.publicRef).toMatch(/^CD-/);
  });

  it('refuses reviewers and workers', async () => {
    for (const s of [rev, worker]) {
      for (const load of [listStaff, listFileGrants,
        listOpenReconsiderations]) {
        await expect(load(s.client, s.actor))
          .rejects.toMatchObject({ status: 403 });
      }
    }
  });

  it('RLS shows a reviewer no one else\'s grants', async () => {
    const { data, error } = await rev.client
      .from('file_access_grants').select('grantee_id');
    expect(error).toBeNull();
    expect((data ?? []).every((g) => g.grantee_id === REVIEWER))
      .toBe(true);
  });
});
