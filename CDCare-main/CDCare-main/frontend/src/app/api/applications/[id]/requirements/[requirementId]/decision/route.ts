import type { NextRequest } from 'next/server';
import { credentialDecisionRequest } from '@/lib/contracts/review';
import {
  assertSameOrigin,
  errorResponse,
  idempotencyKey,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { decideCredential } from '@/server/reviews/credential-review';

// POST /api/applications/:id/requirements/:requirementId/decision
// (assigned reviewer or ops admin, in_review): verify, reject or
// request resubmission of the item's current file. Needs
// Idempotency-Key.
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string; requirementId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { id, requirementId } = await ctx.params;
    const key = idempotencyKey(request);
    const input = await parseJson(request, credentialDecisionRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await decideCredential(
      client, actor, id, requirementId, input, key,
    ));
  } catch (err) {
    return errorResponse(err);
  }
}
