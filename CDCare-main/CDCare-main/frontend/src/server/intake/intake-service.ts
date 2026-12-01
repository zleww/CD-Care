import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import type {
  ApplicationSummary,
  createApplicationRequest,
  DecisionResponse,
  decisionRequest,
  EligibilityAnswers,
  IntakeAction,
  IntakeChecklistItem,
  IntakeDecision,
  IntakeItemStatus,
  IntakeView,
  NextAction,
  saveDraftRequest,
  StaffDecisionView,
  SubmitResponse,
  WorkerDecisionView,
} from '@/lib/contracts/intake';
import { fromDbError } from '../http/db-errors';
import { requireConsent } from '../identity/consent-service';
import { AppError } from '../http/errors';
import type { Actor } from '../identity/actor';
import {
  authorize,
  type ApplicationAction,
  type ApplicationFacts,
} from '../identity/authorize';
import {
  denyToError,
  getApplication,
  requireApplication,
} from './application-access';

// Stage 0 (intake). Each write: authorize() for a clear answer, then
// one workflow function that re-checks caller, state and version and
// commits the change, audit event and outbox row together.

type Rpc = { data: unknown; error: { code?: string } | null };

function unwrap<T>(res: Rpc): T {
  if (res.error) throw fromDbError(res.error);
  return res.data as T;
}

function lookupFailed(): never {
  throw new AppError(500, 'internal', 'Lookup failed.');
}

// List and create ---------------------------------------------------------

type SummaryRow = {
  id: string;
  public_ref: string;
  profession: string;
  destination: string;
  stage: ApplicationSummary['stage'];
  status: ApplicationSummary['status'];
  submitted_at: string | null;
  version: number;
};

const SUMMARY = 'id, public_ref, profession, destination, stage, status, '
  + 'submitted_at, version';

function toSummary(r: SummaryRow): ApplicationSummary {
  return {
    id: r.id,
    publicRef: r.public_ref,
    profession: r.profession,
    destination: r.destination,
    stage: r.stage,
    status: r.status,
    submittedAt: r.submitted_at,
    version: r.version,
  };
}

export async function listMyApplications(
  client: SupabaseClient,
  actor: Actor,
): Promise<ApplicationSummary[]> {
  const d = authorize(actor, 'application.create');
  if (!d.allowed) throw denyToError(d);
  const userId = (actor as Extract<Actor, { kind: 'user' }>).userId;
  const { data, error } = await client
    .from('applications').select(SUMMARY)
    .eq('worker_id', userId)
    .order('created_at', { ascending: false })
    .returns<SummaryRow[]>();
  if (error) lookupFailed();
  return (data ?? []).map(toSummary);
}

export async function createApplication(
  client: SupabaseClient,
  actor: Actor,
  input: z.output<typeof createApplicationRequest>,
): Promise<ApplicationSummary> {
  const d = authorize(actor, 'application.create');
  if (!d.allowed) throw denyToError(d);
  await requireConsent(client, actor);
  const id = unwrap<string>(await client.rpc(
    'intake_create_application', {
      p_profession: input.profession,
      p_destination: input.destination,
      p_source: input.source,
      p_source_ref: input.sourceRef ?? null,
    }));
  return getApplication(client, actor, id);
}

// Intake view -------------------------------------------------------------

type EligibilityRow = {
  license_status: EligibilityAnswers['licenseStatus'];
  license_number: string | null;
  license_expires_on: string | null;
  years_experience: number | string;
  current_employer: string | null;
  english_level: EligibilityAnswers['englishLevel'];
  english_evidence: EligibilityAnswers['englishEvidence'];
  willing_to_relocate: boolean;
};

type ChecklistRow = {
  id: string;
  document_type: string;
  is_required: boolean;
  document_types: { label: string } | null;
  requirement_items: { worker_hint: string | null } | null;
  credentials: {
    credential_files: {
      upload_state: string;
      scan_state: string;
    } | null;
  } | null;
};

type WorkerRow = {
  first_name: string;
  middle_name: string | null;
  last_name: string;
  date_of_birth: string;
  nationality: string;
};

type DecisionRow = {
  decision: IntakeDecision;
  worker_reason: string | null;
  internal_note?: string | null;
  reviewer_id?: string;
  decided_at: string;
};

function itemStatus(row: ChecklistRow): IntakeItemStatus {
  const f = row.credentials?.credential_files;
  if (!f || f.upload_state !== 'uploaded') return 'missing';
  return f.scan_state === 'infected' ? 'not_accepted' : 'uploaded';
}

async function loadEligibility(
  client: SupabaseClient,
  appId: string,
): Promise<EligibilityAnswers | null> {
  const { data, error } = await client
    .from('eligibility_records')
    .select('license_status, license_number, license_expires_on, '
      + 'years_experience, current_employer, english_level, '
      + 'english_evidence, willing_to_relocate')
    .eq('application_id', appId)
    .maybeSingle<EligibilityRow>();
  if (error) lookupFailed();
  if (!data) return null;
  return {
    licenseStatus: data.license_status,
    licenseNumber: data.license_number,
    licenseExpiresOn: data.license_expires_on,
    yearsExperience: Number(data.years_experience),
    currentEmployer: data.current_employer,
    englishLevel: data.english_level,
    englishEvidence: data.english_evidence,
    willingToRelocate: data.willing_to_relocate,
  };
}

