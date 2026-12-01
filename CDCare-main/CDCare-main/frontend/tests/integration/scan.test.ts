import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Scanner } from '@/server/credentials/scanner';
import {
  scanAndRecord,
  scanPendingFiles,
} from '@/server/credentials/scan-service';
import {
  completeUpload,
  getVault,
  initiateUpload,
} from '@/server/credentials/vault-service';
import { sha256Hex } from '@/server/credentials/file-check';
import { loadActor } from '@/server/identity/load-actor';
import { createApplication } from '@/server/intake/intake-service';
import { saveWorkerProfile } from '@/server/intake/worker-profile';
import { anonClient, need, serviceClient } from './env';

// Malware scan recording (OD-08) against local Supabase. A stand-in
// scanner decides by a marker in the synthetic bytes; the clamd
// protocol itself is covered in tests/unit/scanner.test.ts.

const NEW_PASSWORD = 'Synthetic-Pass-2026';
const APP = need('APP_URL');
const MARKER = 'SYNTHETIC-MALWARE-MARKER';

const fake: Scanner = {
  scan: async (b) => new TextDecoder().decode(b).includes(MARKER)
    ? 'infected' : 'clean',
};
const broken: Scanner = { scan: async () => 'error' };

function pdf(extra = '') {
  return new TextEncoder().encode(
    `%PDF-1.4\n% SYNTHETIC ${randomUUID()} ${extra}\n%%EOF\n`);
}

async function newWorker() {
  const email = `scan.${randomUUID().slice(0, 8)}@example.test`;
  const { error } = await serviceClient().auth.admin.createUser({
    email, password: NEW_PASSWORD, email_confirm: true,
  });
  if (error) throw new Error('could not create test user');
  const client = anonClient();
  await client.auth.signInWithPassword({ email, password: NEW_PASSWORD });
  const actor = await loadActor(client);
  await saveWorkerProfile(client, actor, {
    firstName: 'Synthetic', middleName: null, lastName: 'Scan',
    dateOfBirth: '1990-01-01', nationality: 'PH', addressText: null,
  });
  const appId = (await createApplication(client, actor, {
    profession: 'nurse', destination: 'DE', source: 'direct',
  })).id;
  return { client, actor, appId };
}

type W = Awaited<ReturnType<typeof newWorker>>;

async function uploaded(w: W, bytes: Uint8Array) {
  const view = await getVault(w.client, w.actor, w.appId);
  const item = view.items.find((i) => i.documentType === 'ph_gov_id')!;
  const started = await initiateUpload(w.client, w.actor, w.appId,
    item.requirementId, {
      fileName: 'synthetic.pdf', mime: 'application/pdf',
      sizeBytes: bytes.length,
    }, `up-${randomUUID()}`);
  await w.client.storage.from('credentials').uploadToSignedUrl(
    started.upload!.path, started.upload!.token, bytes,
    { contentType: 'application/pdf' });
  const done = await completeUpload(w.client, w.actor, started.fileId);
  return { fileId: started.fileId, path: started.upload!.path, done };
}

async function fileRow(id: string) {
  const { data } = await serviceClient().from('credential_files')
    .select('scan_state, scan_attempts, credentials!'
      + 'credential_files_credential_id_fkey ( review_outcome )')
    .eq('id', id).single();
  return data as unknown as {
    scan_state: string; scan_attempts: number;
    credentials: { review_outcome: string };
  };
}

describe('malware scan', () => {
  let w: W;
  beforeAll(async () => {
    w = await newWorker();
  });

  it('with no scanner set up, an upload waits as pending', async () => {
    const up = await uploaded(w, pdf());
    expect(up.done.scanState).toBe('pending');
    expect(await scanAndRecord(up.fileId, pdf(), 'x'.repeat(64), null))
      .toBeNull();
  });

  it('the retry job marks clean and infected files', async () => {
    const good = await uploaded(w, pdf());
    const bad = await uploaded(w, pdf(MARKER));
    await scanPendingFiles(1000, fake);
    expect((await fileRow(good.fileId)).scan_state).toBe('clean');
    const infected = await fileRow(bad.fileId);
    expect(infected.scan_state).toBe('infected');
    // A scan result never decides the credential.
    expect(infected.credentials.review_outcome).not.toBe('rejected');
    const { data: notes } = await serviceClient().from('notifications')
      .select('template').eq('dedupe_key', `file.not_accepted:${bad.fileId}`);
    expect(notes).toHaveLength(1);
    // Already decided: a second run changes nothing.
    await scanPendingFiles(1000, broken);
    expect((await fileRow(good.fileId)).scan_state).toBe('clean');
  });

  it('scanner errors retry, then stop for Ops', async () => {
    const up = await uploaded(w, pdf());
    for (let i = 0; i < 3; i += 1) await scanPendingFiles(1000, broken);
    const row = await fileRow(up.fileId);
    expect(row).toMatchObject({ scan_state: 'error', scan_attempts: 3 });
  });

  it('bytes changed after upload fail as a hash mismatch', async () => {
    const up = await uploaded(w, pdf());
    const swapped = pdf();
    await serviceClient().storage.from('credentials')
      .update(up.path, swapped, { contentType: 'application/pdf' });
    await scanPendingFiles(1000, fake);
    expect((await fileRow(up.fileId)).scan_state).toBe('error');
    expect(sha256Hex(swapped)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('scan job route', () => {
  it('is hidden without the right secret', async () => {
    for (const auth of [undefined, 'Bearer wrong', 'Basic x']) {
      const res = await fetch(`${APP}/api/jobs/scan`, {
        method: 'POST',
        headers: auth ? { Authorization: auth } : {},
      });
      expect(res.status).toBe(404);
    }
  });

  it.skipIf(!process.env.SCAN_JOB_SECRET)('runs with the secret',
    async () => {
      const res = await fetch(`${APP}/api/jobs/scan`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.SCAN_JOB_SECRET}` },
      });
      expect(res.status).toBe(200);
      expect(Object.keys(await res.json()).sort())
        .toEqual(['checked', 'clean', 'infected', 'retry']);
    });
});
