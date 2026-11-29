import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '@/server/http/errors';
import { loadActor } from '@/server/identity/load-actor';
import {
  assignIntake,
  createApplication,
  decideIntake,
  getIntake,
  listMyApplications,
  saveDraft,
  startIntakeReview,
  submitIntake,
  withdrawApplication,
} from '@/server/intake/intake-service';
import { saveWorkerProfile } from '@/server/intake/worker-profile';
import { listIntakeQueue } from '@/server/reviews/intake-queue';
import {
  anonClient,
  EMAILS,
  serviceClient,
  signedIn,
} from './env';

// Stage 0 end to end against local Supabase: real sessions, RLS and
// the workflow functions. Each run signs up fresh synthetic workers, so
// it can be repeated without a db reset.

const REVIEWER = '00000000-0000-4000-a000-0000000000c1';
const REASON = 'Your ID photo is blurred. Upload a clearer one.';
const NOTE = 'SYNTHETIC note: glare on the photo.';

// Test users need a password that meets the sign-up policy.
const NEW_PASSWORD = 'Synthetic-Pass-2026';

async function as(email: string) {
  const client = email.startsWith('intake.')
    ? await signedInNew(email)
    : await signedIn(email);
  return { client, actor: await loadActor(client) };
}

async function signedInNew(email: string) {
  const client = anonClient();
  const { error } = await client.auth.signInWithPassword({
    email, password: NEW_PASSWORD,
  });
  if (error) throw new Error('sign-in failed for a test user');
  return client;
}

type Session = Awaited<ReturnType<typeof as>>;

async function newWorker(tag: string): Promise<Session> {
  const email = `intake.${tag}.${randomUUID().slice(0, 8)}@example.test`;
  const { error } = await serviceClient().auth.admin.createUser({
    email, password: NEW_PASSWORD, email_confirm: true,
  });
  if (error) throw new Error('could not create test user');
  const s = await as(email);
  await saveWorkerProfile(s.client, s.actor, {
    firstName: 'Synthetic', middleName: null, lastName: tag,
    dateOfBirth: '1990-01-01', nationality: 'PH', addressText: null,
  });
  return s;
}

async function startNurseDe(s: Session) {
  return createApplication(s.client, s.actor, {
    profession: 'nurse', destination: 'DE', source: 'direct',
  });
}

async function statusOf(p: Promise<unknown>) {
  try {
    await p;
    return { status: 200, details: undefined as unknown };
  } catch (e) {
    if (e instanceof AppError) {
      return { status: e.status, details: e.details };
    }
    throw e;
  }
}

// Stands in for the session 5 upload: a current, uploaded ID file.
async function fakeIdUpload(appId: string, workerId: string) {
  const db = serviceClient();
  const { data: req } = await db.from('application_requirements')
    .select('id').eq('application_id', appId).eq('stage', 'intake')
    .single();
  const credId = randomUUID();
  const fileId = randomUUID();
  await db.from('credentials').insert({
    id: credId, application_requirement_id: req!.id,
    application_id: appId, worker_id: workerId,
  }).throwOnError();
  await db.from('credential_files').insert({
    id: fileId, credential_id: credId, version_no: 1,
    storage_path: `${workerId}/${credId}/${fileId}`,
    original_name: 'id.pdf', mime: 'application/pdf',
    size_bytes: 1000, upload_state: 'uploaded', scan_state: 'pending',
    uploaded_by: workerId, idempotency_key: `test-${fileId}`,
    completed_at: new Date().toISOString(),
  }).throwOnError();
  await db.from('credentials').update({ current_file_id: fileId })
    .eq('id', credId).throwOnError();
}

async function count(table: string, column: string, value: string) {
  const { count: n } = await serviceClient().from(table)
    .select('*', { count: 'exact', head: true }).eq(column, value);
  return n ?? 0;
}

function userId(s: Session) {
  if (s.actor.kind !== 'user') throw new Error('not signed in');
  return s.actor.userId;
}

