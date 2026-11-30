import type { NextRequest } from 'next/server';
import { assignRequest } from '@/lib/contracts/intake';
import {
  assertSameOrigin,
  errorResponse,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { assignCredentials } from '@/server/reviews/credential-review';

// POST /api/applications/:id/credentials/assign (ops admin).
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const input = await parseJson(request, assignRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await assignCredentials(
      client, actor, id, input.reviewerId,
    ));
  } catch (err) {
    return errorResponse(err);
  }
}
