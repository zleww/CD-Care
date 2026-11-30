import type { NextRequest } from 'next/server';
import { completeUpload } from '@/server/credentials/vault-service';
import {
  assertSameOrigin,
  errorResponse,
  json,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';

// POST /api/files/:fileId/complete: checks the uploaded bytes and makes
// the file the item's current version. Safe to retry: a finished file
// returns its stored result. Anything but "uploaded" is a 409.
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ fileId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { fileId } = await ctx.params;
    const actor = await getActor();
    const client = await createUserClient();
    return json(await completeUpload(client, actor, fileId));
  } catch (err) {
    return errorResponse(err);
  }
}
