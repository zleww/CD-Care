import type { SupabaseClient } from '@supabase/supabase-js';
import type { QueueItem } from '@/lib/contracts/intake';
import { AppError } from '../http/errors';
import type { Actor } from '../identity/actor';
import { authorize } from '../identity/authorize';
import { denyToError } from '../intake/application-access';

// Ops review queues: live intake or credentials cases the caller may
// see. RLS limits reviewers to cases assigned to them; ops admins see
// all. No personal data: the case view loads that separately for
// allowed callers.

type Row = {
  status: QueueItem['caseStatus'];
  priority: number;
  opened_at: string;
  applications: {
    id: string;
    public_ref: string;
    profession: string;
    destination: string;
    status: QueueItem['status'];
    submitted_at: string | null;
    version: number;
  } | null;
  review_assignments: {
    reviewer_id: string;
    unassigned_at: string | null;
  }[];
};

const HOUR = 3_600_000;

export type CaseKind = 'intake' | 'credentials';

export function listIntakeQueue(
  client: SupabaseClient,
  actor: Actor,
  now: Date = new Date(),
): Promise<QueueItem[]> {
  return listReviewQueue(client, actor, 'intake', now);
}

export async function listReviewQueue(
  client: SupabaseClient,
  actor: Actor,
  kind: CaseKind,
  now: Date = new Date(),
): Promise<QueueItem[]> {
  const d = authorize(actor, 'queue.read');
  if (!d.allowed) throw denyToError(d);

  const { data, error } = await client
    .from('review_cases')
    .select('status, priority, opened_at, '
      + 'applications!inner ( id, public_ref, profession, destination, '
      + 'status, submitted_at, version ), '
      + 'review_assignments ( reviewer_id, unassigned_at )')
    .eq('case_kind', kind)
    .neq('status', 'closed')
    .order('priority')
    .order('opened_at')
    .limit(200)
    .returns<Row[]>();
  if (error) throw new AppError(500, 'internal', 'Lookup failed.');

  return (data ?? [])
    .filter((r) => r.applications !== null)
    .map((r) => {
      const app = r.applications!;
      const since = app.submitted_at ?? r.opened_at;
      const live = r.review_assignments
        .find((a) => a.unassigned_at === null);
      return {
        applicationId: app.id,
        publicRef: app.public_ref,
        profession: app.profession,
        destination: app.destination,
        status: app.status,
        caseStatus: r.status,
        priority: r.priority,
        assigneeId: live?.reviewer_id ?? null,
        submittedAt: app.submitted_at,
        openedAt: r.opened_at,
        reviewAgeHours: Math.max(0, Math.floor(
          (now.getTime() - new Date(since).getTime()) / HOUR)),
        version: app.version,
      };
    });
}
