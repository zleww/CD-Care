import 'server-only';
import type { ScanState } from '@/lib/contracts/credentials';
import { serviceClient } from '../identity/service-client';
import { sha256Hex } from './file-check';
import { type Scanner, scannerFromEnv } from './scanner';

// Runs the malware scan and records it through scan_record_result()
// (service role only). That function re-checks the hash stored at
// upload complete, counts scanner errors and retries, writes the audit
// event, and never changes the review outcome. Reviewers can open a
// file only once it is 'clean'.

const BUCKET = 'credentials';

// Scans bytes this server already holds and has hashed. Returns the
// new scan state, or null when nothing was recorded (no scanner, or
// the database call failed; the retry job picks the file up later).
export async function scanAndRecord(
  fileId: string,
  bytes: Uint8Array,
  sha256: string,
  scanner: Scanner | null = scannerFromEnv(),
): Promise<ScanState | null> {
  if (!scanner) return null;
  const verdict = await scanner.scan(bytes);
  const { data, error } = await serviceClient().rpc('scan_record_result', {
    p_file_id: fileId,
    p_result: verdict,
    p_sha256: sha256,
  });
  if (error || !data) return null;
  return (data as { scan_state: ScanState }).scan_state;
}

type PendingRow = {
  id: string;
  storage_path: string;
  size_bytes: number;
};

export type ScanJobResult = {
  checked: number;
  clean: number;
  infected: number;
  retry: number;
};

// Retry job: files still 'pending' because the scanner was down, timed
// out or was not set up when they arrived. Bytes are read again from
// Storage and hashed here, so a changed object fails as hash_mismatch.
export async function scanPendingFiles(
  limit = 20,
  scanner: Scanner | null = scannerFromEnv(),
): Promise<ScanJobResult> {
  const out: ScanJobResult = { checked: 0, clean: 0, infected: 0, retry: 0 };
  if (!scanner) return out;
  const db = serviceClient();
  const { data, error } = await db
    .from('credential_files')
    .select('id, storage_path, size_bytes')
    .eq('upload_state', 'uploaded')
    .eq('scan_state', 'pending')
    .order('completed_at', { ascending: true })
    .limit(limit)
    .returns<PendingRow[]>();
  if (error || !data) throw new Error('scan job lookup failed');

  for (const row of data) {
    out.checked += 1;
    const state = await scanStored(db, row, scanner);
    if (state === 'clean') out.clean += 1;
    else if (state === 'infected') out.infected += 1;
    else out.retry += 1;
  }
  return out;
}

async function scanStored(
  db: ReturnType<typeof serviceClient>,
  row: PendingRow,
  scanner: Scanner,
): Promise<ScanState | null> {
  const { data, error } = await db.storage.from(BUCKET)
    .download(row.storage_path);
  let bytes: Uint8Array | null = null;
  if (!error && data) {
    bytes = new Uint8Array(await data.arrayBuffer());
    if (bytes.length !== row.size_bytes) bytes = null;
  }
  if (!bytes) {
    // Missing or wrong-sized object: count it as a scanner error so
    // the attempts run out and Ops sees it, instead of looping forever.
    const res = await db.rpc('scan_record_result', {
      p_file_id: row.id, p_result: 'error', p_sha256: null,
    });
    return res.error ? null : (res.data as { scan_state: ScanState })
      .scan_state;
  }
  return scanAndRecord(row.id, bytes, sha256Hex(bytes), scanner);
}
