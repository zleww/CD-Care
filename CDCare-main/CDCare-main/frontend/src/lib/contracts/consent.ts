import { z } from 'zod';
import type { LegalKind } from '@/lib/legal/versions';

// Worker consent to the privacy notice, Terms and processing of
// sensitive personal information (launch gate D-11, DRAFT text).

const version = z.string().regex(/^[a-z0-9][a-z0-9.-]{2,39}$/);

// The versions the worker was shown. If any is no longer current the
// server answers 409 consent_outdated and records nothing.
export const consentAcceptRequest = z.object({
  privacyNotice: version,
  terms: version,
  processingConsent: version,
}).strict();

export type ConsentDocument = {
  kind: LegalKind;
  version: string;
  status: 'draft' | 'approved';
  accepted: boolean;
};

export type ConsentStatus = {
  // True when every current required document is accepted.
  complete: boolean;
  documents: ConsentDocument[];
  // Latest live acceptance, if any.
  acceptedAt: string | null;
};
