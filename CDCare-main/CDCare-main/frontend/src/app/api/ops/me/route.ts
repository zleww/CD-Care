import { errorResponse, json } from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { getOpsSession } from '@/server/reviews/ops-staff';

// GET /api/ops/me: the signed-in ops staff member and their roles, so
// the console shows only what the server would allow.
export async function GET() {
  try {
    const actor = await getActor();
    const client = await createUserClient();
    return json(await getOpsSession(client, actor));
  } catch (err) {
    return errorResponse(err);
  }
}
