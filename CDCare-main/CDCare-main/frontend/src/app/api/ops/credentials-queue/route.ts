import { errorResponse, json } from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { listCredentialsQueue } from '@/server/reviews/credential-review';

// GET /api/ops/credentials-queue: live credentials cases, assigned
// ones for reviewers, all for ops admins.
export async function GET() {
  try {
    const actor = await getActor();
    const client = await createUserClient();
    return json(await listCredentialsQueue(client, actor));
  } catch (err) {
    return errorResponse(err);
  }
}
