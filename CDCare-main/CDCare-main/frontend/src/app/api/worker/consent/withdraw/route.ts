import type { NextRequest } from 'next/server';
import { assertSameOrigin, errorResponse, json } from '@/server/http/respond';
import { withdrawConsent } from '@/server/identity/consent-service';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';

// POST /api/worker/consent/withdraw: withdraw every live acceptance.
// New details, uploads and submissions are refused until the worker
// consents again. Repeating it is harmless.
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await getActor();
    const client = await createUserClient();
    return json(await withdrawConsent(client, actor));
  } catch (err) {
    return errorResponse(err);
  }
}
