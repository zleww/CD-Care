import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import type {
  ConsentDocument,
  ConsentStatus,
  consentAcceptRequest,
} from '@/lib/contracts/consent';
import type { LegalKind } from '@/lib/legal/versions';
import { consentRequired, fromDbError } from '../http/db-errors';
import { AppError } from '../http/errors';
import type { Actor } from './actor';
import { authorize } from './authorize';
import { denyToError } from '../intake/application-access';

// Worker consent (launch gate D-11). Rows are written only through
// consent_accept() / consent_withdraw(), which record the audit event
// in the same transaction. Triggers in the database refuse worker
// writes without consent; requireConsent() answers first, clearly.

type DocRow = {
  kind: LegalKind;
  version: string;
  status: 'draft' | 'approved';
  required: boolean;
};
type ConsentRow = { kind: LegalKind; version: string; accepted_at: string };

function workerId(actor: Actor): string {
  const d = authorize(actor, 'consent.manage');
  if (!d.allowed) throw denyToError(d);
  return (actor as Extract<Actor, { kind: 'user' }>).userId;
}

async function load(client: SupabaseClient, userId: string) {
  const [docs, rows] = await Promise.all([
    client.from('legal_documents')
      .select('kind, version, status, required')
      .eq('is_current', true)
      .order('kind')
      .returns<DocRow[]>(),
    client.from('consent_records')
      .select('kind, version, accepted_at')
      .eq('user_id', userId)
      .is('withdrawn_at', null)
      .returns<ConsentRow[]>(),
  ]);
  if (docs.error || rows.error) {
    throw new AppError(500, 'internal', 'Lookup failed.');
  }
  return { docs: docs.data ?? [], rows: rows.data ?? [] };
}

function toStatus(
  docs: DocRow[],
  rows: ConsentRow[],
): ConsentStatus {
  const live = (d: DocRow) => rows.find(
    (r) => r.kind === d.kind && r.version === d.version);
  const documents: ConsentDocument[] = docs.map((d) => ({
    kind: d.kind,
    version: d.version,
    status: d.status,
    accepted: !!live(d),
  }));
  const times = docs.map(live).filter((r) => !!r)
    .map((r) => r.accepted_at).sort();
  return {
    complete: docs.every((d) => !d.required || !!live(d)),
    documents,
    acceptedAt: times.at(-1) ?? null,
  };
}

export async function getConsentStatus(
  client: SupabaseClient,
  actor: Actor,
): Promise<ConsentStatus> {
  const userId = workerId(actor);
  const { docs, rows } = await load(client, userId);
  return toStatus(docs, rows);
}

// Call before any worker write of personal data or documents.
export async function requireConsent(
  client: SupabaseClient,
  actor: Actor,
): Promise<void> {
  if (actor.kind !== 'user') return;
  const userId = actor.userId;
  const { docs, rows } = await load(client, userId);
  if (!toStatus(docs, rows).complete) throw consentRequired();
}

export async function acceptConsent(
  client: SupabaseClient,
  actor: Actor,
  input: z.output<typeof consentAcceptRequest>,
): Promise<ConsentStatus> {
  workerId(actor);
  const res = await client.rpc('consent_accept', {
    p_privacy_notice: input.privacyNotice,
    p_terms: input.terms,
    p_processing: input.processingConsent,
  });
  if (res.error) throw fromDbError(res.error);
  return getConsentStatus(client, actor);
}

export async function withdrawConsent(
  client: SupabaseClient,
  actor: Actor,
): Promise<ConsentStatus> {
  workerId(actor);
  const res = await client.rpc('consent_withdraw');
  if (res.error) throw fromDbError(res.error);
  return getConsentStatus(client, actor);
}
