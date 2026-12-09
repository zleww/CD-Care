import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  APP_A, createWorker, EMAILS, need, PASSWORD,
} from './env';

// Black-box tests against a running app (`npm run build && npm start`)
// backed by local Supabase. Covers cookies, proxy gating and the
// email confirmation round trip.

const APP = need('APP_URL');
const MAIL = need('MAILPIT_URL');

class Jar {
  private store = new Map<string, string>();
  take(res: Response) {
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i);
      const value = pair.slice(i + 1);
      if (value) this.store.set(name, value);
      else this.store.delete(name);
    }
  }
  header() {
    return [...this.store].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  has(prefix: string) {
    return [...this.store.keys()].some((k) => k.startsWith(prefix));
  }
}

// Each test gets its own client IP so rate-limit buckets do not mix.
function ip() {
  return `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 250))
    .join('.')}`;
}

async function post(path: string, body: unknown, opts: {
  jar?: Jar; origin?: string | null; ip?: string;
} = {}) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Forwarded-For': opts.ip ?? ip(),
  };
  if (opts.origin !== null) headers.Origin = opts.origin ?? APP;
  if (opts.jar) headers.Cookie = opts.jar.header();
  const res = await fetch(APP + path, {
    method: 'POST', headers, body: JSON.stringify(body),
    redirect: 'manual',
  });
  opts.jar?.take(res);
  return res;
}

async function get(path: string, jar?: Jar) {
  const res = await fetch(APP + path, {
    headers: jar ? { Cookie: jar.header() } : {},
    redirect: 'manual',
  });
  jar?.take(res);
  return res;
}

async function signIn(email: string, portal: string) {
  const jar = new Jar();
  const res = await post('/api/auth/sign-in',
    { email, password: PASSWORD, portal }, { jar });
  return { jar, res };
}

describe('sign-in API: denials first', () => {
  it('rejects a request without a same-site Origin', async () => {
    const res = await post('/api/auth/sign-in', {
      email: EMAILS.workerA, password: PASSWORD, portal: 'worker',
    }, { origin: null });
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('bad_origin');
  });

  it('rejects malformed input with field errors', async () => {
    const res = await post('/api/auth/sign-in',
      { email: 'not-an-email', password: '', portal: 'admin' });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('validation_error');
    expect(Object.keys(body.error.details)).toEqual(
      expect.arrayContaining(['email', 'password', 'portal']));
  });

  it('gives one answer for wrong password and unknown email',
    async () => {
      const a = await post('/api/auth/sign-in', {
        email: EMAILS.workerA, password: 'wrong-pass', portal: 'worker',
      });
      const b = await post('/api/auth/sign-in', {
        email: 'nobody@example.test', password: 'x', portal: 'worker',
      });
      expect(a.status).toBe(401);
      expect(b.status).toBe(401);
      expect(await a.json()).toEqual(await b.json());
    });

  it.each([
    [EMAILS.workerA, 'ops'],
    [EMAILS.workerA, 'employer'],
    [EMAILS.employer, 'ops'],
    [EMAILS.reviewerOther, 'worker'],
    [EMAILS.admin, 'employer'],
  ])('%s cannot use the %s portal and keeps no session',
    async (email, portal) => {
      const { jar, res } = await signIn(email, portal);
      expect(res.status).toBe(403);
      expect((await res.json()).error.code).toBe('wrong_portal');
      expect(jar.has('sb-')).toBe(false);
    });

  it('locks one email on one IP for 5 minutes after 5 wrong tries',
    async () => {
      const email = `limit-${randomUUID()}@example.test`;
      const from = ip();
      const statuses: number[] = [];
      for (let i = 0; i < 6; i++) {
        const res = await post('/api/auth/sign-in',
          { email, password: 'x', portal: 'worker' }, { ip: from });
        statuses.push(res.status);
        if (i === 4) {
          expect(res.headers.get('Retry-After')).toBe('300');
          expect((await res.json()).error.message)
            .toBe('Too many wrong attempts. Try again in 5 minutes.');
        }
      }
      expect(statuses).toEqual([401, 401, 401, 401, 429, 429]);
      // Another IP is not locked out.
      const other = await post('/api/auth/sign-in',
        { email, password: 'x', portal: 'worker' });
      expect(other.status).toBe(401);
    });

  it('clears the wrong-try count after a right password', async () => {
    const from = ip();
    const wrong = () => post('/api/auth/sign-in', {
      email: EMAILS.workerA, password: 'x', portal: 'worker',
    }, { ip: from });
    for (let i = 0; i < 4; i++) expect((await wrong()).status).toBe(401);
    const right = await post('/api/auth/sign-in', {
      email: EMAILS.workerA, password: PASSWORD, portal: 'worker',
    }, { ip: from });
    expect(right.status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await wrong()).status).toBe(401);
  });
});