describe('intake: denials first', () => {
  let owner: Session;
  let appId: string;

  beforeAll(async () => {
    owner = await newWorker('deny');
    appId = (await startNurseDe(owner)).id;
  });

  it.each([
    ['another worker', EMAILS.workerB],
    ['an unrelated employer', EMAILS.employer],
    ['an unassigned reviewer', EMAILS.reviewerOther],
  ])('%s gets 404 on read, save, submit and decide',
    async (_l, email) => {
      const { client, actor } = await as(email);
      expect((await statusOf(getIntake(client, actor, appId))).status)
        .toBe(404);
      expect((await statusOf(saveDraft(client, actor, appId, {
        expectedVersion: 1, answers: { yearsExperience: 1 },
      }))).status).toBe(404);
      expect((await statusOf(submitIntake(
        client, actor, appId, 1, `k-${randomUUID()}`,
      ))).status).toBe(404);
      expect((await statusOf(decideIntake(client, actor, appId, {
        expectedVersion: 1, decision: 'approve',
      }, `k-${randomUUID()}`))).status).toBe(404);
    });

  it('another worker cannot reach the workflow function directly',
    async () => {
      const { client } = await as(EMAILS.workerB);
      const res = await client.rpc('intake_save_draft', {
        p_app_id: appId, p_expected_version: 1,
        p_answers: { years_experience: 9 },
      });
      expect(res.error?.code).toBe('CD404');
    });

  it('staff cannot create applications', async () => {
    const { client, actor } = await as(EMAILS.admin);
    expect((await statusOf(createApplication(client, actor, {
      profession: 'nurse', destination: 'DE', source: 'direct',
    }))).status).toBe(403);
  });

  it('a second live application for the same pathway is a 409',
    async () => {
      const r = await statusOf(startNurseDe(owner));
      expect(r.status).toBe(409);
      expect(r.details).toMatchObject({
        reason: 'application_exists', applicationId: appId,
      });
    });

  it('an unpublished pathway is a 409', async () => {
    const r = await statusOf(createApplication(owner.client,
      owner.actor, {
        profession: 'caregiver', destination: 'JP', source: 'direct',
      }));
    expect(r.status).toBe(409);
    expect(r.details).toMatchObject({
      reason: 'no_published_requirements',
    });
  });

  it('submit without the ID document is a 409 naming it', async () => {
    const r = await statusOf(submitIntake(owner.client, owner.actor,
      appId, 1, `k-${randomUUID()}`));
    expect(r.status).toBe(409);
    expect(r.details).toMatchObject({
      reason: 'missing_required_items', documentTypes: ['ph_gov_id'],
    });
  });

  it('a stale version is a 409 with the current version', async () => {
    const r = await statusOf(saveDraft(owner.client, owner.actor, appId,
      { expectedVersion: 99, answers: { yearsExperience: 2 } }));
    expect(r.status).toBe(409);
    expect(r.details).toMatchObject({
      reason: 'version_mismatch', currentVersion: 1,
    });
  });

  it('an unassigned reviewer cannot start the review', async () => {
    await fakeIdUpload(appId, userId(owner));
    await submitIntake(owner.client, owner.actor, appId, 1,
      `k-${randomUUID()}`);
    const { client, actor } = await as(EMAILS.reviewerOther);
    expect((await statusOf(startIntakeReview(client, actor, appId, 2)))
      .status).toBe(404);
    const queue = await listIntakeQueue(client, actor);
    expect(queue.map((q) => q.applicationId)).not.toContain(appId);
  });
});

