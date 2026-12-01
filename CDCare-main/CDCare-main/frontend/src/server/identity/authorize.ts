import {
  type Actor,
  hasApplicantFileAccess,
  isOpsAdmin,
  isOpsStaff,
  portalOf,
} from './actor';

// Server-side permission check, from docs/04-permission-matrix.md.
// Pure: services load the facts (with the caller's RLS-scoped client)
// and pass them in, so every rule here is unit-tested without a DB.
// RLS repeats the ownership checks as a backstop.

export type Stage = 'intake' | 'credentials';
export type AppStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'action_required'
  | 'approved'
  | 'verified'
  | 'rejected'
  | 'withdrawn';
export type ScanState =
  | 'not_scanned'
  | 'pending'
  | 'clean'
  | 'infected'
  | 'error';

export type ApplicationFacts = {
  type: 'application';
  id: string;
  ownerId: string;
  stage: Stage;
  status: AppStatus;
  // Reviewer with a live assignment on an open case, if any.
  assignedReviewerId: string | null;
};

export type FileFacts = {
  type: 'file';
  application: ApplicationFacts;
  scanState: ScanState;
  // Item can take a new upload (credentials draft, or outcome
  // resubmission_requested / rejected / expired).
  itemOpen: boolean;
  // The caller (an ops admin) holds a live, case-scoped escalation
  // grant for this application (OD-32). Absent means no.
  escalationGrant?: boolean;
};

export type GlobalAction =
  | 'application.create'
  | 'worker_profile.write'
  | 'consent.manage'
  | 'notification.read_own'
  | 'queue.read'
  | 'audit.read'
  | 'staff.manage'
  | 'staff.list'
  | 'employer_org.approve'
  | 'requirement_set.manage';

export type ApplicationAction =
  | 'application.read'
  | 'application.withdraw'
  | 'application.assign'
  | 'checklist.read'
  | 'intake.save_draft'
  | 'intake.submit'
  | 'intake.start_review'
  | 'intake.decide'
  | 'credentials.submit'
  | 'credentials.start_review'
  | 'credentials.decide'
  | 'credentials.reject_application'
  | 'files.request_access'
  | 'reconsideration.request'
  | 'reconsideration.decide'
  | 'review.read_internal_note';

export type FileAction =
  | 'file.read_metadata'
  | 'file.read_content'
  | 'file.upload';

export type DenyStatus = 401 | 403 | 404 | 409;

export type Decision =
  | { allowed: true }
  | { allowed: false; status: DenyStatus; reason: string };

const ALLOW: Decision = { allowed: true };

function deny(status: DenyStatus, reason: string): Decision {
  return { allowed: false, status, reason };
}

// Callers that may not know a record exists get 404, never 403.
const NOT_FOUND = deny(404, 'not_found');

export function authorize(actor: Actor, action: GlobalAction): Decision;
export function authorize(
  actor: Actor,
  action: ApplicationAction,
  resource: ApplicationFacts,
): Decision;
export function authorize(
  actor: Actor,
  action: FileAction,
  resource: FileFacts,
): Decision;
export function authorize(
  actor: Actor,
  action: GlobalAction | ApplicationAction | FileAction,
  resource?: ApplicationFacts | FileFacts,
): Decision {
  if (actor.kind === 'anonymous') return deny(401, 'unauthenticated');
  if (!actor.active) {
    return resource ? NOT_FOUND : deny(403, 'account_suspended');
  }
  if (!resource) return authorizeGlobal(actor, action as GlobalAction);
  if (resource.type === 'application') {
    return authorizeApplication(
      actor,
      action as ApplicationAction,
      resource,
    );
  }
  return authorizeFile(actor, action as FileAction, resource);
}

function authorizeGlobal(actor: Actor, action: GlobalAction): Decision {
  switch (action) {
    case 'application.create':
    case 'worker_profile.write':
    case 'consent.manage':
      return portalOf(actor) === 'worker'
        ? ALLOW
        : deny(403, 'workers_only');
    case 'notification.read_own':
      // Own rows only; RLS enforces recipient_id = auth.uid().
      return ALLOW;
    case 'queue.read':
      return isOpsStaff(actor) ? ALLOW : deny(403, 'ops_only');
    case 'audit.read':
    case 'staff.manage':
    case 'staff.list':
    case 'employer_org.approve':
    case 'requirement_set.manage':
      return isOpsAdmin(actor) ? ALLOW : deny(403, 'ops_admin_only');
  }
}

type Relation = 'owner' | 'assigned' | 'admin' | 'none';