describe('sessions and cookies', () => {
  it('sets HttpOnly, SameSite=Lax auth cookies', async () => {
    const { res } = await signIn(EMAILS.workerA, 'worker');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ redirectTo: '/dashboard/worker' });
    const auth = res.headers.getSetCookie()
      .filter((c) => c.startsWith('sb-'));
    expect(auth.length).toBeGreaterThan(0);
    for (const c of auth) {
      expect(c).toMatch(/HttpOnly/i);
      expect(c).toMatch(/SameSite=Lax/i);
    }
  });

  it.each([
    ['worker', EMAILS.workerA, '/dashboard/worker'],
    ['ops', EMAILS.reviewerAssigned, '/dashboard/ops'],
    ['ops', EMAILS.admin, '/dashboard/ops'],
    ['employer', EMAILS.employer, '/dashboard/healthcare'],
  ])('%s portal: %s lands on %s', async (portal, email, home) => {
    const { jar, res } = await signIn(email, portal);
    expect((await res.json()).redirectTo).toBe(home);
    expect((await get(home, jar)).status).toBe(200);
  });

  it('sign-out revokes the session', async () => {
    const { jar } = await signIn(EMAILS.workerA, 'worker');
    const stale = jar.header();
    const out = await post('/api/auth/sign-out', {}, { jar });
    expect(out.status).toBe(204);
    const res = await fetch(`${APP}/api/applications/${APP_A}`, {
      headers: { Cookie: stale },
    });
    expect(res.status).toBe(401);
  });

  it('sign-out ends only this device (D-10)', async () => {
    const phone = (await signIn(EMAILS.workerB, 'worker')).jar;
    const laptop = (await signIn(EMAILS.workerB, 'worker')).jar;
    const stale = phone.header();
    expect((await post('/api/auth/sign-out', {}, { jar: phone }))
      .status).toBe(204);
    const gone = await fetch(`${APP}/api/applications`,
      { headers: { Cookie: stale } });
    expect(gone.status).toBe(401);
    expect((await get('/api/applications', laptop)).status).toBe(200);
  });
});

describe('proxy gating', () => {
  it.each([
    ['/dashboard/worker', '/login'],
    ['/dashboard/worker/upload-credentials', '/login'],
    ['/dashboard/ops', '/dashboard/ops/login'],
    ['/dashboard/ops/applicants/x', '/dashboard/ops/login'],
    ['/dashboard/healthcare', '/dashboard/healthcare/login'],
  ])('anonymous %s -> %s', async (path, login) => {
    const res = await get(path);
    expect(res.status).toBe(307);
    const to = new URL(res.headers.get('location')!, APP);
    expect(to.pathname).toBe(login);
    expect(to.searchParams.get('next')).toBe(path);
  });

  it.each([
    '/', '/login', '/dashboard/worker/registration',
    '/dashboard/ops/login', '/dashboard/healthcare/login',
    '/dashboard/healthcare/signup',
  ])('public page %s stays open', async (path) => {
    expect((await get(path)).status).toBe(200);
  });

  it.each([
    [EMAILS.workerA, 'worker', '/dashboard/ops', '/dashboard/worker'],
    [EMAILS.workerA, 'worker', '/dashboard/healthcare',
      '/dashboard/worker'],
    [EMAILS.employer, 'employer', '/dashboard/ops',
      '/dashboard/healthcare'],
    [EMAILS.reviewerOther, 'ops', '/dashboard/worker',
      '/dashboard/ops'],
  ])('%s (%s portal) opening %s goes to %s',
    async (email, portal, path, home) => {
    const { jar } = await signIn(email, portal);
    const res = await get(path, jar);
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get('location')!, APP).pathname).toBe(home);
  });
});

