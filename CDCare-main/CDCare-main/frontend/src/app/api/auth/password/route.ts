import type { NextRequest } from 'next/server';
import { newPasswordRequest } from '@/lib/contracts/auth';
import {
  assertSameOrigin,
  errorResponse,
  parseJson,
} from '@/server/http/respond';
import { setNewPassword } from '@/server/identity/auth-service';
import { createUserClient } from '@/server/identity/supabase';

// Step 2 of OD-20: set the new password from the reset link's session.
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, newPasswordRequest);
    const client = await createUserClient();
    await setNewPassword(client, input.password);
    return new Response(null, {
      status: 204, headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
