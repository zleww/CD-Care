import { createHash, randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  anonClient,
  EMAILS,
  need,
  PASSWORD,
  serviceClient,
} from './env';

// Session 7 acceptance run: the five criteria of assignment.md
// section 8, as one story told through the HTTP API of a running app
// (`npm run build && npx next start -p 3100`) backed by local Supabase.
// Every actor is a separate account with its own cookie session.
// Synthetic data only. The service role is used for three things the
// API does not offer: creating the confirmed test worker, recording a
// scan result in place of the scanner (OD-08), and counting rows to
// prove that retries wrote nothing twice.
// Sign-out revokes every session of that account (Supabase default
// scope), so integration files run one at a time.

const APP = need('APP_URL');
const WORKER_PASSWORD = 'Synthetic-Pass-2026';
const REVIEWER = '00000000-0000-4000-a000-0000000000c1';
const NOTE = 'SYNTHETIC INTERNAL NOTE: glare on the bio page.';
const REASON = 'Upload the full passport bio page.';

const PDF = new TextEncoder().encode(
  '%PDF-1.4\n% SYNTHETIC TEST FILE, NOT A REAL DOCUMENT\n%%EOF\n',
);
const PDF_SHA = createHash('sha256').update(PDF).digest('hex');
const NOT_A_PDF = new TextEncoder().encode(
  'SYNTHETIC: plain text pretending to be a PDF file.\n',
);

class Jar {
  private store = new Map<string, string>();
  take(res: Response) {
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const i = pair.indexOf('=');
      const value = pair.slice(i + 1);
      if (value) this.store.set(pair.slice(0, i), value);
      else this.store.delete(pair.slice(0, i));
    }
  }
  header() {
    return [...this.store].map(([k, v]) => `${k}=${v}`).join('; ');
  }
}

// Own client IP per call so login rate-limit buckets never mix.
function ip() {
  return `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 250))
    .join('.')}`;
}

type Opts = { body?: unknown; key?: string };