describe('application API', () => {
  it.each([
    ['another worker', EMAILS.workerB, 'worker', 404],
    ['an unrelated employer', EMAILS.employer, 'employer', 404],
    ['an unassigned reviewer', EMAILS.reviewerOther, 'ops', 404],
    ['the owner', EMAILS.workerA, 'worker', 200],
    ['the assigned reviewer', EMAILS.reviewerAssigned, 'ops', 200],
  ])('%s gets %s', async (_l, email, portal, status) => {
    const { jar } = await signIn(email, portal);
    const res = await get(`/api/applications/${APP_A}`, jar);
    expect(res.status).toBe(status);
  });

  it('anonymous gets 401', async () => {
    expect((await get(`/api/applications/${APP_A}`)).status).toBe(401);
  });
});

describe('worker sign-up with email confirmation', () => {
  it('rejects a weak password', async () => {
    const res = await post('/api/auth/sign-up', {
      email: `weak-${randomUUID()}@example.test`,
      password: 'short', displayName: 'Test',
    });
    expect(res.status).toBe(400);
  });

  it('signs up, confirms by email, then reaches profile setup',
    async () => {
      const email = `new-${randomUUID().slice(0, 8)}@example.test`;
      const jar = new Jar();
      const res = await post('/api/auth/sign-up', {
        email, password: 'Synthetic-Pass1', displayName: 'New Worker',
      }, { jar });
      expect(res.status).toBe(202);

      // Not confirmed yet: sign-in is refused.
      const early = await post('/api/auth/sign-in', {
        email, password: 'Synthetic-Pass1', portal: 'worker',
      });
      expect(early.status).toBe(403);
      expect((await early.json()).error.code)
        .toBe('email_not_confirmed');

      const link = await confirmationLink(email);
      const verify = await fetch(link, { redirect: 'manual' });
      const callback = verify.headers.get('location')!;
      expect(new URL(callback).pathname).toBe('/auth/callback');

      const done = await get(
        callback.replace(new URL(callback).origin, ''), jar);
      expect(done.status).toBe(307);
      const to = new URL(done.headers.get('location')!);
      expect(to.pathname).toBe('/dashboard/worker/profile-setup');
      expect(jar.has('sb-')).toBe(true);
      expect((await get(to.pathname, jar)).status).toBe(200);
    });
});

