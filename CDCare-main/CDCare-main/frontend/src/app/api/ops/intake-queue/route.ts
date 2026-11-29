import { errorResponse, json } from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { listIntakeQueue } from '@/server/reviews/intake-queue';

// GET /api/ops/intake-queue: assigned cases for reviewers, all for ops
// admins.
export async function GET() {
  try {
    const actor = await getActor();
    const client = await createUserClient();
    return json(await listIntakeQueue(client, actor));
  } catch (err) {
    return errorResponse(err);
  }
}
