import type {
  Membership,
  UserActor,
} from '@/server/identity/actor';
import type {
  ApplicationFacts,
  FileFacts,
} from '@/server/identity/authorize';

// Mirrors the synthetic seed (supabase/seed.sql). No real people.
export const IDS = {
  workerA: '00000000-0000-4000-a000-00000000000a',
  workerB: '00000000-0000-4000-a000-00000000000b',
  reviewerAssigned: '00000000-0000-4000-a000-0000000000c1',
  reviewerOther: '00000000-0000-4000-a000-0000000000c2',
  admin: '00000000-0000-4000-a000-0000000000ad',
  employer: '00000000-0000-4000-a000-0000000000e1',
  opsOrg: '00000000-0000-4000-b000-000000000001',
  employerOrg: '00000000-0000-4000-b000-000000000002',
};

function ops(role: Membership['role'], files = false): Membership {
  return {
    orgId: IDS.opsOrg,
    orgKind: 'cdcare_ops',
    orgStatus: 'active',
    role,
    canAccessApplicantFiles: files,
  };
}

function user(userId: string, memberships: Membership[]): UserActor {
  return { kind: 'user', userId, active: true, memberships };
}

export const actors = {
  workerA: user(IDS.workerA, []),
  workerB: user(IDS.workerB, []),
  reviewerAssigned: user(IDS.reviewerAssigned, [ops('ops_reviewer')]),
  reviewerOther: user(IDS.reviewerOther, [ops('ops_reviewer')]),
  admin: user(IDS.admin, [ops('ops_admin', true)]),
  adminNoFiles: user(IDS.admin, [ops('ops_admin')]),
  employer: user(IDS.employer, [{
    orgId: IDS.employerOrg,
    orgKind: 'employer',
    orgStatus: 'active',
    role: 'employer_admin',
    canAccessApplicantFiles: false,
  }]),
};

export function appOfA(
  over: Partial<ApplicationFacts> = {},
): ApplicationFacts {
  return {
    type: 'application',
    id: 'app-a',
    ownerId: IDS.workerA,
    stage: 'credentials',
    status: 'in_review',
    assignedReviewerId: IDS.reviewerAssigned,
    ...over,
  };
}

export function fileOfA(over: Partial<FileFacts> = {}): FileFacts {
  return {
    type: 'file',
    application: appOfA(),
    scanState: 'clean',
    itemOpen: false,
    ...over,
  };
}
