import type { NextRequest } from 'next/server';
import { rejectApplicationRequest } from '@/lib/contracts/review';
import {
  assertSameOrigin,
  errorResponse,
  idempotencyKey,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { rejectApplication } from '@/server/reviews/credential-review';

// POST /api/applications/:id/credentials/reject (ops admin): reject the
// whole application for a documented reason (OD-29). Needs
// Idempotency-Key.
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const key = idempotencyKey(request);
    const input = await parseJson(request, rejectApplicationRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await rejectApplication(client, actor, id, input, key));
  } catch (err) {
    return errorResponse(err);
  }
}
