import type { NextRequest } from 'next/server';
import { listFileVersions } from '@/server/credentials/vault-service';
import { errorResponse, json } from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';

type Ctx = { params: Promise<{ id: string; requirementId: string }> };

// GET /api/applications/:id/requirements/:requirementId/files: every
// file version of one checklist item, newest first. Metadata only.
export async function GET(_request: NextRequest, ctx: Ctx) {
  try {
    const { id, requirementId } = await ctx.params;
    const actor = await getActor();
    const client = await createUserClient();
    return json(await listFileVersions(client, actor, id, requirementId));
  } catch (err) {
    return errorResponse(err);
  }
}
