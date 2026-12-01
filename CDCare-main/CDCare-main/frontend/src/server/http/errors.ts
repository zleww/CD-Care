// Typed errors that route handlers turn into JSON responses. Messages
// are safe to show to the caller; never put secrets or PII in them.

export type ErrorCode =
  | 'validation_error'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limited'
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'wrong_portal'
  | 'organization_pending'
  | 'bad_origin'
  | 'consent_required'
  | 'internal';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export type ErrorBody = {
  error: { code: ErrorCode; message: string; details?: unknown };
};
