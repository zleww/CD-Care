import type { LegalText } from './types';
import { CONSENT_STATEMENTS } from './consent';
import { ACTION_LABEL, RETENTION_RULES } from './retention';

// Privacy notice, version LEGAL_VERSIONS.privacy_notice. DRAFT: the
// owner and an adviser must approve it before launch (OD-14, D-11).
// It describes what the code does today; keep the two in step.

export const PRIVACY_NOTICE: LegalText = {
  title: 'Privacy notice',
  summary:
    'What personal information CD Care collects from healthcare '
    + 'workers, why, who can see it, how long it is kept and how to '
    + 'use your rights under the Data Privacy Act of 2012 (RA 10173).',
  sections: [
    {
      id: 'who-we-are',
      title: 'Who we are',
      blocks: [
        {
          kind: 'p',
          text: 'CD Care checks the documents of Philippine healthcare '
            + 'workers who want to work abroad, so that employers and '
            + 'receiving bodies can rely on them. For the information '
            + 'in this notice, CD Care is the personal information '
            + 'controller.',
        },
        {
          kind: 'p',
          text: 'Controller: CDCare, United States.',
        },
        {
          kind: 'todo',
          text: 'Full business address and NPC registration number of '
            + 'the controller.',
        },
        {
          kind: 'todo',
          text: 'Name and contact details of the Data Protection '
            + 'Officer (email and postal address).',
        },
      ],
    },
    {
      id: 'what-we-collect',
      title: 'What we collect',
      blocks: [
        {
          kind: 'table',
          head: ['Information', 'Examples', 'Where it comes from'],
          rows: [
            ['Account', 'Email, username, password (stored only as a '
              + 'hash by our sign-in provider)', 'You'],
            ['Profile', 'Full name, date of birth, nationality, home '
              + 'address, mobile number', 'You'],
            ['Sex (as on passport)', 'Male or female, as printed on '
              + 'your passport', 'You'],
            ['Work and eligibility', 'Profession, destination, PRC '
              + 'licence status, number and expiry, years of practice, '
              + 'current employer, English level', 'You'],
            ['Documents', 'Government ID, passport, licence, '
              + 'diplomas, transcripts, employment certificates, '
              + 'police clearance, language and exam results',
            'You'],
            ['Review records', 'Decisions on each document, reasons '
              + 'shown to you, internal notes by reviewers', 'CD Care '
              + 'staff'],
            ['Activity records', 'Audit log of actions on your '
              + 'application, sign-in session cookies, in-app '
              + 'notifications', 'Our systems'],
          ],
        },
        {
          kind: 'p',
          text: 'Your government ID numbers, licence details, date of '
            + 'birth and the documents you upload are sensitive '
            + 'personal information under section 3(l) of RA 10173. '
            + 'We treat sex as on passport the same way.',
        },
        {
          kind: 'todo',
          text: 'Adviser to confirm whether sex as on passport is '
            + 'sensitive personal information (section 3(l) names '
            + '"sexual life", not sex) and the lawful basis that '
            + 'applies (D-13).',
        },
        {
          kind: 'p',
          text: 'We do not collect selfies, fingerprints or other '
            + 'biometric data.',
        },
      ],
    },
    {
      id: 'why',
      title: 'Why we use it',
      blocks: [
        {
          kind: 'list',
          items: [
            'To create and secure your account.',
            'To build the document checklist for your profession and '
              + 'destination.',
            'To check that your documents are genuine, current and '
              + 'match each other (name, birth date, licence).',
            'To tell you the outcome of each check and what to fix.',
            'To keep a record of who did what, so mistakes and misuse '
              + 'can be traced.',
            'To meet legal obligations and answer lawful requests.',
          ],
        },
        {
          kind: 'p',
          text: 'Sex as on passport is collected because visa and '
            + 'employer forms abroad ask for it and it must match your '
            + 'passport.',
        },
        {
          kind: 'p',
          text: 'Every decision on your documents is made by a person. '
            + 'We do not use automated decision-making or profiling '
            + 'about you.',
        },
      ],
    },
    {
      id: 'lawful-basis',
      title: 'Lawful basis',
      blocks: [
        {
          kind: 'p',
          text: 'We process your sensitive personal information on the '
            + 'basis of your consent (RA 10173 section 13(a)), which '
            + 'you give before you add your details or upload any '
            + 'document. Other personal information is processed to '
            + 'provide the service you asked for (section 12(b)) and '
            + 'with your consent.',
        },
        {
          kind: 'p',
          text: 'The consent you give reads: "'
            + CONSENT_STATEMENTS.processing_consent + '"',
        },
        {
          kind: 'todo',
          text: 'Adviser to confirm the lawful bases and whether any '
            + 'processing relies on legal obligation or legitimate '
            + 'interest instead.',
        },
      ],
    },
    {
      id: 'who-sees-it',
      title: 'Who can see it',
      blocks: [
        {
          kind: 'list',
          items: [
            'You can see everything you entered and every document '
              + 'you uploaded, with the reasons given to you.',
            'A CD Care reviewer assigned to your case can see your '
              + 'profile (not your sex as on passport), your answers '
              + 'and your documents, and only once a document has '
              + 'passed the malware scan.',
            'CD Care Ops admins can see the review queue. They open a '
              + 'document only through time-limited access to one case, '
              + 'with a recorded reason; each access is logged.',
            'Employers and facilities cannot see your information or '
              + 'documents. Sharing with an employer will only ever '
              + 'happen with your separate, specific consent.',
          ],
        },
        {
          kind: 'p',
          text: 'Service providers that store or process information for '
            + 'us, under a written agreement:',
        },
        {
          kind: 'list',
          items: [
            'Supabase: database, file storage and sign-in.',
            'Our application hosting provider.',
          ],
        },
        {
          kind: 'p',
          text: 'Uploaded files are checked for malware by a scanner '
            + 'that we run ourselves (ClamAV). Your files are not sent '
            + 'to an outside scanning company.',
        },
        {
          kind: 'todo',
          text: 'Hosting provider name, data location (region) and '
            + 'whether information leaves the Philippines (OD-15). '
            + 'Data-sharing or outsourcing agreements to be listed.',
        },
        {
          kind: 'p',
          text: 'We do not sell your information. We disclose it to '
            + 'authorities only when the law requires it.',
        },
      ],
    },
    {
      id: 'retention',
      title: 'How long we keep it',
      blocks: [
        {
          kind: 'p',
          text: 'We keep your account and open or verified '
            + 'applications while you use CD Care. After that:',
        },
        {
          kind: 'table',
          head: ['Information', 'Kept for', 'Counted from', 'Then'],
          rows: RETENTION_RULES.map((r) => [
            r.label, r.period, r.startsFrom, ACTION_LABEL[r.action],
          ]),
        },
        {
          kind: 'p',
          text: 'Information may be kept longer only when the law '
            + 'requires it or a legal claim is pending.',
        },
        {
          kind: 'p',
          text: 'When a period ends, a scheduled job deletes the records, '
            + 'or our Data Protection Officer reviews them and then '
            + 'deletes or anonymises them. A request to erase your '
            + 'information is handled by the Data Protection Officer '
            + 'the same way, except for records we must keep by law.',
        },
      ],
    },
    {
      id: 'security',
      title: 'How we protect it',
      blocks: [
        {
          kind: 'list',
          items: [
            'Documents are kept in private storage. They open only '
              + 'through short-lived links given to people allowed to '
              + 'see them.',
            'Every upload is checked for type, size and malware before '
              + 'a reviewer can open it.',
            'Access is limited by role and by case, and checked on '
              + 'the server for every request.',
            'Sign-in uses secure, HttpOnly cookies, and repeated '
              + 'sign-in attempts are limited.',
            'Actions on your application are recorded in an audit '
              + 'log.',
          ],
        },
        {
          kind: 'p',
          text: 'If a breach puts your information at risk, we will '
            + 'notify the National Privacy Commission and you within '
            + '72 hours of learning of it, as the law requires.',
        },
      ],
    },
    {
      id: 'your-rights',
      title: 'Your rights',
      blocks: [
        {
          kind: 'p',
          text: 'Under RA 10173 you have the right to:',
        },
        {
          kind: 'list',
          items: [
            'be informed about how your information is used;',
            'access your information and get a copy of it;',
            'correct information that is wrong or out of date;',
            'object to processing, and withdraw your consent;',
            'have your information blocked or erased when it is no '
              + 'longer needed or was processed unlawfully;',
            'get your information in a portable format;',
            'claim damages; and',
            'file a complaint with the National Privacy Commission.',
          ],
        },
        {
          kind: 'p',
          text: 'You can withdraw your consent at any time from Privacy '
            + 'and consent in your dashboard. After that we stop '
            + 'processing your information for new checks, and you '
            + 'cannot add details or documents until you consent '
            + 'again. Withdrawing does not undo checks already done. '
            + 'Records we must keep follow the periods above.',
        },
        {
          kind: 'todo',
          text: 'How to send an access, correction or erasure request '
            + '(DPO contact), how we verify identity, and the response '
            + 'time.',
        },
      ],
    },
    {
      id: 'changes',
      title: 'Changes to this notice',
      blocks: [
        {
          kind: 'p',
          text: 'When this notice changes, the version above changes '
            + 'and we ask you to read and accept it again before '
            + 'adding more information.',
        },
      ],
    },
  ],
};
