import { errorResponse, json } from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { listNotifications } from '@/server/notifications/notification-service';

// GET /api/notifications: the caller's latest in-app notifications.
export async function GET() {
  try {
    const actor = await getActor();
    const client = await createUserClient();
    return json(await listNotifications(client, actor));
  } catch (err) {
    return errorResponse(err);
  }
}
