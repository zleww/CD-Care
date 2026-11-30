import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { VaultItem } from '@/lib/contracts/credentials';
import {
  completeUpload,
  getVault,
  initiateUpload,
  listFileVersions,
  fileUrl,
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
  anonClient,
  APP_A,
  EMAILS,
  serviceClient,
  signedIn,
} from './env';

// Credential vault end to end against local Supabase: real sessions,
// RLS, storage policies and the vault functions. Fresh synthetic
// workers each run, so it can repeat without a db reset. All file
// bytes are synthetic.

const REVIEWER = '00000000-0000-4000-a000-0000000000c1';
const NEW_PASSWORD = 'Synthetic-Pass-2026';

const PDF = new TextEncoder().encode(
  '%PDF-1.4\n% SYNTHETIC TEST FILE, NOT A REAL DOCUMENT\n%%EOF\n',
);
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);

type Session = Awaited<ReturnType<typeof as>>;

async function as(email: string) {
  const client = email.startsWith('vault.')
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

async function newWorker(tag: string): Promise<Session> {
  const email = `vault.${tag}.${randomUUID().slice(0, 8)}@example.test`;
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

function userId(s: Session) {
  if (s.actor.kind !== 'user') throw new Error('not signed in');
  return s.actor.userId;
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

// Initiate, send the bytes as the worker, complete.
async function upload(
  s: Session, appId: string, requirementId: string,
  opts: {
    bytes?: Uint8Array; mime?: string; declaredSize?: number;
    send?: boolean;
  } = {},
) {
  const bytes = opts.bytes ?? PDF;
  const mime = opts.mime ?? 'application/pdf';
  const started = await initiateUpload(s.client, s.actor, appId,
    requirementId, {
      fileName: 'synthetic.pdf', mime,
      sizeBytes: opts.declaredSize ?? bytes.length,
    }, `up-${randomUUID()}`);
  if (opts.send !== false) {
    const { error } = await s.client.storage.from('credentials')
      .uploadToSignedUrl(started.upload!.path, started.upload!.token,
        bytes, { contentType: mime });
    if (error) throw new Error(`upload failed: ${error.message}`);
  }
  return { started, done: completeUpload(s.client, s.actor,
    started.fileId) };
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

describe('vault: intake ID upload', () => {
  let worker: Session;
  let appId: string;
  let idItem: VaultItem;

  beforeAll(async () => {
    worker = await newWorker('id');
    appId = (await createApplication(worker.client, worker.actor, {
      profession: 'nurse', destination: 'DE', source: 'direct',
    })).id;
    const view = await getVault(worker.client, worker.actor, appId);
    idItem = itemOf(view.items, 'ph_gov_id');
  });

  it('starts as missing and open for upload', () => {
    expect(idItem).toMatchObject({
      stage: 'intake', status: 'missing', canUpload: true,
      currentFile: null,
    });
    expect(idItem.allowedMime).toContain('application/pdf');
  });

  it('refuses a type or size the document type does not allow',
    async () => {
      const gif = await statusOf(initiateUpload(worker.client,
        worker.actor, appId, idItem.requirementId, {
          fileName: 'x.gif', mime: 'image/gif', sizeBytes: 10,
        }, `k-${randomUUID()}`));
      expect(gif.status).toBe(400);
      const big = await statusOf(initiateUpload(worker.client,
        worker.actor, appId, idItem.requirementId, {
          fileName: 'x.pdf', mime: 'application/pdf',
          sizeBytes: idItem.maxBytes + 1,
        }, `k-${randomUUID()}`));
      expect(big.status).toBe(400);
      // The database refuses it too when the server is bypassed.
      const rpc = await worker.client.rpc('vault_initiate_upload', {
        p_requirement_id: idItem.requirementId, p_file_name: 'x.gif',
        p_mime: 'image/gif', p_size_bytes: 10,
        p_idempotency_key: `k-${randomUUID()}`,
      });
      expect(rpc.error?.code).toBe('CD400');
    });

  it('a failed upload never shows success', async () => {
    // Nothing sent.
    const missing = await upload(worker, appId, idItem.requirementId,
      { send: false });
    const r1 = await statusOf(missing.done);
    expect(r1.status).toBe(409);
    expect(r1.details).toMatchObject({
      reason: 'upload_failed', failureReason: 'object_missing',
    });
    // PNG bytes labelled as PDF.
    const fake = await upload(worker, appId, idItem.requirementId,
      { bytes: PNG, mime: 'application/pdf' });
    expect((await statusOf(fake.done)).details).toMatchObject({
      failureReason: 'content_mismatch',
    });
    // More bytes than declared.
    const sized = await upload(worker, appId, idItem.requirementId,
      { declaredSize: PDF.length - 5 });
    expect((await statusOf(sized.done)).details).toMatchObject({
      failureReason: 'size_mismatch',
    });

    const view = await getVault(worker.client, worker.actor, appId);
    expect(itemOf(view.items, 'ph_gov_id')).toMatchObject({
      status: 'upload_failed', currentFile: null,
    });
  });

  it('uploads, checks the bytes and replays safely', async () => {
    const key = `id-${randomUUID()}`;
    const input = {
      fileName: 'synthetic-id.pdf', mime: 'application/pdf',
      sizeBytes: PDF.length,
    };
    const first = await initiateUpload(worker.client, worker.actor,
      appId, idItem.requirementId, input, key);
    const again = await initiateUpload(worker.client, worker.actor,
      appId, idItem.requirementId, input, key);
    expect(again).toMatchObject({ fileId: first.fileId, replayed: true });

    const { error } = await worker.client.storage.from('credentials')
      .uploadToSignedUrl(first.upload!.path, first.upload!.token, PDF,
        { contentType: 'application/pdf' });
    expect(error).toBeNull();
    const done = await completeUpload(worker.client, worker.actor,
      first.fileId);
    expect(done).toMatchObject({
      uploadState: 'uploaded', scanState: 'pending', replayed: false,
    });
    expect((await completeUpload(worker.client, worker.actor,
      first.fileId)).replayed).toBe(true);

    const { data } = await serviceClient().from('credential_files')
      .select('sha256').eq('id', first.fileId).single();
    expect(data?.sha256).toMatch(/^[0-9a-f]{64}$/);

    const view = await getVault(worker.client, worker.actor, appId);
    expect(itemOf(view.items, 'ph_gov_id')).toMatchObject({
      status: 'checking', currentFile: { id: first.fileId },
    });
    const intake = await getIntake(worker.client, worker.actor, appId);
    expect(intake.checklist[0].status).toBe('uploaded');
  });

  it('never lets an object be replaced or written elsewhere',
    async () => {
      const [current] = await listFileVersions(worker.client,
        worker.actor, appId, idItem.requirementId);
      const storage = worker.client.storage.from('credentials');
      const { data } = await serviceClient().from('credential_files')
        .select('storage_path').eq('id', current.id).single();
      const path = data!.storage_path as string;

      const overwrite = await storage.upload(path, PNG,
        { contentType: 'image/png', upsert: true });
      expect(overwrite.error).not.toBeNull();
      const stray = await storage.upload(
        `${userId(worker)}/stray/${randomUUID()}`, PDF,
        { contentType: 'application/pdf' });
      expect(stray.error).not.toBeNull();
      const signAgain = await storage.createSignedUploadUrl(path);
      expect(signAgain.error).not.toBeNull();
      const removed = await storage.remove([path]);
      expect(removed.data ?? []).toHaveLength(0);
    });

  it('serves the owner a short signed URL and audits it', async () => {
    const [current] = await listFileVersions(worker.client,
      worker.actor, appId, idItem.requirementId);
    const link = await fileUrl(worker.client, worker.actor,
      current.id);
    expect(link.expiresInSeconds).toBe(60);
    const res = await fetch(link.url);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PDF);
    const audit = await serviceClient().from('audit_events')
      .select('details').eq('entity_id', current.id)
      .eq('action', 'file.signed_url_issued');
    expect(audit.data).toHaveLength(1);
    // Ids only, never the file name.
    expect(JSON.stringify(audit.data)).not.toContain('synthetic');
  });

  it('a new version supersedes the old one', async () => {
    const v2 = await upload(worker, appId, idItem.requirementId);
    await v2.done;
    const versions = await listFileVersions(worker.client, worker.actor,
      appId, idItem.requirementId);
    const current = versions.find((v) => v.isCurrent)!;
    expect(current.id).toBe(v2.started.fileId);
    const old = versions.filter((v) => v.uploadState === 'uploaded'
      && !v.isCurrent);
    expect(old).toHaveLength(1);
    expect(old[0].supersededAt).not.toBeNull();
  });

  it('others get 404 on the checklist, files and links', async () => {
    const [current] = await listFileVersions(worker.client,
      worker.actor, appId, idItem.requirementId);
    for (const email of [EMAILS.workerB, EMAILS.employer,
      EMAILS.reviewerOther]) {
      const { client, actor } = await as(email);
      expect((await statusOf(getVault(client, actor, appId))).status)
        .toBe(404);
      expect((await statusOf(listFileVersions(client, actor, appId,
        idItem.requirementId))).status).toBe(404);
      expect((await statusOf(initiateUpload(client, actor, appId,
        idItem.requirementId, {
          fileName: 'x.pdf', mime: 'application/pdf', sizeBytes: 10,
        }, `k-${randomUUID()}`))).status).toBe(404);
      expect((await statusOf(completeUpload(client, actor,
        current.id))).status).toBe(404);
      expect((await statusOf(fileUrl(client, actor, current.id)))
        .status).toBe(404);
      // Straight to storage and the database function.
      const { data } = await serviceClient().from('credential_files')
        .select('storage_path').eq('id', current.id).single();
      const dl = await client.storage.from('credentials')
        .download(data!.storage_path as string);
      expect(dl.data).toBeNull();
      const rpc = await client.rpc('vault_file_access',
        { p_file_id: current.id });
      expect(rpc.error?.code).toBe('CD404');
    }
  });

  it('intake submit now works with the real upload', async () => {
    const view = await getIntake(worker.client, worker.actor, appId);
    const out = await submitIntake(worker.client, worker.actor, appId,
      view.application.version, `s-${randomUUID()}`);
    expect(out.replayed).toBe(false);
    // Submitted: the ID can no longer be replaced.
    const closed = await statusOf(initiateUpload(worker.client,
      worker.actor, appId, idItem.requirementId, {
        fileName: 'x.pdf', mime: 'application/pdf', sizeBytes: 10,
      }, `k-${randomUUID()}`));
    expect(closed.status).toBe(409);
  });
});

describe('vault: quarantined file', () => {
  it('an infected file is not served and blocks intake submit',
    async () => {
      const worker = await newWorker('infected');
      const appId = (await createApplication(worker.client, worker.actor,
        { profession: 'nurse', destination: 'DE', source: 'direct' })).id;
      const view = await getVault(worker.client, worker.actor, appId);
      const id = itemOf(view.items, 'ph_gov_id');
      const up = await upload(worker, appId, id.requirementId);
      await up.done;
      await serviceClient().from('credential_files')
        .update({ scan_state: 'infected' })
        .eq('id', up.started.fileId).throwOnError();

      const link = await statusOf(fileUrl(worker.client, worker.actor,
        up.started.fileId));
      expect(link.status).toBe(409);
      const after = await getVault(worker.client, worker.actor, appId);
      expect(itemOf(after.items, 'ph_gov_id').status)
        .toBe('file_not_accepted');
      const intake = await getIntake(worker.client, worker.actor, appId);
      const submit = await statusOf(submitIntake(worker.client,
        worker.actor, appId, intake.application.version,
        `s-${randomUUID()}`));
      expect(submit.status).toBe(409);
    });
});

describe('vault: credentials stage', () => {
  let worker: Session;
  let appId: string;

  beforeAll(async () => {
    worker = await newWorker('creds');
    appId = (await createApplication(worker.client, worker.actor, {
      profession: 'nurse', destination: 'DE', source: 'direct',
    })).id;
    const view = await getVault(worker.client, worker.actor, appId);
    await (await upload(worker, appId,
      itemOf(view.items, 'ph_gov_id').requirementId)).done;
    await approveIntake(worker, appId);
  });

  it('lists the credentials checklist and blocks an early submit',
    async () => {
      const view = await getVault(worker.client, worker.actor, appId);
      expect(view.application).toMatchObject({
        stage: 'credentials', status: 'draft',
      });
      const required = view.items.filter((i) =>
        i.stage === 'credentials' && i.isRequired);
      expect(required.length).toBeGreaterThan(0);
      expect(view.blockingDocumentTypes)
        .toEqual(required.map((i) => i.documentType));
      expect(view.allowedActions).toEqual(['upload']);
      // The intake ID is closed now.
      expect(itemOf(view.items, 'ph_gov_id').canUpload).toBe(false);

      const early = await statusOf(submitCredentials(worker.client,
        worker.actor, appId, view.application.version,
        `c-${randomUUID()}`));
      expect(early.status).toBe(409);
      expect(early.details).toMatchObject({
        reason: 'missing_required_items',
      });
    });

  it('submits once every required item has a file', async () => {
    let view = await getVault(worker.client, worker.actor, appId);
    for (const item of view.items) {
      if (item.stage === 'credentials' && item.isRequired) {
        await (await upload(worker, appId, item.requirementId)).done;
      }
    }
    view = await getVault(worker.client, worker.actor, appId);
    expect(view.blockingDocumentTypes).toEqual([]);
    expect(view.allowedActions).toContain('submit');

    const key = `c-${randomUUID()}`;
    const first = await submitCredentials(worker.client, worker.actor,
      appId, view.application.version, key);
    const retry = await submitCredentials(worker.client, worker.actor,
      appId, view.application.version, key);
    expect(retry).toEqual({ ...first, replayed: true });

    view = await getVault(worker.client, worker.actor, appId);
    expect(view.application.status).toBe('submitted');
    for (const item of view.items) {
      if (item.stage === 'credentials' && item.isRequired) {
        expect(item).toMatchObject({
          reviewOutcome: 'pending_review', status: 'under_review',
          canUpload: false,
        });
      }
    }
    const subs = await serviceClient().from('submissions')
      .select('id').eq('application_id', appId).eq('kind', 'credentials');
    expect(subs.data).toHaveLength(1);
    const cases = await serviceClient().from('review_cases')
      .select('status').eq('application_id', appId)
      .eq('case_kind', 'credentials');
    expect(cases.data).toEqual([{ status: 'open' }]);
  });

  it('only the item sent back can be replaced and resubmitted',
    async () => {
      // Stand-in for the session 6 reviewer decision.
      const db = serviceClient();
      let view = await getVault(worker.client, worker.actor, appId);
      const passport = itemOf(view.items, 'passport');
      const prc = itemOf(view.items, 'prc_license');
      await sendBack(db, appId, passport);

      view = await getVault(worker.client, worker.actor, appId);
      expect(itemOf(view.items, 'passport')).toMatchObject({
        status: 'needs_correction', canUpload: true,
        workerReason: 'SYNTHETIC: upload the full page.',
      });
      expect(itemOf(view.items, 'prc_license').canUpload).toBe(false);
      const locked = await statusOf(initiateUpload(worker.client,
        worker.actor, appId, prc.requirementId, {
          fileName: 'x.pdf', mime: 'application/pdf', sizeBytes: 10,
        }, `k-${randomUUID()}`));
      expect(locked.status).toBe(409);

      // Not replaced yet.
      const early = await statusOf(submitCredentials(worker.client,
        worker.actor, appId, view.application.version,
        `r-${randomUUID()}`));
      expect(early.details).toMatchObject({
        reason: 'missing_required_items', documentTypes: ['passport'],
      });

      await (await upload(worker, appId, passport.requirementId)).done;
      view = await getVault(worker.client, worker.actor, appId);
      expect(itemOf(view.items, 'passport').status).toBe('checking');
      await submitCredentials(worker.client, worker.actor, appId,
        view.application.version, `r-${randomUUID()}`);

      const sub = await db.from('submissions').select('file_ids')
        .eq('application_id', appId).eq('kind', 'resubmission')
        .single();
      expect(sub.data?.file_ids).toHaveLength(1);
      view = await getVault(worker.client, worker.actor, appId);
      expect(itemOf(view.items, 'passport')).toMatchObject({
        reviewOutcome: 'pending_review', workerReason: null,
      });
    });

  it('the assigned reviewer reads the checklist but cannot upload',
    async () => {
      const rev = await as(EMAILS.reviewerAssigned);
      const view = await getVault(rev.client, rev.actor, APP_A);
      expect(view.items.length).toBeGreaterThan(0);
      expect(view.allowedActions).toEqual([]);
      const item = itemOf(view.items, 'passport');
      expect((await statusOf(initiateUpload(rev.client, rev.actor,
        APP_A, item.requirementId, {
          fileName: 'x.pdf', mime: 'application/pdf', sizeBytes: 10,
        }, `k-${randomUUID()}`))).status).toBe(403);
      // Session 6: the assigned reviewer may open a clean file.
      expect((await statusOf(fileUrl(rev.client, rev.actor,
        item.currentFile!.id))).status).toBe(200);
    });
});

// Moves the application to action_required and sends one item back,
// as the review slice will.
async function sendBack(
  db: SupabaseClient, appId: string, item: VaultItem,
) {
  const { data: rc } = await db.from('review_cases').select('id')
    .eq('application_id', appId).eq('case_kind', 'credentials')
    .single();
  const { data: cred } = await db.from('credentials')
    .select('id, current_file_id')
    .eq('application_requirement_id', item.requirementId).single();
  await db.from('review_decisions').insert({
    case_id: rc!.id, credential_id: cred!.id,
    credential_file_id: cred!.current_file_id,
    decision: 'request_resubmission',
    worker_reason: 'SYNTHETIC: upload the full page.',
    reviewer_id: REVIEWER, idempotency_key: `d-${randomUUID()}`,
  }).throwOnError();
  await db.from('credentials').update({
    review_outcome: 'resubmission_requested',
    worker_reason: 'SYNTHETIC: upload the full page.',
  }).eq('id', cred!.id).throwOnError();
  await db.from('review_cases').update({ status: 'waiting_on_worker' })
    .eq('id', rc!.id).throwOnError();
  await db.from('applications').update({ status: 'action_required' })
    .eq('id', appId).throwOnError();
}
