import type { NextRequest } from 'next/server';
import {
  assertSameOrigin,
  errorResponse,
} from '@/server/http/respond';
import { signOut } from '@/server/identity/auth-service';
import { createUserClient } from '@/server/identity/supabase';

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await signOut(await createUserClient());
    return new Response(null, {
      status: 204,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
