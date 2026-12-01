// Retention periods (OD-06, DRAFT). Must match private.retention_rules
// in migration 20261201000200_consent_retention.sql; an integration
// test checks this. Nothing is deleted automatically yet: the
// database only reports what is past its period.

export type RetentionRule = {
  dataClass: string;
  // Postgres interval text, as retention_report() returns it.
  keepFor: string;
  label: string;
  period: string;
  startsFrom: string;
  action: 'delete' | 'review';
};

export const RETENTION_RULES: RetentionRule[] = [
  {
    dataClass: 'audit_events',
    keepFor: '7 years',
    label: 'Audit log (who did what, when; no file contents)',
    period: '7 years',
    startsFrom: 'the event',
    action: 'review',
  },
  {
    dataClass: 'closed_applications',
    keepFor: '5 years',
    label: 'Withdrawn or rejected applications, their documents '
      + 'and review decisions',
    period: '5 years',
    startsFrom: 'the application closes',
    action: 'review',
  },
  {
    dataClass: 'consent_records',
    keepFor: '7 years',
    label: 'Consent records (which version you accepted and when)',
    period: '7 years',
    startsFrom: 'you withdraw consent',
    action: 'review',
  },
  {
    dataClass: 'failed_uploads',
    keepFor: '30 days',
    label: 'Uploads that failed, expired or were not accepted',
    period: '30 days',
    startsFrom: 'the upload started',
    action: 'delete',
  },
  {
    dataClass: 'inactive_accounts',
    keepFor: '2 years',
    label: 'Accounts with no activity',
    period: '2 years',
    startsFrom: 'your last activity',
    action: 'review',
  },
  {
    dataClass: 'notifications',
    keepFor: '1 year',
    label: 'In-app notifications',
    period: '1 year',
    startsFrom: 'they are created',
    action: 'delete',
  },
];

export const ACTION_LABEL: Record<RetentionRule['action'], string> = {
  delete: 'Deleted',
  review: 'Reviewed, then deleted or anonymised',
};
