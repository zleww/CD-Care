import { errorResponse, json } from '@/server/http/respond';
import { getActor } from '@/server/identity/session';
import { createUserClient } from '@/server/identity/supabase';
import { listReviewers } from '@/server/reviews/ops-staff';

// GET /api/ops/reviewers (ops admin): staff who hold ops_reviewer and
// can be assigned a case.
export async function GET() {
  try {
    const actor = await getActor();
    const client = await createUserClient();
    return json(await listReviewers(client, actor));
  } catch (err) {
    return errorResponse(err);
  }
}
