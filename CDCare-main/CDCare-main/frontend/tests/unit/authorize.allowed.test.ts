import { describe, expect, it } from 'vitest';
import { authorize } from '@/server/identity/authorize';
import { actors, appOfA, fileOfA } from './fixtures';

const ALLOWED = { allowed: true };

describe('owner worker', () => {
  const owner = actors.workerA;

  it('reads own application, checklist and file', () => {
    expect(authorize(owner, 'application.read', appOfA()))
      .toEqual(ALLOWED);
    expect(authorize(owner, 'checklist.read', appOfA()))
      .toEqual(ALLOWED);
    expect(authorize(owner, 'file.read_content', fileOfA({
      scanState: 'pending',
    }))).toEqual(ALLOWED);
  });

  it('never gets the internal note', () => {
    expect(authorize(owner, 'review.read_internal_note', appOfA()))
      .toMatchObject({ allowed: false, status: 403 });
  });

  it('edits and submits intake only in draft or action_required', () => {
    const draft = appOfA({ stage: 'intake', status: 'draft' });
    expect(authorize(owner, 'intake.save_draft', draft))
      .toEqual(ALLOWED);
    expect(authorize(owner, 'intake.submit', draft)).toEqual(ALLOWED);
    const review = appOfA({ stage: 'intake', status: 'in_review' });
    expect(authorize(owner, 'intake.submit', review))
      .toMatchObject({ allowed: false, status: 409 });
  });

  it('cannot decide own case', () => {
    expect(authorize(owner, 'credentials.decide', appOfA()))
      .toMatchObject({ allowed: false, status: 403 });
  });

  it('uploads only into an open item', () => {
    expect(authorize(owner, 'file.upload', fileOfA({ itemOpen: true })))
      .toEqual(ALLOWED);
    expect(authorize(owner, 'file.upload', fileOfA()))
      .toMatchObject({ allowed: false, status: 409 });
  });

  it('creates applications', () => {
    expect(authorize(owner, 'application.create')).toEqual(ALLOWED);
  });
});

describe('assigned reviewer', () => {
  const reviewer = actors.reviewerAssigned;

  it('reads the case and the internal note', () => {
    expect(authorize(reviewer, 'application.read', appOfA()))
      .toEqual(ALLOWED);
    expect(authorize(reviewer, 'review.read_internal_note', appOfA()))
      .toEqual(ALLOWED);
  });

  it('decides only in_review in the matching stage', () => {
    expect(authorize(reviewer, 'credentials.decide', appOfA()))
      .toEqual(ALLOWED);
    expect(authorize(reviewer, 'intake.decide', appOfA()))
      .toMatchObject({ allowed: false, status: 409 });
    const waiting = appOfA({ status: 'action_required' });
    expect(authorize(reviewer, 'credentials.decide', waiting))
      .toMatchObject({ allowed: false, status: 409 });
  });

  it('sees file content only after a clean scan', () => {
    expect(authorize(reviewer, 'file.read_content', fileOfA()))
      .toEqual(ALLOWED);
    for (const scanState of [
      'not_scanned', 'pending', 'infected', 'error',
    ] as const) {
      expect(authorize(reviewer, 'file.read_content', fileOfA({
        scanState,
      }))).toMatchObject({ allowed: false, status: 409 });
    }
  });

  it('cannot upload, assign or edit the worker draft', () => {
    expect(authorize(reviewer, 'file.upload', fileOfA({
      itemOpen: true,
    }))).toMatchObject({ allowed: false, status: 403 });
    expect(authorize(reviewer, 'application.assign', appOfA()))
      .toMatchObject({ allowed: false, status: 403 });
    const draft = appOfA({ stage: 'intake', status: 'draft' });
    expect(authorize(reviewer, 'intake.save_draft', draft))
      .toMatchObject({ allowed: false, status: 403 });
  });
});

describe('ops admin', () => {
  it('reads any case and assigns it', () => {
    const app = appOfA({ assignedReviewerId: null });
    expect(authorize(actors.admin, 'application.read', app))
      .toEqual(ALLOWED);
    expect(authorize(actors.admin, 'application.assign', app))
      .toEqual(ALLOWED);
    expect(authorize(actors.admin, 'queue.read')).toEqual(ALLOWED);
    expect(authorize(actors.admin, 'audit.read')).toEqual(ALLOWED);
  });

  it('needs the file permission and a case grant for content', () => {
    // OD-32: no global admin file access.
    expect(authorize(actors.admin, 'file.read_content', fileOfA()))
      .toMatchObject({ allowed: false, status: 403,
        reason: 'escalation_required' });
    expect(authorize(actors.admin, 'file.read_content',
      fileOfA({ escalationGrant: true }))).toEqual(ALLOWED);
    expect(
      authorize(actors.adminNoFiles, 'file.read_content', fileOfA()),
    ).toMatchObject({ allowed: false, status: 403 });
  });
});

describe('own notifications', () => {
  it('any signed-in, active account reads its own', () => {
    for (const a of [actors.workerA, actors.employer,
      actors.reviewerAssigned, actors.admin]) {
      expect(authorize(a, 'notification.read_own')).toEqual(ALLOWED);
    }
  });
});
