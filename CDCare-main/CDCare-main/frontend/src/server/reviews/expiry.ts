// Verification expiry from the checklist rule and the dates the
// reviewer read on the document. Mirrors private.credential_expiry()
// in supabase/migrations/20261130000200_credential_review.sql, which
// is the rule that counts; this copy gives clear answers and tests.
//
// Calendar days are Philippine days (UTC+8, no daylight saving). The
// result is exclusive: the verification ends at that instant.

export const MAX_VALIDITY_MONTHS = 24;
const MANILA_OFFSET_MS = 8 * 3_600_000;

export type ExpiryError =
  | 'issue_date_required'
  | 'issued_in_future'
  | 'invalid_dates'
  | 'document_expired';

export type ExpiryResult =
  | { ok: true; expiresAt: Date }
  | { ok: false; reason: ExpiryError };

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
}

function fmt(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-`
    + String(d).padStart(2, '0');
}

// Like Postgres date + interval 'n months': the day is clamped to the
// last day of the target month.
export function addMonths(date: string, n: number): string {
  const [y, m, d] = parts(date);
  const idx = y * 12 + (m - 1) + n;
  const ty = Math.floor(idx / 12);
  const tm = (idx % 12) + 1;
  const last = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  return fmt(ty, tm, Math.min(d, last));
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = parts(date);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function manilaDate(now: Date): string {
  return new Date(now.getTime() + MANILA_OFFSET_MS)
    .toISOString().slice(0, 10);
}

export function startOfManilaDay(date: string): Date {
  return new Date(`${date}T00:00:00+08:00`);
}

export function credentialExpiry(input: {
  validityMonths: number | null;
  issuedOn: string | null;
  expiresOn: string | null;
  now?: Date;
}): ExpiryResult {
  const now = input.now ?? new Date();
  const today = manilaDate(now);
  const { validityMonths, issuedOn, expiresOn } = input;
  if (issuedOn && issuedOn > today) {
    return { ok: false, reason: 'issued_in_future' };
  }
  if (issuedOn && expiresOn && expiresOn < issuedOn) {
    return { ok: false, reason: 'invalid_dates' };
  }
  if (validityMonths !== null && !issuedOn) {
    return { ok: false, reason: 'issue_date_required' };
  }

  const ends = [addMonths(today, MAX_VALIDITY_MONTHS)];
  if (expiresOn) ends.push(addDays(expiresOn, 1));
  if (validityMonths !== null && issuedOn) {
    ends.push(addMonths(issuedOn, validityMonths));
  }
  // ISO dates sort as strings.
  const end = startOfManilaDay([...ends].sort()[0]);
  if (end.getTime() <= now.getTime()) {
    return { ok: false, reason: 'document_expired' };
  }
  return { ok: true, expiresAt: end };
}
