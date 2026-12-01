// Consent wording on the worker consent screen, version
// LEGAL_VERSIONS.processing_consent. DRAFT (OD-14, OD-22, OD-28).
// Each statement is its own checkbox; all three are required.

export const CONSENT_INTRO =
  'Before you add your details or upload documents, please read and '
  + 'agree to the following. You can withdraw your consent later from '
  + 'Privacy and consent in your dashboard.';

export const CONSENT_STATEMENTS = {
  privacy_notice:
    'I have read the privacy notice and understand how CD Care uses '
    + 'my personal information.',
  terms: 'I agree to the Terms of use.',
  processing_consent:
    'I consent to CD Care collecting, storing and checking my personal '
    + 'and sensitive personal information (including my date of birth, '
    + 'sex as on passport, government ID, passport, licence and other '
    + 'documents) to verify my credentials, as described in the '
    + 'privacy notice.',
} as const;

// What the worker is agreeing to, in short, above the checkboxes.
export const CONSENT_SUMMARY = [
  'Only CD Care staff working on your case see your documents, after '
    + 'a malware check.',
  'Employers cannot see your information. Sharing needs your separate '
    + 'consent.',
  'You can see, correct or ask us to delete your information.',
];
