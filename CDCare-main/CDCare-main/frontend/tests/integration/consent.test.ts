import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { LEGAL_VERSIONS } from '@/lib/legal/versions';
import { RETENTION_RULES } from '@/lib/legal/retention';
import { EMAILS, need, PASSWORD, serviceClient } from './env';

// Launch gate D-11: consent to the privacy notice, Terms and
// processing before any personal data or document is accepted.
// Black box against the running app. Synthetic rows only.

const APP = need('APP_URL');
const NEW_PASSWORD = 'Synthetic-Pass-2026';

function ip() {
  return `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 250))
    .join('.')}`;
}

async function signIn(email: string, portal: string,
  password = PASSWORD) {
  const res = await fetch(`${APP}/api/auth/sign-in`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', Origin: APP,
      'X-Forwarded-For': ip(),
    },
    body: JSON.stringify({ email, password, portal }),
  });
  if (res.status !== 200) throw new Error(`sign-in failed: ${email}`);
  return res.headers.getSetCookie().map((c) => c.split(';')[0])
    .join('; ');
}

async function call(cookie: string | null, method: string, path: string,
  body?: unknown, origin = APP) {
  const headers: Record<string, string> = { Origin: origin };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(APP + path, {
    method, headers, redirect: 'manual',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

const profile = {
  firstName: 'Synthetic', middleName: null, lastName: 'Consent',
  dateOfBirth: '1990-01-01', nationality: 'PH', addressText: null,
};

const current = {
  privacyNotice: LEGAL_VERSIONS.privacy_notice,
  terms: LEGAL_VERSIONS.terms,
  processingConsent: LEGAL_VERSIONS.processing_consent,
};

describe('legal documents and retention match the code', () => {
  it('current versions in the database are the ones the pages show',
    async () => {
      const { data } = await serviceClient().from('legal_documents')
        .select('kind, version').eq('is_current', true);
      const fromDb = Object.fromEntries(
        (data ?? []).map((d) => [d.kind, d.version]));
      expect(fromDb).toEqual(LEGAL_VERSIONS);
    });

  it('retention rules match the privacy notice', async () => {
    const { data, error } = await serviceClient().rpc('retention_report');
    expect(error).toBeNull();
    const rows = (data ?? []) as {
      data_class: string; keep_for: string; action: string;
      status: string; due: number;
    }[];
    expect(rows.map((r) => [r.data_class, r.keep_for, r.action]))
      .toEqual(RETENTION_RULES.map((r) => [
        r.dataClass, r.keepFor, r.action,
      ]));
    for (const r of rows) {
      expect(r.status).toBe('approved');
      expect(Number(r.due)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('consent API', () => {
  let worker: string;

  beforeAll(async () => {
    const email = `consent.${randomUUID().slice(0, 8)}@example.test`;
    const { error } = await serviceClient().auth.admin.createUser({
      email, password: NEW_PASSWORD, email_confirm: true,
    });
    if (error) throw new Error('could not create test user');
    worker = await signIn(email, 'worker', NEW_PASSWORD);
  });

  it('a new worker has not consented', async () => {
    const res = await call(worker, 'GET', '/api/worker/consent');
    expect(res.status).toBe(200);
    expect(res.json.complete).toBe(false);
    expect(res.json.acceptedAt).toBeNull();
    expect(res.json.documents).toHaveLength(3);
  });

  it('refuses profile details before consent', async () => {
    const res = await call(worker, 'PUT', '/api/worker/profile', profile);
    expect(res.status).toBe(403);
    expect(res.json.error.code).toBe('consent_required');
  });

  it('refuses a new application before consent', async () => {
    const res = await call(worker, 'POST', '/api/applications',
      { profession: 'nurse', destination: 'DE', source: 'direct' });
    expect(res.status).toBe(403);
    expect(res.json.error.code).toBe('consent_required');
  });

  it('refuses an outdated version and records nothing', async () => {
    const res = await call(worker, 'POST', '/api/worker/consent',
      { ...current, terms: '2000-01-01-draft' });
    expect(res.status).toBe(409);
    expect(res.json.error.details.reason).toBe('consent_outdated');
    const status = await call(worker, 'GET', '/api/worker/consent');
    expect(status.json.complete).toBe(false);
  });

  it('refuses a cross-site post and unknown fields', async () => {
    const cross = await call(worker, 'POST', '/api/worker/consent',
      current, 'https://evil.example');
    expect(cross.status).toBe(403);
    const extra = await call(worker, 'POST', '/api/worker/consent',
      { ...current, userId: randomUUID() });
    expect(extra.status).toBe(400);
  });

  it('accepts the current versions, then allows the profile',
    async () => {
      const res = await call(worker, 'POST', '/api/worker/consent',
        current);
      expect(res.status).toBe(200);
      expect(res.json.complete).toBe(true);
      expect(res.json.acceptedAt).not.toBeNull();
      const again = await call(worker, 'POST', '/api/worker/consent',
        current);
      expect(again.status).toBe(200);
      const saved = await call(worker, 'PUT', '/api/worker/profile',
        profile);
      expect(saved.status).toBe(200);
    });

  it('withdrawal blocks new details until consent is given again',
    async () => {
      const res = await call(worker, 'POST',
        '/api/worker/consent/withdraw', {});
      expect(res.status).toBe(200);
      expect(res.json.complete).toBe(false);
      const blocked = await call(worker, 'PUT', '/api/worker/profile',
        profile);
      expect(blocked.status).toBe(403);
      // The worker can still read what they gave us.
      const read = await call(worker, 'GET', '/api/worker/profile');
      expect(read.status).toBe(200);
      expect(read.json.profile.lastName).toBe('Consent');
      await call(worker, 'POST', '/api/worker/consent', current);
      const ok = await call(worker, 'PUT', '/api/worker/profile',
        profile);
      expect(ok.status).toBe(200);
    });

  it('anonymous callers get 401', async () => {
    const res = await call(null, 'GET', '/api/worker/consent');
    expect(res.status).toBe(401);
  });

  it('staff cannot read or give worker consent', async () => {
    const admin = await signIn(EMAILS.admin, 'ops');
    const read = await call(admin, 'GET', '/api/worker/consent');
    expect(read.status).toBe(403);
    const write = await call(admin, 'POST', '/api/worker/consent',
      current);
    expect(write.status).toBe(403);
  });

  it('the legal pages are public', async () => {
    for (const path of ['/privacy', '/terms']) {
      const res = await fetch(APP + path, { redirect: 'manual' });
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).toContain('Draft for review');
    }
  });
});
