import { describe, expect, it } from 'vitest';
import { credentialDecisionRequest } from '@/lib/contracts/review';
import { fromDbError } from '@/server/http/db-errors';
import { authorize } from '@/server/identity/authorize';
import {
  addMonths,
  credentialExpiry,
  manilaDate,
} from '@/server/reviews/expiry';
import { actors, appOfA, fileOfA } from './fixtures';

// Session 6 rules without a database: who may start and decide a
// credentials review, who may open a file, the decision contract and
// the verification expiry rule (mirror of private.credential_expiry).

const submitted = appOfA({ status: 'submitted' });
const NOW = new Date('2026-12-01T01:00:00Z'); // 09:00 in Manila

describe('credentials review permissions', () => {
  it('assigned reviewer and ops admin start a submitted review', () => {
    for (const a of [actors.reviewerAssigned, actors.admin]) {
      expect(authorize(a, 'credentials.start_review', submitted))
        .toEqual({ allowed: true });
    }
    expect(authorize(actors.reviewerAssigned,
      'credentials.start_review', appOfA()))
      .toMatchObject({ allowed: false, status: 409 });
  });

  it('others cannot start or decide, and outsiders get 404', () => {
    for (const a of [actors.reviewerOther, actors.workerB,
      actors.employer]) {
      expect(authorize(a, 'credentials.start_review', submitted))
        .toMatchObject({ allowed: false, status: 404 });
      expect(authorize(a, 'credentials.decide', appOfA()))
        .toMatchObject({ allowed: false, status: 404 });
    }
    expect(authorize(actors.workerA, 'credentials.start_review',
      submitted)).toMatchObject({ allowed: false, status: 403 });
  });

  it('staff open a file only after a clean scan', () => {
    expect(authorize(actors.reviewerAssigned, 'file.read_content',
      fileOfA({ scanState: 'pending' })))
      .toMatchObject({ allowed: false, status: 409 });
    expect(authorize(actors.reviewerAssigned, 'file.read_content',
      fileOfA())).toEqual({ allowed: true });
    expect(authorize(actors.adminNoFiles, 'file.read_content',
      fileOfA())).toMatchObject({ allowed: false, status: 403 });
    expect(authorize(actors.reviewerOther, 'file.read_content',
      fileOfA())).toMatchObject({ allowed: false, status: 404 });
  });
});

describe('owner decisions of 2026-11-30', () => {
  it('OD-32: admins need the permission to ask for a case grant', () => {
    expect(authorize(actors.admin, 'files.request_access', appOfA()))
      .toEqual({ allowed: true });
    expect(authorize(actors.adminNoFiles, 'files.request_access',
      appOfA())).toMatchObject({ allowed: false, status: 403 });
    expect(authorize(actors.reviewerAssigned, 'files.request_access',
      appOfA())).toMatchObject({ allowed: false, status: 403 });
  });

  it('OD-32: an assigned admin needs no grant for own case', () => {
    const own = fileOfA({
      application: appOfA({ assignedReviewerId: actors.admin.userId }),
    });
    expect(authorize(actors.admin, 'file.read_content', own))
      .toEqual({ allowed: true });
  });

  it('OD-29: only ops admins reject the whole application', () => {
    expect(authorize(actors.admin, 'credentials.reject_application',
      appOfA())).toEqual({ allowed: true });
    expect(authorize(actors.reviewerAssigned,
      'credentials.reject_application', appOfA()))
      .toMatchObject({ allowed: false, status: 403 });
    expect(authorize(actors.admin, 'credentials.reject_application',
      appOfA({ status: 'verified' })))
      .toMatchObject({ allowed: false, status: 409 });
    expect(authorize(actors.reviewerOther,
      'credentials.reject_application', appOfA()))
      .toMatchObject({ allowed: false, status: 404 });
  });

  it('OD-29: the owner asks for reconsideration only when rejected',
    () => {
      expect(authorize(actors.workerA, 'reconsideration.request',
        appOfA({ status: 'rejected' }))).toEqual({ allowed: true });
      expect(authorize(actors.workerA, 'reconsideration.request',
        appOfA())).toMatchObject({ allowed: false, status: 409 });
      expect(authorize(actors.reviewerAssigned,
        'reconsideration.decide', appOfA()))
        .toMatchObject({ allowed: false, status: 403 });
    });
});

