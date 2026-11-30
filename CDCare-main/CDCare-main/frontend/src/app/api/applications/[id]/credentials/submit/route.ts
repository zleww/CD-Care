import type { NextRequest } from 'next/server';
import { versionRequest } from '@/lib/contracts/intake';
import { submitCredentials } from '@/server/credentials/vault-service';
import {
  assertSameOrigin,
  errorResponse,
  idempotencyKey,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';

// POST /api/applications/:id/credentials/submit. Needs Idempotency-Key;
// a retry returns the first result with replayed: true.
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const key = idempotencyKey(request);
    const input = await parseJson(request, versionRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await submitCredentials(
      client, actor, id, input.expectedVersion, key,
    ));
  } catch (err) {
    return errorResponse(err);
  }
}
