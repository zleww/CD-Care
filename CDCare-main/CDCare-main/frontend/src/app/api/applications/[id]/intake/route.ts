import type { NextRequest } from 'next/server';
import { saveDraftRequest } from '@/lib/contracts/intake';
import {
  assertSameOrigin,
  errorResponse,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { getIntake, saveDraft } from '@/server/intake/intake-service';

type Ctx = { params: Promise<{ id: string }> };

// GET /api/applications/:id/intake: intake answers, ID checklist,
// decisions and the caller's allowed actions.
export async function GET(_request: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const actor = await getActor();
    const client = await createUserClient();
    return json(await getIntake(client, actor, id));
  } catch (err) {
    return errorResponse(err);
  }
}

// PATCH /api/applications/:id/intake: save draft answers.
export async function PATCH(request: NextRequest, ctx: Ctx) {
  try {
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const input = await parseJson(request, saveDraftRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await saveDraft(client, actor, id, input));
  } catch (err) {
    return errorResponse(err);
  }
}
