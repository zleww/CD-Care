import { describe, expect, it } from 'vitest';
import { authorize } from '@/server/identity/authorize';
import { consentAcceptRequest } from '@/lib/contracts/consent';
import { PRIVACY_NOTICE } from '@/lib/legal/privacy-notice';
import { RETENTION_RULES } from '@/lib/legal/retention';
import { TERMS } from '@/lib/legal/terms';
import { LEGAL_KINDS, LEGAL_VERSIONS } from '@/lib/legal/versions';
import { CONSENT_STATEMENTS } from '@/lib/legal/consent';
import { actors } from './fixtures';

describe('legal documents', () => {
  it('has a DRAFT version for every kind', () => {
    for (const kind of LEGAL_KINDS) {
      expect(LEGAL_VERSIONS[kind]).toMatch(/-draft$/);
      expect(CONSENT_STATEMENTS[kind].length).toBeGreaterThan(10);
    }
  });

  it('gives every section a unique id and some text', () => {
    for (const doc of [PRIVACY_NOTICE, TERMS]) {
      const ids = doc.sections.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const s of doc.sections) {
        expect(s.blocks.length).toBeGreaterThan(0);
      }
    }
  });

  it('lists what the code collects (D-12, D-13)', () => {
    const text = JSON.stringify(PRIVACY_NOTICE);
    expect(text).toContain('Sex (as on passport)');
    expect(text).toContain('ClamAV');
    expect(text).toContain('National Privacy Commission');
  });

  it('shows every retention rule in the privacy notice', () => {
    const text = JSON.stringify(PRIVACY_NOTICE);
    for (const r of RETENTION_RULES) expect(text).toContain(r.label);
  });
});

describe('consent contract and permission', () => {
  it('accepts versions only, nothing else', () => {
    const ok = {
      privacyNotice: 'a-1.0', terms: 'b-1.0', processingConsent: 'c-1.0',
    };
    expect(consentAcceptRequest.safeParse(ok).success).toBe(true);
    expect(consentAcceptRequest.safeParse({ ...ok, extra: 1 }).success)
      .toBe(false);
    expect(consentAcceptRequest.safeParse({ ...ok, terms: 'A B' })
      .success).toBe(false);
  });

  it('lets only workers manage their consent', () => {
    expect(authorize(actors.workerA, 'consent.manage').allowed).toBe(true);
    for (const a of [actors.reviewerAssigned, actors.admin, actors.employer]) {
      expect(authorize(a, 'consent.manage').allowed).toBe(false);
    }
    expect(authorize({ kind: 'anonymous' }, 'consent.manage')).toEqual({
      allowed: false, status: 401, reason: 'unauthenticated',
    });
  });
});