async function loadChecklist(
  client: SupabaseClient,
  appId: string,
): Promise<IntakeChecklistItem[]> {
  const { data, error } = await client
    .from('application_requirements')
    .select('id, document_type, is_required, '
      + 'document_types ( label ), '
      + 'requirement_items ( worker_hint ), '
      + 'credentials ( credential_files!credentials_current_file_fk '
      + '( upload_state, scan_state ) )')
    .eq('application_id', appId)
    .eq('stage', 'intake')
    .order('sort_order')
    .returns<ChecklistRow[]>();
  if (error) lookupFailed();
  return (data ?? []).map((r) => ({
    id: r.id,
    documentType: r.document_type,
    label: r.document_types?.label ?? r.document_type,
    isRequired: r.is_required,
    hint: r.requirement_items?.worker_hint ?? null,
    status: itemStatus(r),
  }));
}

export async function loadWorker(
  client: SupabaseClient,
  workerId: string,
): Promise<IntakeView['worker']> {
  const { data, error } = await client
    .from('worker_profiles')
    .select('first_name, middle_name, last_name, date_of_birth, '
      + 'nationality')
    .eq('user_id', workerId)
    .maybeSingle<WorkerRow>();
  if (error) lookupFailed();
  if (!data) return null;
  return {
    firstName: data.first_name,
    middleName: data.middle_name,
    lastName: data.last_name,
    dateOfBirth: data.date_of_birth,
    nationality: data.nationality,
  };
}

// Workers read the view without internal notes or reviewer identity;
// staff read the table, which RLS limits to admins and the assignee.
async function loadDecisions(
  client: SupabaseClient,
  appId: string,
  staff: boolean,
): Promise<(WorkerDecisionView | StaffDecisionView)[]> {
  const intake = ['approve', 'reject', 'request_info'];
  if (!staff) {
    const { data, error } = await client
      .from('worker_review_decisions')
      .select('decision, worker_reason, decided_at')
      .eq('application_id', appId)
      .is('credential_id', null)
      .in('decision', intake)
      .order('decided_at')
      .returns<DecisionRow[]>();
    if (error) lookupFailed();
    return (data ?? []).map((r) => ({
      decision: r.decision,
      workerReason: r.worker_reason,
      decidedAt: r.decided_at,
    }));
  }
  const { data, error } = await client
    .from('review_decisions')
    .select('decision, worker_reason, internal_note, reviewer_id, '
      + 'decided_at, review_cases!inner ( application_id, case_kind )')
    .eq('review_cases.application_id', appId)
    .eq('review_cases.case_kind', 'intake')
    .order('decided_at')
    .returns<DecisionRow[]>();
  if (error) lookupFailed();
  return (data ?? []).map((r) => ({
    decision: r.decision,
    workerReason: r.worker_reason,
    internalNote: r.internal_note ?? null,
    reviewerId: r.reviewer_id ?? '',
    decidedAt: r.decided_at,
  }));
}

const ACTIONS: [IntakeAction, ApplicationAction][] = [
  ['save_draft', 'intake.save_draft'],
  ['submit', 'intake.submit'],
  ['withdraw', 'application.withdraw'],
  ['assign', 'application.assign'],
  ['start_review', 'intake.start_review'],
  ['decide', 'intake.decide'],
];

export function allowedIntakeActions(
  actor: Actor,
  facts: ApplicationFacts,
): IntakeAction[] {
  const caseOpen = facts.stage === 'intake'
    && ['submitted', 'in_review'].includes(facts.status);
  return ACTIONS
    .filter(([name, action]) =>
      authorize(actor, action, facts).allowed
      && (name !== 'assign' || caseOpen))
    .map(([name]) => name);
}

export function nextActionFor(
  facts: ApplicationFacts,
  owner: boolean,
): NextAction {
  const { stage, status } = facts;
  if (stage === 'credentials') {
    return {
      code: 'continue_to_credentials',
      message: 'Intake approved. Upload your credentials next.',
    };
  }
  if (!owner) {
    return status === 'submitted' || status === 'in_review'
      ? { code: 'review', message: 'Review this intake.' }
      : { code: 'none', message: 'Nothing to do right now.' };
  }
  switch (status) {
    case 'draft':
      return {
        code: 'complete_intake',
        message: 'Finish your details and upload your ID, then submit.',
      };
    case 'action_required':
      return {
        code: 'answer_request',
        message: 'CD Care Ops asked for more information. '
          + 'Update your intake and submit again.',
      };
    case 'submitted':
    case 'in_review':
      return {
        code: 'wait_for_review',
        message: 'CD Care Ops is reviewing your intake.',
      };
    default:
      return { code: 'none', message: 'Nothing to do right now.' };
  }
}

