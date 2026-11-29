import type { NextRequest } from 'next/server';
import { decisionRequest } from '@/lib/contracts/intake';
import {
  assertSameOrigin,
  errorResponse,
  idempotencyKey,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { decideIntake } from '@/server/intake/intake-service';

// POST /api/applications/:id/intake/decision (assigned reviewer or ops
// admin, in_review). Needs Idempotency-Key.
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const key = idempotencyKey(request);
    const input = await parseJson(request, decisionRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await decideIntake(client, actor, id, input, key));
  } catch (err) {
    return errorResponse(err);
  }
}