function relationTo(actor: Actor, app: ApplicationFacts): Relation {
  if (actor.kind !== 'user') return 'none';
  if (app.ownerId === actor.userId) return 'owner';
  if (isOpsAdmin(actor)) return 'admin';
  if (isOpsStaff(actor) && app.assignedReviewerId === actor.userId) {
    return 'assigned';
  }
  return 'none';
}

const EDITABLE: AppStatus[] = ['draft', 'action_required'];

function inState(
  app: ApplicationFacts,
  stage: Stage | null,
  statuses: AppStatus[],
): boolean {
  return (stage === null || app.stage === stage)
    && statuses.includes(app.status);
}

function ownerInState(
  rel: Relation,
  app: ApplicationFacts,
  stage: Stage | null,
): Decision {
  if (rel !== 'owner') return deny(403, 'owner_only');
  return inState(app, stage, EDITABLE)
    ? ALLOW
    : deny(409, 'invalid_state');
}

function reviewerInState(
  rel: Relation,
  app: ApplicationFacts,
  stage: Stage,
  status: AppStatus = 'in_review',
): Decision {
  if (rel !== 'assigned' && rel !== 'admin') {
    return deny(403, 'reviewer_only');
  }
  return inState(app, stage, [status])
    ? ALLOW
    : deny(409, 'invalid_state');
}

function authorizeApplication(
  actor: Actor,
  action: ApplicationAction,
  app: ApplicationFacts,
): Decision {
  const rel = relationTo(actor, app);
  if (rel === 'none') return NOT_FOUND;

  switch (action) {
    case 'application.read':
    case 'checklist.read':
      return ALLOW;
    case 'review.read_internal_note':
      return rel === 'owner' ? deny(403, 'staff_only') : ALLOW;
    case 'application.assign':
      return rel === 'admin' ? ALLOW : deny(403, 'ops_admin_only');
    case 'application.withdraw':
      return ownerInState(rel, app, null);
    case 'intake.save_draft':
    case 'intake.submit':
      return ownerInState(rel, app, 'intake');
    case 'credentials.submit':
      return ownerInState(rel, app, 'credentials');
    case 'intake.start_review':
      return reviewerInState(rel, app, 'intake', 'submitted');
    case 'intake.decide':
      return reviewerInState(rel, app, 'intake');
    case 'credentials.start_review':
      return reviewerInState(rel, app, 'credentials', 'submitted');
    case 'credentials.decide':
      return reviewerInState(rel, app, 'credentials');
    // OD-29: an exception for ops admins, never the assigned reviewer.
    case 'credentials.reject_application':
      if (rel !== 'admin') return deny(403, 'ops_admin_only');
      return inState(app, 'credentials',
        ['submitted', 'in_review', 'action_required'])
        ? ALLOW
        : deny(409, 'invalid_state');
    // OD-32: case-scoped escalation grant, admins with the permission.
    case 'files.request_access':
      if (rel !== 'admin') return deny(403, 'ops_admin_only');
      return hasApplicantFileAccess(actor)
        ? ALLOW
        : deny(403, 'file_permission_required');
    case 'reconsideration.request':
      if (rel !== 'owner') return deny(403, 'owner_only');
      return app.status === 'rejected'
        ? ALLOW
        : deny(409, 'invalid_state');
    case 'reconsideration.decide':
      return rel === 'admin' ? ALLOW : deny(403, 'ops_admin_only');
  }
}

function authorizeFile(
  actor: Actor,
  action: FileAction,
  file: FileFacts,
): Decision {
  const rel = relationTo(actor, file.application);
  if (rel === 'none') return NOT_FOUND;

  switch (action) {
    case 'file.read_metadata':
      return ALLOW;
    case 'file.upload':
      if (rel !== 'owner') return deny(403, 'owner_only');
      return file.itemOpen ? ALLOW : deny(409, 'item_closed');
    case 'file.read_content': {
      if (rel === 'owner') return ALLOW;
      // OD-32: the assigned reviewer opens files of their own case. An
      // ops admin needs the file permission and a live grant for this
      // case; there is no global admin file access.
      const assigned = actor.kind === 'user'
        && file.application.assignedReviewerId === actor.userId;
      if (rel === 'admin' && !assigned) {
        if (!hasApplicantFileAccess(actor)) {
          return deny(403, 'file_permission_required');
        }
        if (!file.escalationGrant) {
          return deny(403, 'escalation_required');
        }
      }
      // Reviewers never see a file before a clean scan (OD-08).
      return file.scanState === 'clean'
        ? ALLOW
        : deny(409, 'scan_not_clean');
    }
  }
}