export async function getIntake(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
): Promise<IntakeView> {
  const { facts, row } = await requireApplication(
    client, actor, appId, 'application.read',
  );
  const staff = authorize(actor, 'review.read_internal_note', facts)
    .allowed;
  const [eligibility, checklist, worker, decisions] = await Promise.all([
    loadEligibility(client, appId),
    loadChecklist(client, appId),
    loadWorker(client, row.worker_id),
    loadDecisions(client, appId, staff),
  ]);
  return {
    application: toSummary(row),
    worker,
    eligibility,
    checklist,
    decisions,
    allowedActions: allowedIntakeActions(actor, facts),
    nextAction: nextActionFor(facts, !staff),
  };
}

// Worker writes -----------------------------------------------------------

const COLUMN: Record<keyof EligibilityAnswers, string> = {
  licenseStatus: 'license_status',
  licenseNumber: 'license_number',
  licenseExpiresOn: 'license_expires_on',
  yearsExperience: 'years_experience',
  currentEmployer: 'current_employer',
  englishLevel: 'english_level',
  englishEvidence: 'english_evidence',
  willingToRelocate: 'willing_to_relocate',
};

export async function saveDraft(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  input: z.output<typeof saveDraftRequest>,
): Promise<{ version: number }> {
  await requireApplication(client, actor, appId, 'intake.save_draft');
  await requireConsent(client, actor);
  const answers: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input.answers)) {
    answers[COLUMN[k as keyof EligibilityAnswers]] = v;
  }
  // A licence number only exists for a licensed worker.
  if (input.answers.licenseStatus
      && input.answers.licenseStatus !== 'licensed') {
    answers.license_number = null;
  }
  const version = unwrap<number>(await client.rpc('intake_save_draft', {
    p_app_id: appId,
    p_expected_version: input.expectedVersion,
    p_answers: answers,
  }));
  return { version };
}

export async function submitIntake(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  expectedVersion: number,
  idempotencyKey: string,
): Promise<SubmitResponse> {
  const { facts } = await requireApplication(
    client, actor, appId, 'application.read',
  );
  const res = await client.rpc('intake_submit', {
    p_app_id: appId,
    p_expected_version: expectedVersion,
    p_idempotency_key: idempotencyKey,
  });
  // A retry of a submit that already went through is answered by the
  // database from the stored key, so the state check runs only when
  // the call fails.
  if (res.error) {
    const d = authorize(actor, 'intake.submit', facts);
    if (!d.allowed) throw denyToError(d);
  }
  const out = unwrap<{
    submission_id: string; version: number; replayed: boolean;
  }>(res);
  return {
    submissionId: out.submission_id,
    version: out.version,
    replayed: out.replayed,
  };
}

export async function withdrawApplication(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  expectedVersion: number,
): Promise<{ version: number }> {
  await requireApplication(client, actor, appId, 'application.withdraw');
  const version = unwrap<number>(await client.rpc(
    'application_withdraw', {
      p_app_id: appId,
      p_expected_version: expectedVersion,
    }));
  return { version };
}

// Ops writes --------------------------------------------------------------

export async function assignIntake(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  reviewerId: string,
): Promise<{ caseId: string }> {
  await requireApplication(client, actor, appId, 'application.assign');
  const caseId = unwrap<string>(await client.rpc('intake_assign', {
    p_app_id: appId,
    p_reviewer_id: reviewerId,
  }));
  return { caseId };
}

export async function startIntakeReview(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  expectedVersion: number,
): Promise<{ version: number }> {
  await requireApplication(client, actor, appId, 'intake.start_review');
  const version = unwrap<number>(await client.rpc(
    'intake_start_review', {
      p_app_id: appId,
      p_expected_version: expectedVersion,
    }));
  return { version };
}

export async function decideIntake(
  client: SupabaseClient,
  actor: Actor,
  appId: string,
  input: z.output<typeof decisionRequest>,
  idempotencyKey: string,
): Promise<DecisionResponse> {
  // The full check runs after the call: an approval closes the case and
  // ends the reviewer's access, yet a retry with the same key must still
  // get its first result. The database function checks the caller,
  // state and version itself before any write.
  if (actor.kind === 'anonymous') {
    throw new AppError(401, 'unauthenticated', 'Sign in again.');
  }
  const res = await client.rpc('intake_decide', {
    p_app_id: appId,
    p_expected_version: input.expectedVersion,
    p_decision: input.decision,
    p_worker_reason: input.workerReason ?? null,
    p_internal_note: input.internalNote ?? null,
    p_idempotency_key: idempotencyKey,
  });
  // On failure, prefer authorize()'s answer (401/404/403/409) over the
  // database's, so both paths report the same status.
  if (res.error) {
    await requireApplication(client, actor, appId, 'intake.decide');
  }
  const out = unwrap<{
    decision_id: string; version: number; replayed: boolean;
  }>(res);
  return {
    decisionId: out.decision_id,
    version: out.version,
    replayed: out.replayed,
  };
}
