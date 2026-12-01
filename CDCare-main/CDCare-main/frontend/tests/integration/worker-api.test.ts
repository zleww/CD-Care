import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  anonClient,
  EMAILS,
  need,
  PASSWORD,
  serviceClient,
  signedIn,
} from './env';

// Routes added for the worker screens: own notifications and the
// phone on the worker profile. Black box against the running app.
// Synthetic rows only.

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

async function idOf(email: string) {
  const { data } = await serviceClient().auth.admin.listUsers({
    perPage: 200,
  });
  const user = data.users.find((u) => u.email === email);
  if (!user) throw new Error(`no user ${email}`);
  return user.id;
}

async function addNote(recipient: string, template: string) {
  const { data, error } = await serviceClient().from('notifications')
    .insert({
      recipient_id: recipient, channel: 'in_app', template,
      payload: { application_id: randomUUID(), note: 'SYNTHETIC' },
      dedupe_key: `test:${randomUUID()}`,
    }).select('id').single();
  if (error) throw new Error('could not add notification');
  return data.id as string;
}

describe('notifications API', () => {
  let mine: string;
  let theirs: string;
  let worker: string;

  beforeAll(async () => {
    mine = await addNote(await idOf(EMAILS.workerB), 'intake.approved');
    theirs = await addNote(await idOf(EMAILS.workerA),
      'credentials.action_required');
    worker = await signIn(EMAILS.workerB, 'worker');
  });

  it('anonymous gets 401', async () => {
    expect((await call(null, 'GET', '/api/notifications')).status)
      .toBe(401);
    expect((await call(null, 'POST',
      `/api/notifications/${mine}/read`, {})).status).toBe(401);
  });

  it('lists only your own, without the raw payload', async () => {
    const res = await call(worker, 'GET', '/api/notifications');
    expect(res.status).toBe(200);
    const ids = res.json.items.map((n: { id: string }) => n.id);
    expect(ids).toContain(mine);
    expect(ids).not.toContain(theirs);
    const note = res.json.items.find((n: { id: string }) => n.id === mine);
    expect(Object.keys(note).sort()).toEqual(
      ['applicationId', 'createdAt', 'id', 'readAt', 'template']);
    expect(res.json.unread).toBeGreaterThan(0);
  });

  it('someone else\'s or an unknown id is a 404', async () => {
    for (const id of [theirs, randomUUID(), 'not-a-uuid']) {
      expect((await call(worker, 'POST',
        `/api/notifications/${id}/read`, {})).status).toBe(404);
    }
    const { data } = await serviceClient().from('notifications')
      .select('read_at').eq('id', theirs).single();
    expect(data!.read_at).toBeNull();
  });

  it('marks your own read once; a cross-site post is refused',
    async () => {
      expect((await call(worker, 'POST',
        `/api/notifications/${mine}/read`, {},
        'https://evil.example')).status).toBe(403);
      const first = await call(worker, 'POST',
        `/api/notifications/${mine}/read`, {});
      expect(first.status).toBe(200);
      const again = await call(worker, 'POST',
        `/api/notifications/${mine}/read`, {});
      expect(again.json.readAt).toBe(first.json.readAt);
    });
});