describe('intake: save, resume, submit, request info, approve', () => {
  let worker: Session;
  let appId: string;
  let version = 1;
  const submitKey = `submit-${randomUUID()}`;

  beforeAll(async () => {
    worker = await newWorker('flow');
    const app = await startNurseDe(worker);
    appId = app.id;
    expect(app).toMatchObject({ stage: 'intake', status: 'draft' });
  });

  it('saves a draft and resumes after signing in again', async () => {
    const saved = await saveDraft(worker.client, worker.actor, appId, {
      expectedVersion: version,
      answers: {
        licenseStatus: 'licensed', licenseNumber: 'SYNTH-42',
        yearsExperience: 3.5, englishLevel: 'B2',
      },
    });
    version = saved.version;
    expect(version).toBe(2);

    const email = (await worker.client.auth.getUser()).data.user!.email!;
    await worker.client.auth.signOut();
    worker = await as(email);

    const view = await getIntake(worker.client, worker.actor, appId);
    expect(view.eligibility).toMatchObject({
      licenseStatus: 'licensed', licenseNumber: 'SYNTH-42',
      yearsExperience: 3.5, englishLevel: 'B2',
    });
    expect(view.checklist).toEqual([expect.objectContaining({
      documentType: 'ph_gov_id', isRequired: true, status: 'missing',
    })]);
    expect(view.allowedActions).toEqual(
      ['save_draft', 'submit', 'withdraw']);
    expect(view.nextAction.code).toBe('complete_intake');
    expect(await listMyApplications(worker.client, worker.actor))
      .toEqual([expect.objectContaining({ id: appId })]);
  });

  it('submits once, and a retry with the same key is a replay',
    async () => {
      await fakeIdUpload(appId, userId(worker));
      const first = await submitIntake(worker.client, worker.actor,
        appId, version, submitKey);
      expect(first.replayed).toBe(false);
      const again = await submitIntake(worker.client, worker.actor,
        appId, version, submitKey);
      expect(again).toEqual({ ...first, replayed: true });
      version = first.version;

      expect(await count('submissions', 'application_id', appId))
        .toBe(1);
      expect(await count('review_cases', 'application_id', appId))
        .toBe(1);
      const notes = await serviceClient().from('notifications')
        .select('id').eq('recipient_id', userId(worker))
        .eq('template', 'intake.submitted');
      expect(notes.data).toHaveLength(1);
    });

  it('a new submit key after submitting is a 409, not a second case',
    async () => {
      const r = await statusOf(submitIntake(worker.client, worker.actor,
        appId, version, `k-${randomUUID()}`));
      expect(r.status).toBe(409);
      expect(await count('review_cases', 'application_id', appId))
        .toBe(1);
    });

  it('the admin assigns; only the assignee sees it in the queue',
    async () => {
      const admin = await as(EMAILS.admin);
      await assignIntake(admin.client, admin.actor, appId, REVIEWER);
      const rev = await as(EMAILS.reviewerAssigned);
      const item = (await listIntakeQueue(rev.client, rev.actor))
        .find((q) => q.applicationId === appId);
      expect(item).toMatchObject({
        assigneeId: REVIEWER, status: 'submitted', caseStatus: 'open',
      });
      expect(item).not.toHaveProperty('firstName');
    });

  it('two reviewers deciding at once: one wins, one gets 409',
    async () => {
      const rev = await as(EMAILS.reviewerAssigned);
      version = (await startIntakeReview(rev.client, rev.actor, appId,
        version)).version;
      const admin = await as(EMAILS.admin);
      const ask = {
        expectedVersion: version, decision: 'request_info' as const,
        workerReason: REASON, internalNote: NOTE,
      };
      const results = await Promise.all([
        statusOf(decideIntake(rev.client, rev.actor, appId, ask,
          `rev-${randomUUID()}`)),
        statusOf(decideIntake(admin.client, admin.actor, appId, ask,
          `adm-${randomUUID()}`)),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const decisions = await serviceClient().from('review_decisions')
        .select('decision, review_cases!inner(application_id)')
        .eq('review_cases.application_id', appId);
      expect(decisions.data).toHaveLength(1);
    });

  it('the worker sees the reason, never the internal note', async () => {
    const view = await getIntake(worker.client, worker.actor, appId);
    expect(view.decisions).toEqual([{
      decision: 'request_info',
      workerReason: REASON,
      decidedAt: expect.any(String),
    }]);
    expect(JSON.stringify(view)).not.toContain(NOTE);
    expect(JSON.stringify(view)).not.toContain('reviewerId');
    expect(view.nextAction.code).toBe('answer_request');

    const rev = await as(EMAILS.reviewerAssigned);
    const staffView = await getIntake(rev.client, rev.actor, appId);
    expect(staffView.decisions[0]).toMatchObject({
      internalNote: NOTE, reviewerId: expect.any(String),
    });
  });

  it('resubmits, then approval opens the credentials stage',
    async () => {
      let view = await getIntake(worker.client, worker.actor, appId);
      expect(view.application.status).toBe('action_required');
      version = view.application.version;
      version = (await saveDraft(worker.client, worker.actor, appId, {
        expectedVersion: version, answers: { yearsExperience: 4 },
      })).version;
      version = (await submitIntake(worker.client, worker.actor, appId,
        version, `resubmit-${randomUUID()}`)).version;
      expect(await count('review_cases', 'application_id', appId))
        .toBe(1);

      const rev = await as(EMAILS.reviewerAssigned);
      version = (await startIntakeReview(rev.client, rev.actor, appId,
        version)).version;
      const key = `approve-${randomUUID()}`;
      const input = {
        expectedVersion: version, decision: 'approve' as const,
      };
      const first = await decideIntake(rev.client, rev.actor, appId,
        input, key);
      const retry = await decideIntake(rev.client, rev.actor, appId,
        input, key);
      expect(retry).toEqual({ ...first, replayed: true });

      view = await getIntake(worker.client, worker.actor, appId);
      expect(view.application).toMatchObject({
        stage: 'credentials', status: 'draft',
      });
      expect(view.nextAction.code).toBe('continue_to_credentials');

      const db = serviceClient();
      const creds = await db.from('application_requirements')
        .select('id').eq('application_id', appId)
        .eq('stage', 'credentials');
      expect(creds.data!.length).toBeGreaterThan(0);
      const notes = await db.from('notifications').select('id')
        .eq('recipient_id', userId(worker))
        .eq('template', 'intake.approve');
      expect(notes.data).toHaveLength(1);
      const audit = await db.from('audit_events').select('action')
        .eq('entity_id', appId).eq('action', 'intake.approved');
      expect(audit.data).toHaveLength(1);

      // The case is closed, so the reviewer no longer sees the record.
      expect((await statusOf(getIntake(rev.client, rev.actor, appId)))
        .status).toBe(404);
    });
});

describe('intake: withdraw', () => {
  it('withdraws a draft, then a new application is allowed',
    async () => {
      const w = await newWorker('withdraw');
      const app = await startNurseDe(w);
      const out = await withdrawApplication(w.client, w.actor, app.id,
        app.version);
      expect(out.version).toBe(app.version + 1);
      const again = await statusOf(withdrawApplication(w.client,
        w.actor, app.id, out.version));
      expect(again.status).toBe(409);
      expect((await startNurseDe(w)).id).not.toBe(app.id);
    });
});
