import type { NextRequest } from 'next/server';
import { ownFileUrl } from '@/server/credentials/vault-service';
import {
  assertSameOrigin,
  errorResponse,
  json,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';

// POST /api/files/:fileId/signed-url: a 60 second download link to the
// caller's own file. POST because each issue writes an audit event.
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ fileId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { fileId } = await ctx.params;
    const actor = await getActor();
    const client = await createUserClient();
    return json(await ownFileUrl(client, actor, fileId));
  } catch (err) {
    return errorResponse(err);
  }
}