describe('worker profile phone', () => {
  const base = {
    firstName: 'Synthetic', middleName: null, lastName: 'Phone',
    dateOfBirth: '1990-01-01', nationality: 'PH', addressText: null,
  };
  let worker: string;

  beforeAll(async () => {
    const email = `phone.${randomUUID().slice(0, 8)}@example.test`;
    const { error } = await serviceClient().auth.admin.createUser({
      email, password: NEW_PASSWORD, email_confirm: true,
    });
    if (error) throw new Error('could not create test user');
    worker = await signIn(email, 'worker', NEW_PASSWORD);
  });

  it('rejects a phone that is not E.164', async () => {
    const res = await call(worker, 'PUT', '/api/worker/profile',
      { ...base, phone: '0917 123 4567' });
    expect(res.status).toBe(400);
  });

  it('stores, keeps and clears the phone', async () => {
    const saved = await call(worker, 'PUT', '/api/worker/profile',
      { ...base, phone: '+639171234567' });
    expect(saved.status).toBe(200);
    expect(saved.json.phone).toBe('+639171234567');
    // Leaving phone out keeps it.
    const kept = await call(worker, 'PUT', '/api/worker/profile', base);
    expect(kept.json.phone).toBe('+639171234567');
    const read = await call(worker, 'GET', '/api/worker/profile');
    expect(read.json.profile.phone).toBe('+639171234567');
    const cleared = await call(worker, 'PUT', '/api/worker/profile',
      { ...base, phone: null });
    expect(cleared.json.phone).toBeNull();
  });

  it('staff cannot use the worker profile route', async () => {
    const staff = await signIn(EMAILS.reviewerOther, 'ops');
    expect((await call(staff, 'GET', '/api/worker/profile')).status)
      .toBe(403);
  });
});

describe('worker profile sex (as on passport)', () => {
  const base = {
    firstName: 'Synthetic', middleName: null, lastName: 'Sex',
    dateOfBirth: '1990-01-01', nationality: 'PH', addressText: null,
  };
  let worker: string;
  let userId: string;

  beforeAll(async () => {
    const email = `sex.${randomUUID().slice(0, 8)}@example.test`;
    const { data, error } = await serviceClient().auth.admin.createUser({
      email, password: NEW_PASSWORD, email_confirm: true,
    });
    if (error) throw new Error('could not create test user');
    userId = data.user.id;
    worker = await signIn(email, 'worker', NEW_PASSWORD);
  });

  it('accepts only male or female', async () => {
    for (const sexOnPassport of ['x', 'MALE', 'other', 1]) {
      const res = await call(worker, 'PUT', '/api/worker/profile',
        { ...base, sexOnPassport });
      expect(res.status).toBe(400);
    }
  });

  it('stores, keeps and clears it', async () => {
    const saved = await call(worker, 'PUT', '/api/worker/profile',
      { ...base, sexOnPassport: 'female' });
    expect(saved.status).toBe(200);
    expect(saved.json.sexOnPassport).toBe('female');
    const changed = await call(worker, 'PUT', '/api/worker/profile',
      { ...base, sexOnPassport: 'male' });
    expect(changed.json.sexOnPassport).toBe('male');
    const kept = await call(worker, 'PUT', '/api/worker/profile', base);
    expect(kept.json.sexOnPassport).toBe('male');
    const read = await call(worker, 'GET', '/api/worker/profile');
    expect(read.json.profile.sexOnPassport).toBe('male');
    const cleared = await call(worker, 'PUT', '/api/worker/profile',
      { ...base, sexOnPassport: null });
    expect(cleared.json.sexOnPassport).toBeNull();
    await call(worker, 'PUT', '/api/worker/profile',
      { ...base, sexOnPassport: 'female' });
  });

  it('staff and other workers cannot read it', async () => {
    const { data } = await serviceClient()
      .from('worker_passport_details').select('sex')
      .eq('user_id', userId).single();
    expect(data!.sex).toBe('female');
    for (const email of [EMAILS.admin, EMAILS.reviewerAssigned,
      EMAILS.workerA]) {
      const c = await signedIn(email);
      const res = await c.from('worker_passport_details')
        .select('user_id, sex');
      expect(res.error).toBeNull();
      expect(res.data).toEqual([]);
      const write = await c.from('worker_passport_details')
        .update({ sex: 'male' }).eq('user_id', userId).select();
      expect(write.data ?? []).toEqual([]);
    }
    const anon = await anonClient().from('worker_passport_details')
      .select('sex');
    expect(anon.data ?? []).toEqual([]);
  });
});
