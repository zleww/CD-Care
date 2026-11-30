import type { NextRequest } from 'next/server';
import { initiateUploadRequest } from '@/lib/contracts/credentials';
import { initiateUpload } from '@/server/credentials/vault-service';
import {
  assertSameOrigin,
  errorResponse,
  idempotencyKey,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';

type Ctx = { params: Promise<{ id: string; requirementId: string }> };

// POST /api/applications/:id/requirements/:requirementId/uploads:
// starts a new file version and returns a one-time upload URL. Needs
// Idempotency-Key.
export async function POST(request: NextRequest, ctx: Ctx) {
  try {
    assertSameOrigin(request);
    const { id, requirementId } = await ctx.params;
    const key = idempotencyKey(request);
    const input = await parseJson(request, initiateUploadRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await initiateUpload(
      client, actor, id, requirementId, input, key,
    ), 201);
  } catch (err) {
    return errorResponse(err);
  }
}