async function call(jar: Jar | null, method: string, path: string,
  opts: Opts = {}) {
  const headers: Record<string, string> = {
    Origin: APP, 'X-Forwarded-For': ip(),
  };
  if (jar) headers.Cookie = jar.header();
  if (opts.key) headers['Idempotency-Key'] = opts.key;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(APP + path, {
    method, headers, redirect: 'manual',
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  jar?.take(res);
  const text = await res.text();
  return {
    status: res.status, text,
    json: text ? JSON.parse(text) : null,
  };
}

async function signIn(email: string, portal: string,
  password = PASSWORD) {
  const jar = new Jar();
  const res = await call(jar, 'POST', '/api/auth/sign-in',
    { body: { email, password, portal } });
  if (res.status !== 200) throw new Error(`sign-in failed: ${email}`);
  return jar;
}

async function signOut(jar: Jar) {
  expect((await call(jar, 'POST', '/api/auth/sign-out', { body: {} }))
    .status).toBe(204);
}

type Item = {
  requirementId: string; documentType: string; stage: string;
  isRequired: boolean; status: string; reviewOutcome: string;
  workerReason: string | null; canUpload: boolean;
  currentFile: { id: string; versionNo: number } | null;
};

function itemOf(items: Item[], type: string) {
  const item = items.find((i) => i.documentType === type);
  if (!item) throw new Error(`no ${type} item`);
  return item;
}

// Start, send the bytes the way the browser does, complete.
async function upload(jar: Jar, email: string, appId: string,
  requirementId: string, bytes: Uint8Array = PDF) {
  const start = await call(jar, 'POST',
    `/api/applications/${appId}/requirements/${requirementId}/uploads`, {
      key: `up-${randomUUID()}`,
      body: {
        fileName: 'synthetic.pdf', mime: 'application/pdf',
        sizeBytes: bytes.length,
      },
    });
  expect(start.status).toBe(201);
  const browser = anonClient();
  await browser.auth.signInWithPassword({
    email, password: WORKER_PASSWORD,
  });
  const { error } = await browser.storage.from('credentials')
    .uploadToSignedUrl(start.json.upload.path, start.json.upload.token,
      bytes, { contentType: 'application/pdf' });
  if (error) throw new Error('byte upload failed');
  const done = await call(jar, 'POST',
    `/api/files/${start.json.fileId}/complete`, { body: {} });
  return { fileId: start.json.fileId as string, done };
}

// Stands in for the scanner (OD-08), which calls this as the service
// role with the hash it measured.
async function scanClean(fileId: string) {
  const { error } = await serviceClient().rpc('scan_record_result', {
    p_file_id: fileId, p_result: 'clean', p_sha256: PDF_SHA,
  });
  if (error) throw new Error('scan result not recorded');
}

async function countRows(table: string, column: string, value: string) {
  const { count, error } = await serviceClient().from(table)
    .select('id', { count: 'exact', head: true }).eq(column, value);
  if (error) throw new Error(`count failed on ${table}`);
  return count;
}

describe('acceptance: first release (assignment section 8)', () => {
  let email: string;
  let workerId: string;
  let worker: Jar;
  let admin: Jar;
  let reviewer: Jar;
  let appId: string;
  let version: number;
  const req: Record<string, string> = {};
  const file: Record<string, string> = {};
  const submitKey = `cred-submit-${randomUUID()}`;
  const sendBackKey = `send-back-${randomUUID()}`;

  beforeAll(async () => {
    email = `accept.${randomUUID().slice(0, 8)}@example.test`;
    const { data, error } = await serviceClient().auth.admin.createUser({
      email, password: WORKER_PASSWORD, email_confirm: true,
    });
    if (error || !data.user) throw new Error('could not create worker');
    workerId = data.user.id;
    [worker, admin, reviewer] = await Promise.all([
      signIn(email, 'worker', WORKER_PASSWORD),
      signIn(EMAILS.admin, 'ops'),
      signIn(EMAILS.reviewerAssigned, 'ops'),
    ]);
  });

  describe('1. save, resume, intake, submit credentials', () => {
    it('saves a draft and resumes it after signing in again',
      async () => {
        expect((await call(worker, 'PUT', '/api/worker/profile', {
          body: {
            firstName: 'Synthetic', middleName: null,
            lastName: 'Acceptance', dateOfBirth: '1990-01-01',
            nationality: 'PH', addressText: null,
          },
        })).status).toBe(200);
        const created = await call(worker, 'POST', '/api/applications', {
          body: { profession: 'nurse', destination: 'DE',
            source: 'direct' },
        });
        expect(created.status).toBe(201);
        appId = created.json.id;
        const saved = await call(worker, 'PATCH',
          `/api/applications/${appId}/intake`, {
            body: {
              expectedVersion: created.json.version,
              answers: { licenseStatus: 'licensed',
                licenseNumber: 'SYNTH-42', yearsExperience: 3.5,
                englishLevel: 'B2' },
            },
          });
        expect(saved.status).toBe(200);

        await signOut(worker);
        worker = await signIn(email, 'worker', WORKER_PASSWORD);
        const list = await call(worker, 'GET', '/api/applications');
        expect(list.json).toEqual([
          expect.objectContaining({ id: appId, status: 'draft' }),
        ]);
        const intake = await call(worker, 'GET',
          `/api/applications/${appId}/intake`);
        expect(intake.json.eligibility).toMatchObject({
          licenseStatus: 'licensed', licenseNumber: 'SYNTH-42',
          yearsExperience: 3.5, englishLevel: 'B2',
        });
        version = intake.json.application.version;
      });

    it('uploads the ID, submits intake once, and Ops approves it',
      async () => {
        const vault = await call(worker, 'GET',
          `/api/applications/${appId}/credentials`);
        const id = itemOf(vault.json.items, 'ph_gov_id');
        const up = await upload(worker, email, appId, id.requirementId);
        expect(up.done.status).toBe(200);
        await scanClean(up.fileId);

        const key = `intake-${randomUUID()}`;
        const path = `/api/applications/${appId}/intake/submit`;
        const first = await call(worker, 'POST', path,
          { key, body: { expectedVersion: version } });
        expect(first.status).toBe(200);
        const again = await call(worker, 'POST', path,
          { key, body: { expectedVersion: version } });
        expect(again.json).toMatchObject({
          submissionId: first.json.submissionId, replayed: true,
        });
        version = first.json.version;

        expect((await call(admin, 'POST',
          `/api/applications/${appId}/intake/assign`,
          { body: { reviewerId: REVIEWER } })).status).toBe(200);
        const started = await call(reviewer, 'POST',
          `/api/applications/${appId}/intake/start-review`,
          { body: { expectedVersion: version } });
        expect(started.status).toBe(200);
        const approved = await call(reviewer, 'POST',
          `/api/applications/${appId}/intake/decision`, {
            key: `approve-${randomUUID()}`,
            body: { expectedVersion: started.json.version,
              decision: 'approve' },
          });
        expect(approved.status).toBe(200);
      });

    it('submits every required credential once', async () => {
      let vault = await call(worker, 'GET',
        `/api/applications/${appId}/credentials`);
      expect(vault.json.application).toMatchObject({
        stage: 'credentials', status: 'draft',
      });
      const required = (vault.json.items as Item[]).filter(
        (i) => i.stage === 'credentials' && i.isRequired);
      expect(required.length).toBeGreaterThan(0);
      for (const item of required) {
        req[item.documentType] = item.requirementId;
        const up = await upload(worker, email, appId, item.requirementId);
        expect(up.done.status).toBe(200);
        file[item.documentType] = up.fileId;
        await scanClean(up.fileId);
      }
      expect(req.passport).toBeTruthy();

      vault = await call(worker, 'GET',
        `/api/applications/${appId}/credentials`);
      expect(vault.json.blockingDocumentTypes).toEqual([]);
      const path = `/api/applications/${appId}/credentials/submit`;
      const body = { expectedVersion: vault.json.application.version };
      const first = await call(worker, 'POST', path,
        { key: submitKey, body });
      expect(first.status).toBe(200);
      version = first.json.version;
      expect(first.json.replayed).toBe(false);
    });
  });

  describe('4. others are denied while the case is open', () => {
    beforeAll(async () => {
      expect((await call(admin, 'POST',
        `/api/applications/${appId}/credentials/assign`,
        { body: { reviewerId: REVIEWER } })).status).toBe(200);
      const started = await call(reviewer, 'POST',
        `/api/applications/${appId}/credentials/start-review`,
        { body: { expectedVersion: version } });
      expect(started.status).toBe(200);
      version = started.json.version;
    });

    it.each([
      ['another worker', EMAILS.workerB, 'worker'],
      ['an unrelated employer', EMAILS.employer, 'employer'],
      ['an unassigned reviewer', EMAILS.reviewerOther, 'ops'],
    ])('%s gets 404 on records, files and decisions',
      async (_who, who, portal) => {
        const jar = await signIn(who, portal);
        const base = `/api/applications/${appId}`;
        const reads = [
          base, `${base}/intake`, `${base}/credentials`,
          `${base}/credentials/review`,
          `${base}/requirements/${req.passport}/files`,
        ];
        for (const path of reads) {
          const res = await call(jar, 'GET', path);
          // Ops-only routes answer a worker or employer 403 before
          // any lookup, which leaks nothing; everything else is 404.
          expect([403, 404]).toContain(res.status);
          if (portal === 'ops' || !path.endsWith('/review')) {
            expect(res.status).toBe(404);
          }
          expect(res.text).not.toContain('Synthetic');
        }
        const link = await call(jar, 'POST',
          `/api/files/${file.passport}/signed-url`, { body: {} });
        expect(link.status).toBe(404);
        const decide = await call(jar, 'POST',
          `${base}/requirements/${req.passport}/decision`, {
            key: `deny-${randomUUID()}`,
            body: { expectedVersion: 1, fileId: file.passport,
              decision: 'verify', documentIssuedOn: '2024-06-01' },
          });
        expect([403, 404]).toContain(decide.status);
        if (portal === 'ops') expect(decide.status).toBe(404);
      });

    it('the assigned reviewer and the owner can open the file',
      async () => {
        for (const jar of [reviewer, worker]) {
          const link = await call(jar, 'POST',
            `/api/files/${file.passport}/signed-url`, { body: {} });
          expect(link.status).toBe(200);
          expect(link.json.expiresInSeconds).toBeLessThanOrEqual(60);
        }
      });
  });

  describe('2. correction request and resubmission', () => {
    let firstDecisionId: string;

    it('the reviewer verifies all but the passport, which goes back',
      async () => {
        const base = `/api/applications/${appId}`;
        const review = await call(reviewer, 'GET',
          `${base}/credentials/review`);
        expect(review.status).toBe(200);
        for (const item of review.json.items) {
          if (!req[item.documentType] || item.documentType === 'passport') {
            continue;
          }
          const res = await call(reviewer, 'POST',
            `${base}/requirements/${item.requirementId}/decision`, {
              key: `verify-${randomUUID()}`,
              body: { expectedVersion: item.credentialVersion,
                fileId: item.currentFile.id, decision: 'verify',
                documentIssuedOn: '2024-06-01',
                documentExpiresOn: '2034-05-31' },
            });
          expect(res.status).toBe(200);
        }
        const passport = itemOf(
          (await call(reviewer, 'GET', `${base}/credentials/review`))
            .json.items, 'passport') as Item & {
          credentialVersion: number;
        };
        const body = { expectedVersion: passport.credentialVersion,
          fileId: file.passport, decision: 'request_resubmission',
          workerReason: REASON, internalNote: NOTE };
        const sent = await call(reviewer, 'POST',
          `${base}/requirements/${req.passport}/decision`,
          { key: sendBackKey, body });
        expect(sent.status).toBe(200);
        expect(sent.json).toMatchObject({
          reviewOutcome: 'resubmission_requested',
          applicationStatus: 'action_required', replayed: false,
        });
        firstDecisionId = sent.json.decisionId;
      });

    it('the worker sees the reason, never the internal note',
      async () => {
        const vault = await call(worker, 'GET',
          `/api/applications/${appId}/credentials`);
        expect(vault.json.application.status).toBe('action_required');
        const passport = itemOf(vault.json.items, 'passport');
        expect(passport).toMatchObject({
          status: 'needs_correction', workerReason: REASON,
          canUpload: true,
        });
        expect(vault.text).not.toContain(NOTE);
        const intake = await call(worker, 'GET',
          `/api/applications/${appId}/intake`);
        expect(intake.text).not.toContain(NOTE);
        const files = await call(worker, 'GET',
          `/api/applications/${appId}/requirements/${req.passport}/files`);
        expect(files.text).not.toContain(NOTE);
        // Only the item sent back takes a new file.
        const other = Object.keys(req).find((t) => t !== 'passport')!;
        const closed = await call(worker, 'POST',
          `/api/applications/${appId}/requirements/${req[other]}/uploads`,
          { key: `up-${randomUUID()}`, body: {
            fileName: 'synthetic.pdf', mime: 'application/pdf',
            sizeBytes: PDF.length } });
        expect(closed.status).toBe(409);
        expect(closed.json.error.details.reason).toBe('item_closed');
      });

    it('5. a retried decision is one decision and one notification',
      async () => {
        const passport = (await call(reviewer, 'GET',
          `/api/applications/${appId}/credentials/review`)).json.items
          .find((i: Item) => i.documentType === 'passport');
        const again = await call(reviewer, 'POST',
          `/api/applications/${appId}/requirements/${req.passport}`
          + '/decision', {
            key: sendBackKey,
            body: { expectedVersion: passport.credentialVersion - 1,
              fileId: file.passport, decision: 'request_resubmission',
              workerReason: REASON, internalNote: NOTE },
          });
        expect(again.status).toBe(200);
        expect(again.json).toMatchObject({
          decisionId: firstDecisionId, replayed: true,
        });
        expect(await countRows('review_decisions', 'idempotency_key',
          sendBackKey)).toBe(1);
        const { data } = await serviceClient().from('notifications')
          .select('id').eq('recipient_id', workerId)
          .eq('template', 'credentials.action_required');
        expect(data).toHaveLength(1);
      });

    it('5. a failed upload never shows success, then recovers',
      async () => {
        const bad = await upload(worker, email, appId, req.passport,
          NOT_A_PDF);
        expect(bad.done.status).toBe(409);
        expect(bad.done.json.error.details).toMatchObject({
          reason: 'upload_failed', uploadState: 'failed',
        });
        let vault = await call(worker, 'GET',
          `/api/applications/${appId}/credentials`);
        let passport = itemOf(vault.json.items, 'passport');
        expect(passport.status).toBe('upload_failed');
        expect(passport.canUpload).toBe(true);
        expect(['checking', 'ready', 'verified'])
          .not.toContain(passport.status);

        const good = await upload(worker, email, appId, req.passport);
        expect(good.done.status).toBe(200);
        expect(good.done.json.uploadState).toBe('uploaded');
        file.passportV2 = good.fileId;
        await scanClean(good.fileId);
        vault = await call(worker, 'GET',
          `/api/applications/${appId}/credentials`);
        passport = itemOf(vault.json.items, 'passport');
        expect(passport.currentFile?.id).toBe(good.fileId);
        expect(passport.status).toBe('ready');
      });

    it('5. resubmits once; a retry is a replay', async () => {
      const vault = await call(worker, 'GET',
        `/api/applications/${appId}/credentials`);
      const path = `/api/applications/${appId}/credentials/submit`;
      const key = `resubmit-${randomUUID()}`;
      const body = { expectedVersion: vault.json.application.version };
      const first = await call(worker, 'POST', path, { key, body });
      expect(first.status).toBe(200);
      const again = await call(worker, 'POST', path, { key, body });
      expect(again.json).toMatchObject({
        submissionId: first.json.submissionId, replayed: true,
      });
      // The first submit key, retried now, does not open a new round.
      const stale = await call(worker, 'POST', path, {
        key: submitKey,
        body: { expectedVersion: 1 },
      });
      if (stale.status === 200) expect(stale.json.replayed).toBe(true);
      else expect(stale.status).toBe(409);
      expect(await countRows('submissions', 'application_id', appId))
        .toBe(3);
    });
  });

  describe('3. review the replacement, same result after sign-in', () => {
    it('a stale version loses; the reviewer verifies the new file',
      async () => {
        const base = `/api/applications/${appId}`;
        const app = await call(worker, 'GET', base);
        expect(app.json.status).toBe('submitted');
        const started = await call(reviewer, 'POST',
          `${base}/credentials/start-review`,
          { body: { expectedVersion: app.json.version } });
        expect(started.status).toBe(200);
        const review = await call(reviewer, 'GET',
          `${base}/credentials/review`);
        const passport = review.json.items.find(
          (i: Item) => i.documentType === 'passport');
        expect(passport.currentFile.id).toBe(file.passportV2);
        expect(passport.reviewOutcome).toBe('pending_review');
        expect(passport.decisions[0].internalNote).toBe(NOTE);

        const body = { fileId: file.passportV2, decision: 'verify',
          documentIssuedOn: '2024-06-01',
          documentExpiresOn: '2034-05-31' };
        const stale = await call(reviewer, 'POST',
          `${base}/requirements/${req.passport}/decision`, {
            key: `stale-${randomUUID()}`,
            body: { ...body,
              expectedVersion: passport.credentialVersion - 1 },
          });
        expect(stale.status).toBe(409);
        expect(stale.json.error.details.reason).toBe('version_mismatch');

        const done = await call(reviewer, 'POST',
          `${base}/requirements/${req.passport}/decision`, {
            key: `verify-${randomUUID()}`,
            body: { ...body,
              expectedVersion: passport.credentialVersion },
          });
        expect(done.status).toBe(200);
        expect(done.json).toMatchObject({
          reviewOutcome: 'verified', applicationStatus: 'verified',
        });
      });

    it('both accounts see the same result after signing in again',
      async () => {
        await signOut(worker);
        await signOut(admin);
        await signOut(reviewer);
        worker = await signIn(email, 'worker', WORKER_PASSWORD);
        admin = await signIn(EMAILS.admin, 'ops');
        reviewer = await signIn(EMAILS.reviewerAssigned, 'ops');

        const mine = await call(worker, 'GET',
          `/api/applications/${appId}/credentials`);
        expect(mine.json.application.status).toBe('verified');
        const outcomes = (mine.json.items as Item[])
          .filter((i) => req[i.documentType])
          .map((i) => i.reviewOutcome);
        expect(new Set(outcomes)).toEqual(new Set(['verified']));
        expect(mine.text).not.toContain(NOTE);

        // The case is closed, so the reviewer's access ended (by
        // design); the ops admin holds the record.
        expect((await call(reviewer, 'GET',
          `/api/applications/${appId}/credentials/review`)).status)
          .toBe(404);
        const theirs = await call(admin, 'GET',
          `/api/applications/${appId}/credentials/review`);
        expect(theirs.status).toBe(200);
        expect(theirs.json.application.status).toBe('verified');
        const passport = theirs.json.items.find(
          (i: Item) => i.documentType === 'passport');
        expect(passport.reviewOutcome).toBe('verified');
        expect(passport.currentFile.id).toBe(file.passportV2);
      });
  });
});