describe('decision contract', () => {
  const base = {
    expectedVersion: 2,
    fileId: '00000000-0000-4000-f000-000000000001',
  };

  it('verify needs no reason; sending back does', () => {
    expect(credentialDecisionRequest.safeParse({
      ...base, decision: 'verify', documentExpiresOn: '2029-01-10',
    }).success).toBe(true);
    expect(credentialDecisionRequest.safeParse({
      ...base, decision: 'reject', workerReason: '  ',
    }).success).toBe(false);
    expect(credentialDecisionRequest.safeParse({
      ...base, decision: 'request_resubmission',
      workerReason: 'Upload the full page.',
    }).success).toBe(true);
  });

  it('dates only go with verify; unknown fields are refused', () => {
    expect(credentialDecisionRequest.safeParse({
      ...base, decision: 'reject', workerReason: 'Blurry.',
      documentIssuedOn: '2025-01-01',
    }).success).toBe(false);
    expect(credentialDecisionRequest.safeParse({
      ...base, decision: 'verify', reviewerId: 'x',
    }).success).toBe(false);
  });
});

describe('verification expiry', () => {
  it('uses the Philippine calendar day', () => {
    expect(manilaDate(new Date('2026-11-30T17:00:00Z')))
      .toBe('2026-12-01');
  });

  it('clamps month ends like Postgres', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-11-15', 24)).toBe('2028-11-15');
  });

  it('a printed expiry is valid through that day', () => {
    expect(credentialExpiry({
      validityMonths: null, issuedOn: null, expiresOn: '2027-03-31',
      now: NOW,
    })).toEqual({
      ok: true, expiresAt: new Date('2027-04-01T00:00:00+08:00'),
    });
  });

  it('a validity rule counts from the issue date; earliest wins', () => {
    expect(credentialExpiry({
      validityMonths: 6, issuedOn: '2026-10-15', expiresOn: null,
      now: NOW,
    })).toEqual({
      ok: true, expiresAt: new Date('2027-04-15T00:00:00+08:00'),
    });
    expect(credentialExpiry({
      validityMonths: 6, issuedOn: '2026-10-15',
      expiresOn: '2027-01-31', now: NOW,
    })).toEqual({
      ok: true, expiresAt: new Date('2027-02-01T00:00:00+08:00'),
    });
  });

  it('caps every verification at 24 months', () => {
    expect(credentialExpiry({
      validityMonths: null, issuedOn: null, expiresOn: '2040-01-01',
      now: NOW,
    })).toEqual({
      ok: true, expiresAt: new Date('2028-12-01T00:00:00+08:00'),
    });
  });

  it('refuses missing, future, crossed or past dates', () => {
    const r = (o: Partial<Parameters<typeof credentialExpiry>[0]>) =>
      credentialExpiry({
        validityMonths: null, issuedOn: null, expiresOn: null,
        now: NOW, ...o,
      });
    expect(r({ validityMonths: 6 }))
      .toEqual({ ok: false, reason: 'issue_date_required' });
    expect(r({ issuedOn: '2026-12-02' }))
      .toEqual({ ok: false, reason: 'issued_in_future' });
    expect(r({ issuedOn: '2026-01-02', expiresOn: '2026-01-01' }))
      .toEqual({ ok: false, reason: 'invalid_dates' });
    expect(r({ expiresOn: '2026-11-30' }))
      .toEqual({ ok: false, reason: 'document_expired' });
  });
});

describe('review errors', () => {
  it('maps review reasons without leaking database text', () => {
    const e = fromDbError({
      code: 'CD409', message: 'scan_not_clean', details: 'pending',
    });
    expect(e.status).toBe(409);
    expect(e.details).toEqual({
      reason: 'scan_not_clean', scanState: 'pending',
    });
    const v = fromDbError({ code: 'CD400',
      message: 'issue_date_required' });
    expect(v.status).toBe(400);
    expect(v.details).toEqual({ reason: 'issue_date_required' });
  });
});

describe('ops console', () => {
  it('only ops admins list reviewers', () => {
    expect(authorize(actors.admin, 'staff.list'))
      .toEqual({ allowed: true });
    for (const a of [actors.reviewerAssigned, actors.workerA,
      actors.employer]) {
      expect(authorize(a, 'staff.list'))
        .toMatchObject({ allowed: false, status: 403 });
    }
  });
});
