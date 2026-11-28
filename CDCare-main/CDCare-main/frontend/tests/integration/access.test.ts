import { describe, expect, it } from 'vitest';
import { portalOf } from '@/server/identity/actor';
import { authorize } from '@/server/identity/authorize';
import { loadActor } from '@/server/identity/load-actor';
import { AppError } from '@/server/http/errors';
import {
  getApplication,
  loadApplicationFacts,
} from '@/server/intake/application-access';
import {
  anonClient,
  APP_A,
  EMAILS,
  serviceClient,
  signedIn,
} from './env';

// Real Supabase Auth sessions, real RLS, seeded data.

async function as(email: string) {
  const client = await signedIn(email);
  return { client, actor: await loadActor(client) };
}

async function statusOf(p: Promise<unknown>): Promise<number> {
  try {
    await p;
    return 200;
  } catch (e) {
    if (e instanceof AppError) return e.status;
    throw e;
  }
}

describe('denied: worker A application (negative first)', () => {
  it.each([
    ['another worker', EMAILS.workerB],
    ['an unrelated employer', EMAILS.employer],
    ['an unassigned reviewer', EMAILS.reviewerOther],
  ])('%s gets 404', async (_label, email) => {
    const { client, actor } = await as(email);
    expect(await statusOf(getApplication(client, actor, APP_A)))
      .toBe(404);
  });

  it.each([
    ['another worker', EMAILS.workerB],
    ['an unrelated employer', EMAILS.employer],
    ['an unassigned reviewer', EMAILS.reviewerOther],
  ])('%s is denied by authorize() even if RLS let rows through',
    async (_label, email) => {
      const { actor } = await as(email);
      const { facts } = await loadApplicationFacts(serviceClient(), APP_A);
      for (const action of [
        'application.read',
        'checklist.read',
        'credentials.decide',
        'review.read_internal_note',
      ] as const) {
        expect(authorize(actor, action, facts))
          .toMatchObject({ allowed: false, status: 404 });
      }
    });

  it('an anonymous caller gets 401', async () => {
    const client = anonClient();
    const actor = await loadActor(client);
    expect(actor.kind).toBe('anonymous');
    expect(await statusOf(getApplication(client, actor, APP_A)))
      .toBe(401);
  });

  it('a malformed id is a 404, not a 500', async () => {
    const { client, actor } = await as(EMAILS.workerA);
    expect(await statusOf(getApplication(client, actor, 'nope')))
      .toBe(404);
  });

  it('RLS hides the case tables from other workers', async () => {
    const { client } = await as(EMAILS.workerB);
    const cases = await client.from('review_cases').select('id');
    const decisions = await client.from('review_decisions')
      .select('internal_note');
    expect(cases.data).toEqual([]);
    expect(decisions.data).toEqual([]);
  });
});

describe('allowed', () => {
  it.each([
    ['owner worker', EMAILS.workerA],
    ['assigned reviewer', EMAILS.reviewerAssigned],
    ['ops admin', EMAILS.admin],
  ])('%s reads worker A application', async (_label, email) => {
    const { client, actor } = await as(email);
    const app = await getApplication(client, actor, APP_A);
    expect(app.id).toBe(APP_A);
    expect(app).not.toHaveProperty('internalNote');
  });

  it('the assigned reviewer sees the live assignment', async () => {
    const { client, actor } = await as(EMAILS.reviewerAssigned);
    const { facts } = await loadApplicationFacts(client, APP_A);
    expect(actor.kind === 'user' && facts.assignedReviewerId)
      .toBe(actor.kind === 'user' ? actor.userId : false);
    expect(authorize(actor, 'review.read_internal_note', facts))
      .toEqual({ allowed: true });
  });
});

describe('roles come from memberships', () => {
  it.each([
    [EMAILS.workerA, 'worker'],
    [EMAILS.reviewerAssigned, 'ops'],
    [EMAILS.admin, 'ops'],
    [EMAILS.employer, 'employer'],
  ])('%s -> %s portal', async (email, portal) => {
    const { actor } = await as(email);
    expect(portalOf(actor)).toBe(portal);
  });
});
