import type { NextRequest } from 'next/server';
import { createApplicationRequest } from '@/lib/contracts/intake';
import {
  assertSameOrigin,
  errorResponse,
  json,
  parseJson,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import {
  createApplication,
  listMyApplications,
} from '@/server/intake/intake-service';

// GET /api/applications: the caller's own applications (workers).
export async function GET() {
  try {
    const actor = await getActor();
    const client = await createUserClient();
    return json(await listMyApplications(client, actor));
  } catch (err) {
    return errorResponse(err);
  }
}

// POST /api/applications: start an application for one profession x
// destination. 201 with the new application.
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, createApplicationRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await createApplication(client, actor, input), 201);
  } catch (err) {
    return errorResponse(err);
  }
}
