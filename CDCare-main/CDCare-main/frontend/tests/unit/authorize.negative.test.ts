import { describe, expect, it } from 'vitest';
import {
  authorize,
  type ApplicationAction,
  type FileAction,
} from '@/server/identity/authorize';
import { ANONYMOUS } from '@/server/identity/actor';
import { actors, appOfA, fileOfA } from './fixtures';

// Acceptance item 4 (docs/04-permission-matrix.md): another worker,
// an unrelated employer and an unassigned reviewer get 404 for every
// action on worker A's application and files.

const APP_ACTIONS: ApplicationAction[] = [
  'application.read',
  'application.withdraw',
  'application.assign',
  'checklist.read',
  'intake.save_draft',
  'intake.submit',
  'intake.start_review',
  'intake.decide',
  'credentials.submit',
  'credentials.decide',
  'review.read_internal_note',
];

const FILE_ACTIONS: FileAction[] = [
  'file.read_metadata',
  'file.read_content',
  'file.upload',
];

const OUTSIDERS = {
  'another worker': actors.workerB,
  'an unrelated employer': actors.employer,
  'an unassigned reviewer': actors.reviewerOther,
};

// States where owner or reviewer actions would otherwise be allowed.
const APP_STATES = [
  appOfA(),
  appOfA({ stage: 'intake', status: 'draft' }),
  appOfA({ stage: 'intake', status: 'submitted' }),
  appOfA({ stage: 'intake', status: 'in_review' }),
  appOfA({ stage: 'credentials', status: 'action_required' }),
];

describe.each(Object.entries(OUTSIDERS))('%s', (_label, actor) => {
  it.each(APP_ACTIONS)('gets 404 for %s', (action) => {
    for (const app of APP_STATES) {
      expect(authorize(actor, action, app)).toEqual({
        allowed: false,
        status: 404,
        reason: 'not_found',
      });
    }
  });

  it.each(FILE_ACTIONS)('gets 404 for %s', (action) => {
    const files = [
      fileOfA(),
      fileOfA({ itemOpen: true, scanState: 'not_scanned' }),
    ];
    for (const file of files) {
      expect(authorize(actor, action, file)).toMatchObject({
        allowed: false,
        status: 404,
      });
    }
  });
});

describe('anonymous caller', () => {
  it('gets 401 for every action', () => {
    expect(authorize(ANONYMOUS, 'application.read', appOfA()))
      .toMatchObject({ allowed: false, status: 401 });
    expect(authorize(ANONYMOUS, 'file.read_content', fileOfA()))
      .toMatchObject({ allowed: false, status: 401 });
    expect(authorize(ANONYMOUS, 'queue.read'))
      .toMatchObject({ allowed: false, status: 401 });
  });
});

describe('suspended account', () => {
  it('is denied even on its own application', () => {
    const suspended = { ...actors.workerA, active: false };
    expect(authorize(suspended, 'application.read', appOfA()))
      .toMatchObject({ allowed: false, status: 404 });
    expect(authorize(suspended, 'application.create'))
      .toMatchObject({ allowed: false, status: 403 });
  });
});

describe('reviewer who lost the assignment', () => {
  it('gets 404 once the case has no live assignment', () => {
    const app = appOfA({ assignedReviewerId: null });
    expect(
      authorize(actors.reviewerAssigned, 'application.read', app),
    ).toMatchObject({ allowed: false, status: 404 });
  });
});

describe('revoked or pending staff membership', () => {
  it('a reviewer in a suspended ops org is not staff', () => {
    const reviewer = {
      ...actors.reviewerAssigned,
      memberships: actors.reviewerAssigned.memberships.map((m) => ({
        ...m,
        orgStatus: 'suspended' as const,
      })),
    };
    expect(authorize(reviewer, 'application.read', appOfA()))
      .toMatchObject({ allowed: false, status: 404 });
    expect(authorize(reviewer, 'queue.read'))
      .toMatchObject({ allowed: false, status: 403 });
  });
});

describe('global actions', () => {
  it('only workers create applications', () => {
    for (const a of [actors.employer, actors.reviewerOther, actors.admin]) {
      expect(authorize(a, 'application.create'))
        .toMatchObject({ allowed: false, status: 403 });
    }
  });

  it('workers and employers cannot see the queue', () => {
    for (const a of [actors.workerA, actors.employer]) {
      expect(authorize(a, 'queue.read'))
        .toMatchObject({ allowed: false, status: 403 });
    }
  });

  it('only ops admins manage staff, audit, orgs and requirements', () => {
    const adminOnly = [
      'audit.read',
      'staff.manage',
      'employer_org.approve',
      'requirement_set.manage',
    ] as const;
    for (const action of adminOnly) {
      for (const a of [
        actors.workerA,
        actors.employer,
        actors.reviewerAssigned,
      ]) {
        expect(authorize(a, action))
          .toMatchObject({ allowed: false, status: 403 });
      }
    }
  });
});

describe('own notifications: denials', () => {
  it('anonymous gets 401, a suspended account 403', () => {
    expect(authorize(ANONYMOUS, 'notification.read_own'))
      .toMatchObject({ allowed: false, status: 401 });
    expect(authorize({ ...actors.workerA, active: false },
      'notification.read_own'))
      .toMatchObject({ allowed: false, status: 403 });
  });
});
