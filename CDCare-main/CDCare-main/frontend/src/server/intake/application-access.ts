import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { AppError } from '../http/errors';
import type { Actor } from '../identity/actor';
import {
  authorize,
  type AppStatus,
  type ApplicationAction,
  type ApplicationFacts,
  type Stage,
} from '../identity/authorize';

// Loads an application's access facts with the caller's RLS-scoped
// client and runs authorize(). Intake (session 4) and the vault
// (session 5) build on this.

type ApplicationRow = {
  id: string;
  worker_id: string;
  public_ref: string;
  profession: string;
  destination: string;
  stage: Stage;
  status: AppStatus;
  submitted_at: string | null;
  version: number;
};

export type ApplicationView = {
  id: string;
  publicRef: string;
  profession: string;
  destination: string;
  stage: Stage;
  status: AppStatus;
  submittedAt: string | null;
  version: number;
};

// guid(): seed ids are not RFC 4122 variants.
const uuid = z.guid();

function notFound(): never {
  throw new AppError(404, 'not_found', 'Application not found.');
}

export function denyToError(
  d: Exclude<ReturnType<typeof authorize>, { allowed: true }>,
): AppError {
  switch (d.status) {
    case 401:
      return new AppError(401, 'unauthenticated', 'Sign in again.');
    // 403 is only given to callers who may know the record exists, so
    // the reason code is safe to return.
    case 403:
      return new AppError(403, 'forbidden',
        d.reason === 'escalation_required'
          ? 'Request access to this case before opening its files.'
          : 'Not allowed.',
        { reason: d.reason });
    case 404:
      return new AppError(404, 'not_found', 'Not found.');
    case 409:
      return new AppError(409, 'conflict',
        'This action is not available in the current state.',
        { reason: d.reason });
  }
}

// Live assignment on an open case. RLS hides review tables from
// workers, which is fine: owners do not need it.
async function assignedReviewer(
  client: SupabaseClient,
  appId: string,
): Promise<string | null> {
  const { data, error } = await client
    .from('review_assignments')
    .select('reviewer_id, review_cases!inner ( application_id, status )')
    .eq('review_cases.application_id', appId)
    .neq('review_cases.status', 'closed')
    .is('unassigned_at', null)
    .limit(1);
  if (error) throw new AppError(500, 'internal', 'Lookup failed.');
  return data?.[0]?.reviewer_id ?? null;
}

export async function loadApplicationFacts(
  client: SupabaseClient,
  appId: string,
): Promise<{ facts: ApplicationFacts; row: ApplicationRow }> {
  if (!uuid.safeParse(appId).success) notFound();
  const { data, error } = await client
    .from('applications')
    .select('id, worker_id, public_ref, profession, destination, '
      + 'stage, status, submitted_at, version')
    .eq('id', appId)
    .maybeSingle<ApplicationRow>();
  if (error) throw new AppError(500, 'internal', 'Lookup failed.');
  if (!data) notFound();

  const facts: ApplicationFacts = {
    type: 'application',
    id: data.id,
    ownerId: data.worker_id,
    stage: data.stage,
    status: data.status,
    assignedReviewerId: await assignedReviewer(client, appId),
  };
  return { facts, row: data };
}

export async function requireApplication(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  action: ApplicationAction,
) {
  if (actor.kind === 'anonymous') {
    throw new AppError(401, 'unauthenticated', 'Sign in again.');
  }
  const loaded = await loadApplicationFacts(client, appId);
  const decision = authorize(actor, action, loaded.facts);
  if (!decision.allowed) throw denyToError(decision);
  return loaded;
}

export async function getApplication(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
): Promise<ApplicationView> {
  const { row } = await requireApplication(
    client, actor, appId, 'application.read',
  );
  // Same fields for every allowed role; personal data is served by
  // its own endpoints with their own field lists.
  return {
    id: row.id,
    publicRef: row.public_ref,
    profession: row.profession,
    destination: row.destination,
    stage: row.stage,
    status: row.status,
    submittedAt: row.submitted_at,
    version: row.version,
  };
}
