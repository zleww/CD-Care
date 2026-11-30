import { createHash, randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import type { VaultItem } from '@/lib/contracts/credentials';
import {
  completeUpload,
  fileUrl,
  getVault,
  initiateUpload,
  submitCredentials,
} from '@/server/credentials/vault-service';
import { AppError } from '@/server/http/errors';
import { loadActor } from '@/server/identity/load-actor';
import {
  assignIntake,
  createApplication,
  decideIntake,
  getIntake,
  startIntakeReview,
  submitIntake,
} from '@/server/intake/intake-service';
import { saveWorkerProfile } from '@/server/intake/worker-profile';
import {
  assignCredentials,
  decideCredential,
  getCredentialReview,
  listCredentialsQueue,
  rejectApplication,
  requestFileAccess,
  startCredentialsReview,
} from '@/server/reviews/credential-review';
import {
  decideReconsideration,
  getReconsideration,
  requestReconsideration,
} from '@/server/reviews/reconsideration';
import { anonClient, EMAILS, serviceClient, signedIn } from './env';

// Ops credential review end to end against local Supabase: trusted
// upload complete (OD-26), scan results, assigned queue, staff file
// links, decisions with two reviewers, the worker's view, resubmission
// of only the item sent back, verification level and expiry, and the
// expiry job. Fresh synthetic worker each run; all bytes synthetic.

const REVIEWER = '00000000-0000-4000-a000-0000000000c1';
const NEW_PASSWORD = 'Synthetic-Pass-2026';
const NOTE = 'SYNTHETIC internal note: check the MRZ line.';

const PDF = new TextEncoder().encode(
  '%PDF-1.4\n% SYNTHETIC REVIEW TEST FILE, NOT A REAL DOCUMENT\n%%EOF\n',
);
const PDF_SHA = createHash('sha256').update(PDF).digest('hex');

type Session = Awaited<ReturnType<typeof as>>;

async function as(email: string) {
  const client = email.startsWith('review.')
    ? anonClient()
    : await signedIn(email);
  if (email.startsWith('review.')) {
    const { error } = await client.auth.signInWithPassword({
      email, password: NEW_PASSWORD,
    });
    if (error) throw new Error('sign-in failed for a test user');
  }
  return { client, actor: await loadActor(client) };
}

async function newWorker(): Promise<Session> {
  const email = `review.${randomUUID().slice(0, 8)}@example.test`;
  const { error } = await serviceClient().auth.admin.createUser({
    email, password: NEW_PASSWORD, email_confirm: true,
  });
  if (error) throw new Error('could not create test user');
  const s = await as(email);
  await saveWorkerProfile(s.client, s.actor, {
    firstName: 'Synthetic', middleName: null, lastName: 'Review',
    dateOfBirth: '1990-01-01', nationality: 'PH', addressText: null,
  });
  return s;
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

function itemOf(items: VaultItem[], type: string) {
  const item = items.find((i) => i.documentType === type);
  if (!item) throw new Error(`no ${type} item`);
  return item;
}

async function upload(s: Session, appId: string, requirementId: string) {
  const started = await initiateUpload(s.client, s.actor, appId,
    requirementId, {
      fileName: 'synthetic.pdf', mime: 'application/pdf',
      sizeBytes: PDF.length,
    }, `up-${randomUUID()}`);
  const { error } = await s.client.storage.from('credentials')
    .uploadToSignedUrl(started.upload!.path, started.upload!.token,
      PDF, { contentType: 'application/pdf' });
  if (error) throw new Error('upload failed');
  await completeUpload(s.client, s.actor, started.fileId);
  return started.fileId;
}

// Stands in for the scanner (OD-08), which calls this as the service
// role with the hash it computed.
async function scanned(fileId: string, result = 'clean') {
  const { error } = await serviceClient().rpc('scan_record_result', {
    p_file_id: fileId, p_result: result, p_sha256: PDF_SHA,
  });
  if (error) throw new Error('scan result not recorded');
}

async function approveIntake(worker: Session, appId: string) {
  const admin = await as(EMAILS.admin);
  const rev = await as(EMAILS.reviewerAssigned);
  let version = (await getIntake(worker.client, worker.actor, appId))
    .application.version;
  version = (await submitIntake(worker.client, worker.actor, appId,
    version, `s-${randomUUID()}`)).version;
  await assignIntake(admin.client, admin.actor, appId, REVIEWER);
  version = (await startIntakeReview(rev.client, rev.actor, appId,
    version)).version;
  await decideIntake(rev.client, rev.actor, appId,
    { expectedVersion: version, decision: 'approve' },
    `a-${randomUUID()}`);
}

describe('credential review', () => {
  let worker: Session;
  let admin: Session;
  let rev: Session;
  let other: Session;
  let appId: string;
  const req: Record<string, string> = {};
  const file: Record<string, string> = {};

  async function caseItem(type: string, s: Session = rev) {
    const view = await getCredentialReview(s.client, s.actor, appId);
    const item = view.items.find((i) => i.documentType === type);
    if (!item) throw new Error(`no ${type} item`);
    return item;
  }

  beforeAll(async () => {
    [worker, admin, rev, other] = await Promise.all([
      newWorker(), as(EMAILS.admin), as(EMAILS.reviewerAssigned),
      as(EMAILS.reviewerOther),
    ]);
    appId = (await createApplication(worker.client, worker.actor, {
      profession: 'nurse', destination: 'DE', source: 'direct',
    })).id;
    let view = await getVault(worker.client, worker.actor, appId);
    await scanned(await upload(worker, appId,
      itemOf(view.items, 'ph_gov_id').requirementId));
    await approveIntake(worker, appId);

    view = await getVault(worker.client, worker.actor, appId);
    for (const item of view.items) {
      if (item.stage === 'credentials' && item.isRequired) {
        req[item.documentType] = item.requirementId;
        file[item.documentType] = await upload(worker, appId,
          item.requirementId);
      }
    }
    // Passport stays unscanned for now.
    await scanned(file.prc_license);
    await scanned(file.lang_german);
    view = await getVault(worker.client, worker.actor, appId);
    await submitCredentials(worker.client, worker.actor, appId,
      view.application.version, `c-${randomUUID()}`);
  });

  it('OD-26: workers cannot complete an upload themselves', async () => {
    const direct = await worker.client.rpc('vault_complete_upload', {
      p_actor: (worker.actor as { userId: string }).userId,
      p_file_id: file.passport, p_sha256: 'f'.repeat(64),
      p_sniffed_mime: 'application/pdf',
    });
    expect(direct.error).not.toBeNull();
    const old = await worker.client.rpc('vault_complete_upload', {
      p_file_id: file.passport, p_sha256: 'f'.repeat(64),
      p_sniffed_mime: 'application/pdf',
    });
    expect(old.error).not.toBeNull();
    // The stored hash is the one the server measured.
    const { data } = await serviceClient().from('credential_files')
      .select('sha256').eq('id', file.passport).single();
    expect(data!.sha256).toBe(PDF_SHA);
  });

  it('a scan result with a different hash is not marked clean',
    async () => {
      const { data } = await serviceClient().rpc('scan_record_result', {
        p_file_id: file.passport, p_result: 'clean',
        p_sha256: '0'.repeat(64),
      });
      expect(data).toMatchObject({ scan_state: 'error' });
      // Reset for the rest of the run (test-only shortcut).
      await serviceClient().from('credential_files')
        .update({ scan_state: 'pending', scan_attempts: 0 })
        .eq('id', file.passport).throwOnError();
    });

  it('only ops admins assign; the queue follows assignment', async () => {
    // Not assigned yet, so the reviewer cannot know the case exists.
    expect((await statusOf(assignCredentials(rev.client, rev.actor,
      appId, REVIEWER))).status).toBe(404);
    const before = await listCredentialsQueue(rev.client, rev.actor);
    expect(before.some((q) => q.applicationId === appId)).toBe(false);
    expect((await listCredentialsQueue(admin.client, admin.actor))
      .some((q) => q.applicationId === appId)).toBe(true);

    await assignCredentials(admin.client, admin.actor, appId, REVIEWER);
    expect((await listCredentialsQueue(rev.client, rev.actor))
      .find((q) => q.applicationId === appId))
      .toMatchObject({ status: 'submitted', assigneeId: REVIEWER });
    expect((await listCredentialsQueue(other.client, other.actor))
      .some((q) => q.applicationId === appId)).toBe(false);
    // Assigned, but still not an admin.
    expect((await statusOf(assignCredentials(rev.client, rev.actor,
      appId, REVIEWER))).status).toBe(403);
  });

  it('the assigned reviewer starts the review', async () => {
    const view = await getVault(worker.client, worker.actor, appId);
    const v = view.application.version;
    expect((await statusOf(startCredentialsReview(other.client,
      other.actor, appId, v))).status).toBe(404);
    expect((await statusOf(startCredentialsReview(rev.client,
      rev.actor, appId, v - 1))).status).toBe(409);
    const out = await startCredentialsReview(rev.client, rev.actor,
      appId, v);
    expect(out.version).toBe(v + 1);
  });

  it('the case view is staff only and shows what can be opened',
    async () => {
      expect((await statusOf(getCredentialReview(worker.client,
        worker.actor, appId))).status).toBe(403);
      expect((await statusOf(getCredentialReview(other.client,
        other.actor, appId))).status).toBe(404);
      const view = await getCredentialReview(rev.client, rev.actor,
        appId);
      expect(view.application.status).toBe('in_review');
      expect(view.case).toMatchObject({
        status: 'open', assigneeId: REVIEWER,
      });
      expect(view.worker?.lastName).toBe('Review');
      expect(view.allowedActions).toEqual(['decide']);
      const passport = view.items.find(
        (i) => i.documentType === 'passport')!;
      expect(passport).toMatchObject({
        reviewOutcome: 'pending_review', canOpenFile: false,
        canDecide: true,
      });
      expect(passport.currentFile?.id).toBe(file.passport);
      expect(view.items.find((i) => i.documentType === 'prc_license'))
        .toMatchObject({ canOpenFile: true });
    });

  it('staff links need assignment and a clean scan, and are audited',
    async () => {
      expect((await statusOf(fileUrl(rev.client, rev.actor,
        file.passport))).details).toMatchObject({
        reason: 'scan_not_clean',
      });
      expect((await statusOf(fileUrl(other.client, other.actor,
        file.prc_license))).status).toBe(404);
      const link = await fileUrl(rev.client, rev.actor,
        file.prc_license);
      expect(link.expiresInSeconds).toBe(60);
      const res = await fetch(link.url);
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(PDF);
      // Straight to storage, the reviewer has no access.
      const { data } = await serviceClient().from('credential_files')
        .select('storage_path').eq('id', file.prc_license).single();
      const dl = await rev.client.storage.from('credentials')
        .download(data!.storage_path as string);
      expect(dl.data).toBeNull();
      const audit = await serviceClient().from('audit_events')
        .select('actor_id').eq('entity_id', file.prc_license)
        .eq('action', 'file.staff_access');
      expect(audit.data).toEqual([{ actor_id: REVIEWER }]);
    });

  it('verify needs a clean scan', async () => {
    const item = await caseItem('passport');
    const r = await statusOf(decideCredential(rev.client, rev.actor,
      appId, req.passport, {
        expectedVersion: item.credentialVersion!, fileId: file.passport,
        decision: 'verify',
      }, `d-${randomUUID()}`));
    expect(r).toMatchObject({ status: 409,
      details: { reason: 'scan_not_clean' } });
  });

  it('two reviewers on one item: only one decision wins', async () => {
    const item = await caseItem('prc_license');
    const body = {
      expectedVersion: item.credentialVersion!,
      fileId: file.prc_license,
      decision: 'verify' as const,
      documentExpiresOn: '2029-06-30',
    };
    const results = await Promise.all([
      statusOf(decideCredential(rev.client, rev.actor, appId,
        req.prc_license, body, `d-${randomUUID()}`)),
      statusOf(decideCredential(admin.client, admin.actor, appId,
        req.prc_license, body, `d-${randomUUID()}`)),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const { data } = await serviceClient().from('review_decisions')
      .select('id').eq('credential_file_id', file.prc_license);
    expect(data).toHaveLength(1);
  });

  it('sending the last item back goes to the worker once', async () => {
    const lang = await caseItem('lang_german');
    const verified = await decideCredential(rev.client, rev.actor,
      appId, req.lang_german, {
        expectedVersion: lang.credentialVersion!,
        fileId: file.lang_german, decision: 'verify',
        documentIssuedOn: '2026-03-01',
      }, `d-${randomUUID()}`);
    expect(verified.applicationStatus).toBe('in_review');

    const passport = await caseItem('passport');
    const key = `d-${randomUUID()}`;
    const body = {
      expectedVersion: passport.credentialVersion!,
      fileId: file.passport, decision: 'request_resubmission' as const,
      workerReason: 'Upload the full bio page.', internalNote: NOTE,
    };
    const first = await decideCredential(rev.client, rev.actor, appId,
      req.passport, body, key);
    expect(first).toMatchObject({
      reviewOutcome: 'resubmission_requested',
      applicationStatus: 'action_required', replayed: false,
    });
    const again = await decideCredential(rev.client, rev.actor, appId,
      req.passport, body, key);
    expect(again).toMatchObject({
      decisionId: first.decisionId, replayed: true,
    });
    const notes = await serviceClient().from('notifications')
      .select('template').eq('recipient_id',
        (worker.actor as { userId: string }).userId)
      .eq('template', 'credentials.action_required');
    expect(notes.data).toHaveLength(1);
  });

  it('the worker sees the reason but never the internal note',
    async () => {
      const view = await getVault(worker.client, worker.actor, appId);
      expect(itemOf(view.items, 'passport')).toMatchObject({
        status: 'needs_correction', canUpload: true,
        workerReason: 'Upload the full bio page.',
      });
      expect(itemOf(view.items, 'prc_license')).toMatchObject({
        status: 'verified', canUpload: false,
      });
      expect(JSON.stringify(view)).not.toContain('SYNTHETIC internal');
      const raw = await worker.client.from('worker_review_decisions')
        .select('*').eq('application_id', appId);
      expect(JSON.stringify(raw.data)).not.toContain('internal');
      const table = await worker.client.from('review_decisions')
        .select('internal_note');
      expect(table.data).toEqual([]);
    });

  it('the worker replaces only the passport; verify completes the case',
    async () => {
      const closed = await statusOf(initiateUpload(worker.client,
        worker.actor, appId, req.prc_license, {
          fileName: 'x.pdf', mime: 'application/pdf', sizeBytes: 10,
        }, `k-${randomUUID()}`));
      expect(closed.status).toBe(409);

      const v2 = await upload(worker, appId, req.passport);
      await scanned(v2);
      let wv = await getVault(worker.client, worker.actor, appId);
      await submitCredentials(worker.client, worker.actor, appId,
        wv.application.version, `c-${randomUUID()}`);
      wv = await getVault(worker.client, worker.actor, appId);
      await startCredentialsReview(rev.client, rev.actor, appId,
        wv.application.version);

      const passport = await caseItem('passport');
      expect(passport.currentFile?.id).toBe(v2);
      // History keeps the earlier decision on the old file, with note.
      expect(passport.decisions[0]).toMatchObject({
        fileId: file.passport, internalNote: NOTE,
      });
      // The stale file id is refused.
      expect((await statusOf(decideCredential(rev.client, rev.actor,
        appId, req.passport, {
          expectedVersion: passport.credentialVersion!,
          fileId: file.passport, decision: 'verify',
        }, `d-${randomUUID()}`))).details).toMatchObject({
        reason: 'file_changed',
      });

      const key = `d-${randomUUID()}`;
      const body = {
        expectedVersion: passport.credentialVersion!, fileId: v2,
        decision: 'verify' as const, documentExpiresOn: '2027-05-31',
      };
      const done = await decideCredential(rev.client, rev.actor, appId,
        req.passport, body, key);
      expect(done).toMatchObject({
        applicationStatus: 'verified',
        expiresAt: expect.any(String),
      });
      expect(new Date(done.expiresAt!).toISOString())
        .toBe('2027-05-31T16:00:00.000Z');

      // Case closed: the reviewer's access ends, the replay still works.
      expect((await statusOf(getCredentialReview(rev.client, rev.actor,
        appId))).status).toBe(404);
      expect((await decideCredential(rev.client, rev.actor, appId,
        req.passport, body, key)).replayed).toBe(true);

      const adminView = await getCredentialReview(admin.client,
        admin.actor, appId);
      expect(adminView.application).toMatchObject({
        status: 'verified', verificationLevel: 2,
      });
      // Earliest expiry of the required items: the passport.
      expect(new Date(adminView.application.verificationExpiresAt!)
        .toISOString()).toBe('2027-05-31T16:00:00.000Z');
      expect(adminView.case?.status).toBe('closed');
    });

  it('the expiry job sends an expired item back to the worker',
    async () => {
      const db = serviceClient();
      await db.from('credentials')
        .update({ expires_at: new Date(Date.now() - 60_000) })
        .eq('application_requirement_id', req.passport).throwOnError();
      const { data: n, error } = await db.rpc('credentials_expire_due');
      expect(error).toBeNull();
      expect(n).toBeGreaterThanOrEqual(1);
      const view = await getVault(worker.client, worker.actor, appId);
      expect(view.application.status).toBe('action_required');
      expect(itemOf(view.items, 'passport')).toMatchObject({
        status: 'expired', canUpload: true,
      });
      const app = await db.from('applications')
        .select('verification_level').eq('id', appId).single();
      expect(app.data!.verification_level).toBe(0);
      // Signed-in users cannot run the job.
      const direct = await worker.client.rpc('credentials_expire_due');
      expect(direct.error).not.toBeNull();
    });
});

// Owner decisions of 2026-11-30: OD-32 case-scoped admin file access,
// OD-29 whole-application rejection and reconsideration.
describe('escalation access, rejection and reconsideration', () => {
  let worker: Session;
  let admin: Session;
  let rev: Session;
  let appId: string;
  let prcFile: string;
  const ADMIN = '00000000-0000-4000-a000-0000000000ad';
  const INTERNAL = 'SYNTHETIC internal: issuer said no record.';

  beforeAll(async () => {
    [worker, admin, rev] = await Promise.all([
      newWorker(), as(EMAILS.admin), as(EMAILS.reviewerAssigned),
    ]);
    appId = (await createApplication(worker.client, worker.actor, {
      profession: 'nurse', destination: 'DE', source: 'direct',
    })).id;
    let view = await getVault(worker.client, worker.actor, appId);
    await scanned(await upload(worker, appId,
      itemOf(view.items, 'ph_gov_id').requirementId));
    await approveIntake(worker, appId);
    view = await getVault(worker.client, worker.actor, appId);
    for (const item of view.items) {
      if (item.stage === 'credentials' && item.isRequired) {
        const id = await upload(worker, appId, item.requirementId);
        await scanned(id);
        if (item.documentType === 'prc_license') prcFile = id;
      }
    }
    view = await getVault(worker.client, worker.actor, appId);
    const sub = await submitCredentials(worker.client, worker.actor,
      appId, view.application.version, `c-${randomUUID()}`);
    await assignCredentials(admin.client, admin.actor, appId, REVIEWER);
    await startCredentialsReview(rev.client, rev.actor, appId,
      sub.version);
  });

  it('admins cannot be assigned without the reviewer role', async () => {
    const r = await statusOf(assignCredentials(admin.client,
      admin.actor, appId, ADMIN));
    expect(r).toMatchObject({ status: 400,
      details: { reason: 'invalid_reviewer' } });
  });

  it('an admin opens files only with a case grant and a reason',
    async () => {
      expect((await statusOf(fileUrl(admin.client, admin.actor,
        prcFile))).details).toMatchObject({
        reason: 'escalation_required',
      });
      let view = await getCredentialReview(admin.client, admin.actor,
        appId);
      expect(view.fileAccessUntil).toBeNull();
      expect(view.allowedActions).toEqual(expect.arrayContaining([
        'request_file_access', 'reject_application',
      ]));
      expect(view.items.find((i) => i.documentType === 'prc_license')
        ?.canOpenFile).toBe(false);

      expect((await statusOf(requestFileAccess(rev.client, rev.actor,
        appId, 'SYNTHETIC reviewer asking'))).status).toBe(403);
      const grant = await requestFileAccess(admin.client, admin.actor,
        appId, 'SYNTHETIC escalation: possible forgery');
      expect(new Date(grant.expiresAt).getTime() - Date.now())
        .toBeLessThanOrEqual(60 * 60_000);
      const link = await fileUrl(admin.client, admin.actor, prcFile);
      expect(link.expiresInSeconds).toBe(60);
      const audit = await serviceClient().from('audit_events')
        .select('details').eq('entity_id', prcFile)
        .eq('action', 'file.staff_access').eq('actor_id', ADMIN);
      expect(audit.data).toEqual([{ details: expect.objectContaining({
        grant_id: grant.grantId }) }]);
      view = await getCredentialReview(admin.client, admin.actor, appId);
      expect(view.fileAccessUntil).not.toBeNull();
      expect(view.allowedActions).not.toContain('request_file_access');
    });

  it('only an ops admin rejects the whole application', async () => {
    const v = (await getVault(worker.client, worker.actor, appId))
      .application.version;
    const body = {
      expectedVersion: v, reasonCode: 'forgery_confirmed' as const,
      workerReason: 'SYNTHETIC: the issuer could not confirm your '
        + 'licence.',
      internalNote: INTERNAL,
    };
    expect((await statusOf(rejectApplication(rev.client, rev.actor,
      appId, body, `r-${randomUUID()}`))).status).toBe(403);
    const key = `r-${randomUUID()}`;
    const first = await rejectApplication(admin.client, admin.actor,
      appId, body, key);
    const again = await rejectApplication(admin.client, admin.actor,
      appId, body, key);
    expect(again).toEqual({ ...first, replayed: true });
    expect((await getVault(worker.client, worker.actor, appId))
      .application.status).toBe('rejected');
    // The grant ended with the case.
    expect((await statusOf(fileUrl(admin.client, admin.actor,
      prcFile))).status).toBe(403);
  });

  it('the worker sees the reason, not the note, and asks once',
    async () => {
      const view = await getReconsideration(worker.client, worker.actor,
        appId);
      expect(view.rejection).toMatchObject({
        reasonCode: 'forgery_confirmed',
      });
      expect(view.canRequest).toBe(true);
      expect(JSON.stringify(view)).not.toContain('SYNTHETIC internal');
      expect((await statusOf(getReconsideration(rev.client, rev.actor,
        appId))).status).toBe(404);

      const key = `q-${randomUUID()}`;
      const msg = 'SYNTHETIC: the issuer has now confirmed by letter.';
      const first = await requestReconsideration(worker.client,
        worker.actor, appId, msg, key);
      expect((await requestReconsideration(worker.client, worker.actor,
        appId, msg, key)).replayed).toBe(true);
      expect((await statusOf(requestReconsideration(worker.client,
        worker.actor, appId, msg, `q-${randomUUID()}`))).details)
        .toMatchObject({ reason: 'reconsideration_exists' });
      expect(first.replayed).toBe(false);
    });

  it('an ops admin reopens the review', async () => {
    const view = await getReconsideration(admin.client, admin.actor,
      appId);
    const id = view.request!.id;
    const body = {
      expectedVersion: view.request!.version,
      outcome: 'reopened' as const,
      reason: 'SYNTHETIC: we will review the issuer letter.',
    };
    expect((await statusOf(decideReconsideration(rev.client, rev.actor,
      id, body, `k-${randomUUID()}`))).status).toBe(404);
    const out = await decideReconsideration(admin.client, admin.actor,
      id, body, `k-${randomUUID()}`);
    expect(out).toMatchObject({
      status: 'reopened', applicationStatus: 'in_review',
    });
    const mine = await getReconsideration(worker.client, worker.actor,
      appId);
    expect(mine.request).toMatchObject({
      status: 'reopened', outcomeReason: body.reason,
    });
    const notes = await serviceClient().from('notifications')
      .select('template').eq('recipient_id',
        (worker.actor as { userId: string }).userId)
      .in('template', ['credentials.application_rejected',
        'reconsideration.reopened']);
    expect(notes.data).toHaveLength(2);
  });
});
