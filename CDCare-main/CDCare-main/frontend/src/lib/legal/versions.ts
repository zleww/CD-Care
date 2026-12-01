// Current versions of the legal documents. Must match the rows marked
// is_current in public.legal_documents (migration
// 20261201000200_consent_retention.sql); a test checks this.
//
// Every wording change is a new version: workers accept it again
// before their data is processed further. All are DRAFT until the
// owner and an adviser approve them (OD-06, OD-14, OD-22, OD-38).

export const LEGAL_KINDS = [
  'privacy_notice',
  'terms',
  'processing_consent',
] as const;

export type LegalKind = (typeof LEGAL_KINDS)[number];

export const LEGAL_VERSIONS: Record<LegalKind, string> = {
  privacy_notice: '2026-12-01.2-draft',
  terms: '2026-12-01.2-draft',
  processing_consent: '2026-12-01-draft',
};

export const LEGAL_STATUS = 'draft' as const;

// Shown on the pages. Updated with each version.
export const LEGAL_UPDATED = '1 December 2026';
