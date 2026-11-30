import type { NextRequest } from 'next/server';
import { reconsiderationDecisionRequest } from '@/lib/contracts/review';
import {
  assertSameOrigin,
  errorResponse,
  idempotencyKey,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { decideReconsideration } from '@/server/reviews/reconsideration';

// POST /api/reconsiderations/:requestId/decision (ops admin): uphold
// the rejection or reopen the review. Needs Idempotency-Key.
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ requestId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { requestId } = await ctx.params;
    const key = idempotencyKey(request);
    const input = await parseJson(request,
      reconsiderationDecisionRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await decideReconsideration(
      client, actor, requestId, input, key,
    ));
  } catch (err) {
    return errorResponse(err);
  }
}
