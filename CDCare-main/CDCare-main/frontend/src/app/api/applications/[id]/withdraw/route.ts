import type { NextRequest } from 'next/server';
import { versionRequest } from '@/lib/contracts/intake';
import {
  assertSameOrigin,
  errorResponse,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { withdrawApplication } from '@/server/intake/intake-service';

// POST /api/applications/:id/withdraw (owner, draft or
// action_required).
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const input = await parseJson(request, versionRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await withdrawApplication(
      client, actor, id, input.expectedVersion,
    ));
  } catch (err) {
    return errorResponse(err);
  }
}
