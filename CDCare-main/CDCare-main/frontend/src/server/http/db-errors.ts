import { AppError } from './errors';

// Maps errors from the workflow functions (supabase/migrations/
// 20261129000100_intake_workflow.sql) and Postgres constraints to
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
};

// Details that are safe to return: state names, ids the caller may
// see, document type codes.
function safeDetails(reason: string, details?: string) {
  if (!details) return { reason };
  switch (reason) {
    case 'version_mismatch':
      return { reason, currentVersion: Number(details) };
    case 'invalid_state':
      return { reason, status: details };
    case 'application_exists':
      return { reason, applicationId: details };
    case 'missing_required_items':
      return { reason, documentTypes: details.split(',') };
    default:
      return { reason };
  }
}

export function fromDbError(err: DbError): AppError {
  const reason = err.message ?? 'unknown';
  switch (err.code) {
    case 'CD401':
      return new AppError(401, 'unauthenticated', 'Sign in again.');
    case 'CD403':
      return new AppError(403, 'forbidden', 'Not allowed.',
        { reason });
    case 'CD404':
      return new AppError(404, 'not_found', 'Not found.');
    case 'CD409':
      return new AppError(409, 'conflict',
        MESSAGES[reason] ?? MESSAGES.invalid_state,
        safeDetails(reason, err.details));
    case 'CD400':
      return new AppError(400, 'validation_error',
        'Some fields are invalid.', { reason });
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
