import { AppError } from './errors';

// Maps errors from the workflow functions (supabase/migrations/
// 20261129000100_intake_workflow.sql,
// 20261130000100_credential_vault.sql and
// 20261130000200_credential_review.sql) and Postgres constraints to
// AppError. Only reason codes go to the caller, never raw DB messages.

type DbError = { code?: string; message?: string; details?: string };

const MESSAGES: Record<string, string> = {
  version_mismatch:
    'This record changed since you loaded it. Reload and try again.',
  invalid_state: 'This action is not available in the current state.',
  application_exists:
    'You already have an open application for this pathway.',
  profile_required: 'Complete your profile first.',
  no_published_requirements:
    'This pathway is not open for applications yet.',
  missing_required_items: 'Upload the required documents first.',
  idempotency_key_reused:
    'This request key was already used for another request.',
  no_open_case: 'There is no open review case for this application.',
  item_closed: 'This document cannot take a new file right now.',
  too_many_uploads:
    'Too many uploads in progress for this document. Wait and retry.',
  version_limit: 'This document has too many versions. Contact Ops.',
  nothing_to_submit: 'There is nothing new to submit.',
  file_not_uploaded: 'This file was not uploaded.',
  file_quarantined: 'This file was not accepted.',
  item_not_pending: 'This document is not waiting for review.',
  file_changed:
    'A newer file was uploaded for this document. Reload and review it.',
  scan_not_clean:
    'This file has not passed the security check yet.',
  document_expired: 'This document has already expired.',
  reconsideration_closed:
    'Reconsideration can no longer be requested for this decision.',
  reconsideration_exists:
    'Reconsideration was already requested for this decision.',
  consent_outdated:
    'The privacy notice or Terms changed. Reload and read them again.',
  reconsideration_resolved: 'This request was already decided.',
};

// Details that are safe to return: state names, ids the caller may
// see, document type codes.
function safeDetails(reason: string, details?: string) {
  if (!details) return { reason };
  switch (reason) {
    case 'version_mismatch':
      return { reason, currentVersion: Number(details) };
    case 'invalid_state':
    case 'item_closed':
      return { reason, status: details };
    case 'item_not_pending':
      return { reason, reviewOutcome: details };
    case 'scan_not_clean':
      return { reason, scanState: details };
    case 'size_not_allowed':
      return { reason, maxBytes: Number(details) };
    case 'application_exists':
      return { reason, applicationId: details };
    case 'missing_required_items':
      return { reason, documentTypes: details.split(',') };
    default:
      return { reason };
  }
}

// The worker has not accepted the current privacy notice, Terms and
// consent (D-11). Screens send them to the consent page.
export function consentRequired(): AppError {
  return new AppError(403, 'consent_required',
    'Accept the privacy notice and Terms first.');
}

export function fromDbError(err: DbError): AppError {
  const reason = err.message ?? 'unknown';
  switch (err.code) {
    case 'CD401':
      return new AppError(401, 'unauthenticated', 'Sign in again.');
    case 'CD403':
      if (reason === 'consent_required') return consentRequired();
      return new AppError(403, 'forbidden',
        reason === 'escalation_required'
          ? 'Request access to this case before opening its files.'
          : 'Not allowed.',
        { reason });
    case 'CD404':
      return new AppError(404, 'not_found', 'Not found.');
    case 'CD409':
      return new AppError(409, 'conflict',
        MESSAGES[reason] ?? MESSAGES.invalid_state,
        safeDetails(reason, err.details));
    case 'CD400':
      return new AppError(400, 'validation_error',
        'Some fields are invalid.', safeDetails(reason, err.details));
    // check_violation, invalid input, out of range.
    case '23514':
    case '22P02':
    case '22003':
    case '22007':
    case '22008':
      return new AppError(400, 'validation_error',
        'Some fields are invalid.');
    case '23505':
      return new AppError(409, 'conflict',
        'This was already done.', { reason: 'duplicate' });
    default:
      return new AppError(500, 'internal', 'Something went wrong.');
  }
}
