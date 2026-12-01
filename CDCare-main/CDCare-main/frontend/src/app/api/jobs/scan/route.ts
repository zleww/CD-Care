import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { scanPendingFiles } from '@/server/credentials/scan-service';
import { serverEnv } from '@/server/env';
import { AppError } from '@/server/http/errors';
import { errorResponse, json } from '@/server/http/respond';

// POST /api/jobs/scan: retries the malware scan for files still
// pending (scanner down or not set up when they arrived). Called by a
// scheduler with `Authorization: Bearer <SCAN_JOB_SECRET>`. Not for
// users: 404 when the secret is unset or does not match.

function digest(s: string) {
  return createHash('sha256').update(s).digest();
}

function allowed(request: NextRequest): boolean {
  const secret = serverEnv().SCAN_JOB_SECRET;
  if (!secret) return false;
  const header = request.headers.get('authorization') ?? '';
  const given = header.startsWith('Bearer ') ? header.slice(7) : '';
  // Same-length digests, so the compare takes the same time.
  return timingSafeEqual(digest(given), digest(secret));
}

export async function POST(request: NextRequest) {
  try {
    if (!allowed(request)) {
      throw new AppError(404, 'not_found', 'Not found.');
    }
    return json(await scanPendingFiles());
  } catch (err) {
    return errorResponse(err);
  }
}
