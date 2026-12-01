import type { LegalText } from './types';

// Terms of use, version LEGAL_VERSIONS.terms. DRAFT: the owner and an
// adviser must approve it before launch (D-11). Bracketed items are
// decisions, not wording to ship.

export const TERMS: LegalText = {
  title: 'Terms of use',
  summary:
    'The agreement between you and CD Care when you create an account '
    + 'and use the service to have your documents checked.',
  sections: [
    {
      id: 'about',
      title: 'About these terms',
      blocks: [
        {
          kind: 'p',
          text: 'These terms apply when you create a CD Care account or '
            + 'use the service. By accepting them you agree to them. '
            + 'Our privacy notice explains how we handle your personal '
            + 'information and is part of this agreement.',
        },
        {
          kind: 'p',
          text: 'You contract with CDCare, United States.',
        },
        {
          kind: 'todo',
          text: 'Full business address of CDCare.',
        },
      ],
    },
    {
      id: 'service',
      title: 'What CD Care does',
      blocks: [
        {
          kind: 'p',
          text: 'CD Care gives you a checklist of documents for your '
            + 'profession and destination, stores the documents you '
            + 'upload, and has trained staff check them. You see the '
            + 'outcome of each check and what to fix.',
        },
        {
          kind: 'p',
          text: 'A verification means our staff found your documents '
            + 'consistent and current when they checked them. It is '
            + 'not a licence, a visa, a recognition decision by a '
            + 'foreign authority, or a promise of a job. Verifications '
            + 'expire (at most 24 months) and may need new documents.',
        },
        {
          kind: 'todo',
          text: 'Whether CD Care acts as a recruitment or placement '
            + 'agency and its licensing status with the Department of '
            + 'Migrant Workers. Adviser to confirm before any job '
            + 'matching is offered.',
        },
      ],
    },
    {
      id: 'account',
      title: 'Your account',
      blocks: [
        {
          kind: 'list',
          items: [
            'You must be at least 18 years old.',
            'Use your own email and keep your password secret. Tell us '
              + 'if you think someone else used your account.',
            'One person, one account. Do not create an account for '
              + 'someone else.',
          ],
        },
        {
          kind: 'todo',
          text: 'Whether students under 18 may join through a school, '
            + 'with a parent or guardian\'s consent (OD-04).',
        },
      ],
    },
    {
      id: 'your-information',
      title: 'Your information and documents',
      blocks: [
        {
          kind: 'list',
          items: [
            'Give true, complete information that matches your '
              + 'passport and other documents.',
            'Upload only genuine documents that belong to you.',
            'Keep your details up to date while your application is '
              + 'open.',
          ],
        },
        {
          kind: 'p',
          text: 'If a document is found to be altered or false, we may '
            + 'reject your application and suspend your account. You '
            + 'will be told the reason and may ask for '
            + 'reconsideration.',
        },
        {
          kind: 'todo',
          text: 'Whether and when CD Care reports suspected forgery to '
            + 'authorities. Adviser to confirm.',
        },
      ],
    },
    {
      id: 'fees',
      title: 'Fees',
      blocks: [
        {
          kind: 'p',
          text: 'Workers are not charged for the pilot.',
        },
        {
          kind: 'todo',
          text: 'Fee model after the pilot, if any, and rules on '
            + 'placement fees under Philippine law.',
        },
      ],
    },
    {
      id: 'acceptable-use',
      title: 'Acceptable use',
      blocks: [
        {
          kind: 'p',
          text: 'Do not upload malware, try to reach information that '
            + 'is not yours, overload or probe the service, or use it '
            + 'for anything unlawful. We may suspend an account that '
            + 'does.',
        },
      ],
    },
    {
      id: 'ending',
      title: 'Ending your use',
      blocks: [
        {
          kind: 'p',
          text: 'You may stop using CD Care and withdraw your consent '
            + 'at any time from Privacy and consent in your dashboard. '
            + 'What we keep afterwards, and for how long, is in the '
            + 'privacy notice.',
        },
      ],
    },
    {
      id: 'liability',
      title: 'Responsibility',
      blocks: [
        {
          kind: 'p',
          text: 'We check documents with care, but we rely on what you '
            + 'and issuing bodies provide. Employers and receiving '
            + 'bodies make their own decisions.',
        },
        {
          kind: 'todo',
          text: 'Limits of liability and any warranties. Adviser to '
            + 'draft under Philippine law and consumer protection '
            + 'rules.',
        },
      ],
    },
    {
      id: 'law',
      title: 'Governing law and changes',
      blocks: [
        {
          kind: 'p',
          text: 'These terms are governed by the laws of the '
            + 'Philippines. When they change, the version changes and '
            + 'we ask you to accept the new version before you add '
            + 'more information.',
        },
        {
          kind: 'todo',
          text: 'Venue for disputes and the contact for complaints.',
        },
      ],
    },
  ],
};
