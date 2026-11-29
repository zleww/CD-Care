import type { NextRequest } from 'next/server';
import { workerProfileRequest } from '@/lib/contracts/intake';
import {
  assertSameOrigin,
  errorResponse,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import {
  getWorkerProfile,
  saveWorkerProfile,
} from '@/server/intake/worker-profile';

// GET /api/worker/profile: own profile, or null before setup.
export async function GET() {
  try {
    const actor = await getActor();
    const client = await createUserClient();
    return json({ profile: await getWorkerProfile(client, actor) });
  } catch (err) {
    return errorResponse(err);
  }
}

// PUT /api/worker/profile: create or replace own profile.
export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, workerProfileRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await saveWorkerProfile(client, actor, input));
  } catch (err) {
    return errorResponse(err);
  }
}