describe('password reset (OD-20)', () => {
  it('gives the same answer for an unknown email', async () => {
    const res = await post('/api/auth/password-reset', {
      email: `nobody-${randomUUID()}@example.test`, portal: 'worker',
    });
    expect(res.status).toBe(202);
  });

  it('refuses a new password without a reset session', async () => {
    const res = await post('/api/auth/password',
      { password: 'Another-Pass12' });
    expect(res.status).toBe(401);
  });

  it('refuses a new password from a normal signed-in session',
    async () => {
      const email = `nr-${randomUUID().slice(0, 8)}@example.test`;
      await createWorker({
        email, password: 'Synthetic-Pass1', email_confirm: true,
      });
      const jar = new Jar();
      await post('/api/auth/sign-in', {
        email, password: 'Synthetic-Pass1', portal: 'worker',
      }, { jar });
      const res = await post('/api/auth/password',
        { password: 'Another-Pass12' }, { jar });
      expect(res.status).toBe(403);
    });

  it('emails a link, sets a new password, signs out every device',
    async () => {
      const email = `reset-${randomUUID().slice(0, 8)}@example.test`;
      const oldPass = 'Synthetic-Pass1';
      const newPass = 'Fresh-Synthetic2';
      await createWorker({ email, password: oldPass, email_confirm: true });

      const other = new Jar();
      const first = await post('/api/auth/sign-in', {
        email, password: oldPass, portal: 'worker',
      }, { jar: other });
      expect(first.status).toBe(200);

      const jar = new Jar();
      const res = await post('/api/auth/password-reset',
        { email, portal: 'worker' }, { jar });
      expect(res.status).toBe(202);

      const link = await confirmationLink(email);
      const verify = await fetch(link, { redirect: 'manual' });
      const callback = verify.headers.get('location')!;
      const landed = await get(
        callback.replace(new URL(callback).origin, ''), jar);
      const to = new URL(landed.headers.get('location')!);
      expect(to.pathname).toBe('/reset-password');
      expect(to.searchParams.get('portal')).toBe('worker');

      const weak = await post('/api/auth/password',
        { password: 'short' }, { jar });
      expect(weak.status).toBe(400);

      const done = await post('/api/auth/password',
        { password: newPass }, { jar });
      expect(done.status).toBe(204);

      const old = await post('/api/auth/sign-in', {
        email, password: oldPass, portal: 'worker',
      });
      expect(old.status).toBe(401);
      const fresh = await post('/api/auth/sign-in', {
        email, password: newPass, portal: 'worker',
      });
      expect(fresh.status).toBe(200);

      // The device signed in before the reset is signed out.
      const stale = await get('/dashboard/worker', other);
      expect(stale.status).toBe(307);
      expect(new URL(stale.headers.get('location')!, APP).pathname)
        .toBe('/login');
    });

  it('answers the same for a quick repeat on a real account',
    async () => {
      const email = `rep-${randomUUID().slice(0, 8)}@example.test`;
      await createWorker({
        email, password: 'Synthetic-Pass1', email_confirm: true,
      });
      const from = ip();
      const codes = [];
      for (let i = 0; i < 2; i++) {
        const res = await post('/api/auth/password-reset',
          { email, portal: 'worker' }, { ip: from });
        codes.push(res.status);
      }
      expect(codes).toEqual([202, 202]);
    });

  it('rate limits reset emails per address', async () => {
    const addr = `rl-${randomUUID()}@example.test`;
    const from = ip();
    const codes = [];
    for (let i = 0; i < 4; i++) {
      const res = await post('/api/auth/password-reset',
        { email: addr, portal: 'worker' }, { ip: from });
      codes.push(res.status);
    }
    expect(codes).toEqual([202, 202, 202, 429]);
  });
});

