import type { NextRequest } from 'next/server';
import { consentAcceptRequest } from '@/lib/contracts/consent';
import {
  assertSameOrigin,
  errorResponse,
  json,
  parseJson,
} from '@/server/http/respond';
import {
  acceptConsent,
  getConsentStatus,
} from '@/server/identity/consent-service';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';

// GET /api/worker/consent: current document versions and whether the
// signed-in worker accepted each one.
export async function GET() {
  try {
    const actor = await getActor();
    const client = await createUserClient();
    return json(await getConsentStatus(client, actor));
  } catch (err) {
    return errorResponse(err);
  }
}

// POST /api/worker/consent: accept the versions the worker was shown.
// Repeating it is harmless (no new rows for live acceptances).
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, consentAcceptRequest);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await acceptConsent(client, actor, input));
  } catch (err) {
    return errorResponse(err);
  }
}
