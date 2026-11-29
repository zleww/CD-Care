import type { NextRequest } from 'next/server';
import { errorResponse, json } from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { getApplication } from '@/server/intake/application-access';

// GET /api/applications/:id. 404 for anyone who may not see it.
export async function GET(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const actor = await getActor();
    const client = await createUserClient();
    return json(await getApplication(client, actor, id));
  } catch (err) {
    return errorResponse(err);
  }
}
