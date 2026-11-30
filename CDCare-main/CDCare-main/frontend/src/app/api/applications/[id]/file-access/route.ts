import type { NextRequest } from 'next/server';
import { fileAccessRequest } from '@/lib/contracts/review';
import {
  assertSameOrigin,
  errorResponse,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { requestFileAccess } from '@/server/reviews/credential-review';

// POST /api/applications/:id/file-access (ops admin with the file
// permission): time-limited access to this case's files, with a
// recorded reason (OD-32).
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const input = await parseJson(request, fileAccessRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await requestFileAccess(client, actor, id, input.reason),
      201);
  } catch (err) {
    return errorResponse(err);
  }
}