async function confirmationLink(email: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const search = await fetch(
      `${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    ).then((r) => r.json());
    const id = search.messages?.[0]?.ID;
    if (id) {
      const msg = await fetch(`${MAIL}/api/v1/message/${id}`)
        .then((r) => r.json());
      const m = /href="([^"]+)"/.exec(msg.HTML ?? '');
      if (m) return m[1].replaceAll('&amp;', '&');
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('confirmation email not found');
}

describe('intake API: denials and contracts', () => {
  const APP_B = '00000000-0000-4000-d000-00000000000b';

  async function send(method: string, path: string, body: unknown,
    jar?: Jar, extra: Record<string, string> = {}) {
    return fetch(APP + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Origin: APP,
        ...(jar ? { Cookie: jar.header() } : {}),
        ...extra,
      },
      body: JSON.stringify(body),
      redirect: 'manual',
    });
  }

  it('anonymous gets 401 on the queue and the intake view', async () => {
    expect((await get('/api/ops/intake-queue')).status).toBe(401);
    expect((await get(`/api/applications/${APP_B}/intake`)).status)
      .toBe(401);
  });

  it('a worker gets 403 on the ops queue', async () => {
    const { jar } = await signIn(EMAILS.workerB, 'worker');
    const res = await get('/api/ops/intake-queue', jar);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({
      error: { code: 'forbidden' },
    });
  });

  it.each([
    ['another worker', EMAILS.workerA, 'worker'],
    ['an unrelated employer', EMAILS.employer, 'employer'],
    ['an unassigned reviewer', EMAILS.reviewerOther, 'ops'],
  ])('%s gets 404 on worker B intake', async (_l, email, portal) => {
    const { jar } = await signIn(email, portal);
    expect((await get(`/api/applications/${APP_B}/intake`, jar))
      .status).toBe(404);
    const res = await send('PATCH', `/api/applications/${APP_B}/intake`,
      { expectedVersion: 1, answers: { yearsExperience: 1 } }, jar);
    expect(res.status).toBe(404);
  });

  it('submit needs an Idempotency-Key header', async () => {
    const { jar } = await signIn(EMAILS.workerB, 'worker');
    const res = await send('POST',
      `/api/applications/${APP_B}/intake/submit`,
      { expectedVersion: 1 }, jar);
    expect(res.status).toBe(400);
    expect(res.headers.get('cache-control')).toContain('no-store');
  });

  it('writes from another site are refused', async () => {
    const { jar } = await signIn(EMAILS.workerB, 'worker');
    const res = await send('PATCH', `/api/applications/${APP_B}/intake`,
      { expectedVersion: 1, answers: { yearsExperience: 1 } }, jar,
      { Origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });

  it('invalid draft fields return field errors', async () => {
    const { jar } = await signIn(EMAILS.workerB, 'worker');
    const res = await send('PATCH', `/api/applications/${APP_B}/intake`,
      { expectedVersion: 1, answers: { englishLevel: 'Z9' } }, jar);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: 'validation_error' },
    });
  });

  it('the owner reads the intake view without internal fields',
    async () => {
      const { jar } = await signIn(EMAILS.workerB, 'worker');
      const res = await get(`/api/applications/${APP_B}/intake`, jar);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.application.id).toBe(APP_B);
      expect(body.checklist[0].documentType).toBe('ph_gov_id');
      expect(JSON.stringify(body)).not.toMatch(
        /internalNote|reviewerId|addressText/);
    });
});

describe('vault API: denials and contracts', () => {
  const APP_B = '00000000-0000-4000-d000-00000000000b';
  const FILE_A = '00000000-0000-4000-f000-000000000001';

  async function send(path: string, body: unknown, jar?: Jar,
    extra: Record<string, string> = {}) {
    return fetch(APP + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: APP,
        ...(jar ? { Cookie: jar.header() } : {}),
        ...extra,
      },
      body: JSON.stringify(body),
      redirect: 'manual',
    });
  }

  async function idItemOfB(jar: Jar) {
    const res = await get(`/api/applications/${APP_B}/credentials`, jar);
    const body = await res.json();
    return body.items[0].requirementId as string;
  }

  it('anonymous gets 401 on the checklist and file routes', async () => {
    expect((await get(`/api/applications/${APP_B}/credentials`)).status)
      .toBe(401);
    expect((await send(`/api/files/${FILE_A}/signed-url`, {})).status)
      .toBe(401);
    expect((await send(`/api/files/${FILE_A}/complete`, {})).status)
      .toBe(401);
  });

  it.each([
    ['another worker', EMAILS.workerB, 'worker'],
    ['an unrelated employer', EMAILS.employer, 'employer'],
    ['an unassigned reviewer', EMAILS.reviewerOther, 'ops'],
  ])('%s gets 404 on worker A checklist and file', async (_l, email,
    portal) => {
    const { jar } = await signIn(email, portal);
    expect((await get(`/api/applications/${APP_A}/credentials`, jar))
      .status).toBe(404);
    expect((await send(`/api/files/${FILE_A}/signed-url`, {}, jar))
      .status).toBe(404);
  });

  it('upload start needs a key, a same-site origin and valid fields',
    async () => {
      const { jar } = await signIn(EMAILS.workerB, 'worker');
      const req = await idItemOfB(jar);
      const path = `/api/applications/${APP_B}/requirements/${req}`
        + '/uploads';
      const body = {
        fileName: 'synthetic.pdf', mime: 'application/pdf',
        sizeBytes: 100,
      };
      expect((await send(path, body, jar)).status).toBe(400);
      const key = { 'Idempotency-Key': `http-${randomUUID()}` };
      expect((await send(path, body, jar,
        { ...key, Origin: 'https://evil.example' })).status).toBe(403);
      const bad = await send(path, { ...body, fileName: '../x.pdf' },
        jar, key);
      expect(bad.status).toBe(400);
      const ok = await send(path, body, jar, key);
      expect(ok.status).toBe(201);
      const started = await ok.json();
      expect(started).toMatchObject({
        uploadState: 'initiated', replayed: false,
      });
      expect(started.upload.token).toBeTruthy();
      // Completing without bytes is a failure, never a success.
      const done = await send(`/api/files/${started.fileId}/complete`,
        {}, jar);
      expect(done.status).toBe(409);
      expect(await done.json()).toMatchObject({
        error: { details: { reason: 'upload_failed' } },
      });
    });
});

describe('http: credential review routes', () => {
  const PRC_REQ = async (jar: Jar) => {
    const res = await get(`/api/applications/${APP_A}/credentials/review`,
      jar);
    const body = await res.json();
    return body.items.find(
      (i: { documentType: string }) => i.documentType === 'prc_license',
    );
  };

  async function decide(jar: Jar | undefined, req: string, body: unknown,
    extra: Record<string, string> = {}) {
    return fetch(`${APP}/api/applications/${APP_A}/requirements/${req}`
      + '/decision', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: APP,
        ...(jar ? { Cookie: jar.header() } : {}),
        ...extra,
      },
      body: JSON.stringify(body),
      redirect: 'manual',
    });
  }

  it('anonymous gets 401 on the queue, case view and decision',
    async () => {
      expect((await get('/api/ops/credentials-queue')).status).toBe(401);
      expect((await get(`/api/applications/${APP_A}/credentials/review`))
        .status).toBe(401);
      expect((await decide(undefined, randomUUID(), {
        expectedVersion: 1, fileId: randomUUID(), decision: 'verify',
      }, { 'Idempotency-Key': `http-${randomUUID()}` })).status)
        .toBe(401);
    });

  it('the worker gets 403 on the queue and on their own case view',
    async () => {
      const { jar } = await signIn(EMAILS.workerA, 'worker');
      expect((await get('/api/ops/credentials-queue', jar)).status)
        .toBe(403);
      const view = await get(`/api/applications/${APP_A}/credentials/review`,
        jar);
      expect(view.status).toBe(403);
      expect(await view.text()).not.toContain('internal');
    });

  it('an unassigned reviewer gets 404 on the case and decision',
    async () => {
      const { jar } = await signIn(EMAILS.reviewerOther, 'ops');
      expect((await get(`/api/applications/${APP_A}/credentials/review`,
        jar)).status).toBe(404);
      const res = await decide(jar, randomUUID(), {
        expectedVersion: 1, fileId: randomUUID(), decision: 'verify',
      }, { 'Idempotency-Key': `http-${randomUUID()}` });
      expect(res.status).toBe(404);
    });

  it('the assigned reviewer sees notes; decisions validate input',
    async () => {
      const { jar } = await signIn(EMAILS.reviewerAssigned, 'ops');
      const queue = await get('/api/ops/credentials-queue', jar);
      expect(queue.status).toBe(200);
      const view = await get(
        `/api/applications/${APP_A}/credentials/review`, jar);
      expect(view.status).toBe(200);
      expect(await view.text()).toContain('SYNTHETIC internal note');

      const item = await PRC_REQ(jar);
      const body = {
        expectedVersion: item.credentialVersion,
        fileId: item.currentFile.id, decision: 'reject',
      };
      // No key, then no reason: nothing is written.
      expect((await decide(jar, item.requirementId, body)).status)
        .toBe(400);
      const noReason = await decide(jar, item.requirementId, body,
        { 'Idempotency-Key': `http-${randomUUID()}` });
      expect(noReason.status).toBe(400);
      const stale = await decide(jar, item.requirementId, {
        ...body, expectedVersion: item.credentialVersion + 5,
        workerReason: 'SYNTHETIC reason',
      }, { 'Idempotency-Key': `http-${randomUUID()}` });
      expect(stale.status).toBe(409);
      expect(await stale.json()).toMatchObject({
        error: { details: { reason: 'version_mismatch' } },
      });
    });
});

describe('http: escalation, rejection and reconsideration routes', () => {
  async function postJson(path: string, body: unknown, jar?: Jar,
    extra: Record<string, string> = {}) {
    return fetch(APP + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: APP,
        ...(jar ? { Cookie: jar.header() } : {}),
        ...extra,
      },
      body: JSON.stringify(body),
      redirect: 'manual',
    });
  }
  const key = () => ({ 'Idempotency-Key': `http-${randomUUID()}` });
  const reject = {
    expectedVersion: 1, reasonCode: 'forgery_confirmed',
    workerReason: 'SYNTHETIC reason',
  };

  it('anonymous gets 401 on every new route', async () => {
    expect((await postJson(`/api/applications/${APP_A}/file-access`,
      { reason: 'SYNTHETIC escalation' })).status).toBe(401);
    expect((await postJson(
      `/api/applications/${APP_A}/credentials/reject`, reject,
      undefined, key())).status).toBe(401);
    expect((await get(`/api/applications/${APP_A}/reconsideration`))
      .status).toBe(401);
    expect((await postJson(`/api/reconsiderations/${randomUUID()}`
      + '/decision', {
      expectedVersion: 1, outcome: 'upheld', reason: 'SYNTHETIC',
    }, undefined, key())).status).toBe(401);
  });

  it('workers and unassigned reviewers cannot reject or escalate',
    async () => {
      const w = await signIn(EMAILS.workerA, 'worker');
      expect((await postJson(
        `/api/applications/${APP_A}/credentials/reject`, reject, w.jar,
        key())).status).toBe(403);
      const o = await signIn(EMAILS.reviewerOther, 'ops');
      expect((await postJson(
        `/api/applications/${APP_A}/credentials/reject`, reject, o.jar,
        key())).status).toBe(404);
      expect((await postJson(`/api/applications/${APP_A}/file-access`,
        { reason: 'SYNTHETIC escalation' }, o.jar)).status).toBe(404);
      const d = await postJson(`/api/reconsiderations/${randomUUID()}`
        + '/decision', {
        expectedVersion: 1, outcome: 'upheld', reason: 'SYNTHETIC',
      }, o.jar, key());
      expect(d.status).toBe(404);
    });

  it('input is validated before anything is written', async () => {
    const a = await signIn(EMAILS.admin, 'ops');
    expect((await postJson(`/api/applications/${APP_A}/file-access`,
      { reason: 'short' }, a.jar)).status).toBe(400);
    expect((await postJson(
      `/api/applications/${APP_A}/credentials/reject`,
      { ...reject, reasonCode: 'looks_odd' }, a.jar, key())).status)
      .toBe(400);
    expect((await postJson(
      `/api/applications/${APP_A}/credentials/reject`, reject, a.jar))
      .status).toBe(400);
  });
});

describe('http: ops console routes', () => {
  it('ops/me reports roles from the server, never to others', async () => {
    expect((await get('/api/ops/me')).status).toBe(401);
    const w = await signIn(EMAILS.workerA, 'worker');
    expect((await get('/api/ops/me', w.jar)).status).toBe(403);

    const r = await signIn(EMAILS.reviewerAssigned, 'ops');
    const rev = await (await get('/api/ops/me', r.jar)).json();
    expect(rev).toMatchObject({
      displayName: 'Reviewer One', isAdmin: false, isReviewer: true,
      canRequestFileAccess: false,
    });
    const a = await signIn(EMAILS.admin, 'ops');
    expect(await (await get('/api/ops/me', a.jar)).json())
      .toMatchObject({ isAdmin: true, canRequestFileAccess: true });
  });

  it('reviewer list is for ops admins and holds reviewers only',
    async () => {
      const r = await signIn(EMAILS.reviewerAssigned, 'ops');
      expect((await get('/api/ops/reviewers', r.jar)).status).toBe(403);
      const w = await signIn(EMAILS.workerA, 'worker');
      expect((await get('/api/ops/reviewers', w.jar)).status).toBe(403);

      const a = await signIn(EMAILS.admin, 'ops');
      const res = await get('/api/ops/reviewers', a.jar);
      expect(res.status).toBe(200);
      const list = await res.json() as {
        userId: string; displayName: string;
      }[];
      expect(list.map((x) => x.displayName))
        .toEqual(['Reviewer One', 'Reviewer Two']);
      expect(Object.keys(list[0]).sort())
        .toEqual(['displayName', 'userId']);
    });
});
