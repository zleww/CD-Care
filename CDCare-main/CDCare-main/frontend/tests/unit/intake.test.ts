import { describe, expect, it } from 'vitest';
import {
  createApplicationRequest,
  decisionRequest,
  saveDraftRequest,
} from '@/lib/contracts/intake';
import { ANONYMOUS } from '@/server/identity/actor';
import { authorize } from '@/server/identity/authorize';
import {
  allowedIntakeActions,
  nextActionFor,
} from '@/server/intake/intake-service';
import { actors, appOfA } from './fixtures';

// Stage 0 rules that need no database: who may start a review and
// open an application, which actions each role is offered per state,
// and the request contracts.

const draft = appOfA({ stage: 'intake', status: 'draft' });
const submitted = appOfA({ stage: 'intake', status: 'submitted' });
const inReview = appOfA({ stage: 'intake', status: 'in_review' });
const actionRequired = appOfA({
  stage: 'intake', status: 'action_required',
});

describe('denied first', () => {
  it('the owner cannot start a review or decide', () => {
    expect(authorize(actors.workerA, 'intake.start_review', submitted))
      .toMatchObject({ allowed: false, status: 403 });
    expect(authorize(actors.workerA, 'intake.decide', inReview))
      .toMatchObject({ allowed: false, status: 403 });
  });

  it('start review needs status submitted', () => {
    for (const app of [draft, inReview, actionRequired]) {
      expect(authorize(actors.reviewerAssigned, 'intake.start_review',
        app)).toMatchObject({ allowed: false, status: 409 });
    }
  });

  it('staff and anonymous callers cannot create applications', () => {
    for (const actor of [actors.admin, actors.reviewerOther,
      actors.employer]) {
      expect(authorize(actor, 'application.create'))
        .toMatchObject({ allowed: false, status: 403 });
      expect(authorize(actor, 'worker_profile.write'))
        .toMatchObject({ allowed: false, status: 403 });
    }
    expect(authorize(ANONYMOUS, 'application.create'))
      .toMatchObject({ allowed: false, status: 401 });
  });

  it('outsiders are offered no actions', () => {
    for (const actor of [actors.workerB, actors.employer,
      actors.reviewerOther]) {
      expect(allowedIntakeActions(actor, submitted)).toEqual([]);
    }
  });
});

describe('allowed actions per state', () => {
  it('owner in draft can save, submit and withdraw', () => {
    expect(allowedIntakeActions(actors.workerA, draft))
      .toEqual(['save_draft', 'submit', 'withdraw']);
  });

  it('owner waits while submitted or in review', () => {
    expect(allowedIntakeActions(actors.workerA, submitted)).toEqual([]);
    expect(allowedIntakeActions(actors.workerA, inReview)).toEqual([]);
  });

  it('assigned reviewer starts, then decides', () => {
    expect(allowedIntakeActions(actors.reviewerAssigned, submitted))
      .toEqual(['start_review']);
    expect(allowedIntakeActions(actors.reviewerAssigned, inReview))
      .toEqual(['decide']);
  });

  it('ops admin can also assign while a case is open', () => {
    expect(allowedIntakeActions(actors.admin, submitted))
      .toEqual(['assign', 'start_review']);
    expect(allowedIntakeActions(actors.admin, draft)).toEqual([]);
  });
});

describe('next action', () => {
  it('tells the owner what to do', () => {
    expect(nextActionFor(draft, true).code).toBe('complete_intake');
    expect(nextActionFor(actionRequired, true).code)
      .toBe('answer_request');
    expect(nextActionFor(inReview, true).code).toBe('wait_for_review');
    expect(nextActionFor(appOfA({ stage: 'credentials',
      status: 'draft' }), true).code).toBe('continue_to_credentials');
  });

  it('tells staff to review', () => {
    expect(nextActionFor(submitted, false).code).toBe('review');
  });
});

describe('contracts', () => {
  it('requires a worker reason unless approving', () => {
    expect(decisionRequest.safeParse({
      expectedVersion: 1, decision: 'reject',
    }).success).toBe(false);
    expect(decisionRequest.safeParse({
      expectedVersion: 1, decision: 'reject', workerReason: '  ',
    }).success).toBe(false);
    expect(decisionRequest.safeParse({
      expectedVersion: 1, decision: 'approve',
    }).success).toBe(true);
  });

  it('rejects unknown draft fields and empty drafts', () => {
    expect(saveDraftRequest.safeParse({
      expectedVersion: 1, answers: { salary: 1 },
    }).success).toBe(false);
    expect(saveDraftRequest.safeParse({
      expectedVersion: 1, answers: {},
    }).success).toBe(false);
  });

  it('rejects a licence number without a licence', () => {
    expect(saveDraftRequest.safeParse({
      expectedVersion: 1,
      answers: { licenseStatus: 'none', licenseNumber: 'X-1' },
    }).success).toBe(false);
  });

  it('accepts codes as data, not a fixed list', () => {
    expect(createApplicationRequest.safeParse({
      profession: 'caregiver', destination: 'JP',
    }).success).toBe(true);
    expect(createApplicationRequest.safeParse({
      profession: 'Nurse', destination: 'germany',
    }).success).toBe(false);
  });
});
