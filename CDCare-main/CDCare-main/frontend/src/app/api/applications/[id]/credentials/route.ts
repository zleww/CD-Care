import type { NextRequest } from 'next/server';
import { getVault } from '@/server/credentials/vault-service';
import { errorResponse, json } from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';

// GET /api/applications/:id/credentials: the document checklist with
// each item's status, current file and what the caller may do next.
export async function GET(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const actor = await getActor();
    const client = await createUserClient();
    return json(await getVault(client, actor, id));
  } catch (err) {
    return errorResponse(err);
  }
}
