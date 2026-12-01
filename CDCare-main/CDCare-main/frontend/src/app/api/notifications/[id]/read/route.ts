import type { NextRequest } from 'next/server';
import { ID } from '@/lib/contracts/intake';
import { AppError } from '@/server/http/errors';
import {
  assertSameOrigin,
  errorResponse,
  json,
} from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import {
  markNotificationRead,
} from '@/server/notifications/notification-service';

// POST /api/notifications/:id/read: mark one of your own as read.
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const actor = await getActor();
    if (!ID.safeParse(id).success) {
      throw new AppError(404, 'not_found', 'Not found.');
    }
    const client = await createUserClient();
    return json(await markNotificationRead(client, actor, id));
  } catch (err) {
    return errorResponse(err);
  }
}
