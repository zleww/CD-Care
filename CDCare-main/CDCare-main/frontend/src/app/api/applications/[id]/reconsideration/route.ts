import type { NextRequest } from 'next/server';
import { reconsiderationRequest } from '@/lib/contracts/review';
import {
  assertSameOrigin,
  errorResponse,
  idempotencyKey,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import {
  getReconsideration,
  requestReconsideration,
} from '@/server/reviews/reconsideration';

// GET /api/applications/:id/reconsideration (owner, ops admin): the
// rejection reason, the deadline and any request.
export async function GET(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const actor = await getActor();
    const client = await createUserClient();
    return json(await getReconsideration(client, actor, id));
  } catch (err) {
    return errorResponse(err);
  }
}

// POST /api/applications/:id/reconsideration (owner, rejected): ask
// once for reconsideration. Needs Idempotency-Key.
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const key = idempotencyKey(request);
    const input = await parseJson(request, reconsiderationRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await requestReconsideration(
      client, actor, id, input.message, key,
    ), 201);
  } catch (err) {
    return errorResponse(err);
  }
}
