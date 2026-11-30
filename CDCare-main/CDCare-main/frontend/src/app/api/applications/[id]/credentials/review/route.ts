import type { NextRequest } from 'next/server';
import { errorResponse, json } from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { getCredentialReview } from '@/server/reviews/credential-review';

// GET /api/applications/:id/credentials/review (assigned reviewer or
// ops admin): the case with file versions and decision history,
// internal notes included. Never served to the worker.
export async function GET(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const actor = await getActor();
    const client = await createUserClient();
    return json(await getCredentialReview(client, actor, id));
  } catch (err) {
    return errorResponse(err);
  }
}
