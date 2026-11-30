import { describe, expect, it } from 'vitest';
import { sha256Hex, sniffMime } from '@/server/credentials/file-check';
import {
  type FileState,
  itemOpen,
  itemStatus,
  readyToSubmit,
  UPLOAD_WINDOW_MS,
} from '@/server/credentials/item-status';

const NOW = Date.parse('2026-11-30T00:00:00Z');

function file(over: Partial<FileState> = {}): FileState {
  return {
    id: 'f1', uploadState: 'uploaded', scanState: 'pending',
    initiatedAt: new Date(NOW - 60_000).toISOString(), ...over,
  };
}

describe('itemOpen', () => {
  it('intake items are open only in intake draft or action_required',
    () => {
      expect(itemOpen({ stage: 'intake', status: 'draft' }, 'intake',
        'not_submitted')).toBe(true);
      expect(itemOpen({ stage: 'intake', status: 'submitted' },
        'intake', 'not_submitted')).toBe(false);
      expect(itemOpen({ stage: 'credentials', status: 'draft' },
        'intake', 'not_submitted')).toBe(false);
    });

  it('after a submit only items sent back reopen', () => {
    const app = {
      stage: 'credentials', status: 'action_required',
    } as const;
    expect(itemOpen(app, 'credentials', 'resubmission_requested'))
      .toBe(true);
    expect(itemOpen(app, 'credentials', 'expired')).toBe(true);
    expect(itemOpen(app, 'credentials', 'pending_review')).toBe(false);
    expect(itemOpen(app, 'credentials', 'verified')).toBe(false);
    expect(itemOpen({ stage: 'credentials', status: 'in_review' },
      'credentials', 'rejected')).toBe(false);
  });
});

describe('itemStatus', () => {
  const base = {
    outcome: 'not_submitted' as const, current: null, latest: null,
    decidedFileId: null,
  };

  it('a failed or stale upload never shows success', () => {
    const ok = file({ id: 'old', scanState: 'clean' });
    expect(itemStatus({ ...base, current: ok,
      latest: file({ id: 'new', uploadState: 'failed' }) }, NOW))
      .toBe('upload_failed');
    const stale = file({ id: 'new', uploadState: 'initiated',
      initiatedAt: new Date(NOW - UPLOAD_WINDOW_MS - 1).toISOString() });
    expect(itemStatus({ ...base, latest: stale }, NOW))
      .toBe('upload_failed');
    expect(itemStatus({ ...base, latest: file({
      uploadState: 'initiated' }) }, NOW)).toBe('uploading');
  });

  it('maps file and review state like the status table', () => {
    expect(itemStatus(base, NOW)).toBe('missing');
    const f = file();
    expect(itemStatus({ ...base, current: f, latest: f }, NOW))
      .toBe('checking');
    const clean = file({ scanState: 'clean' });
    expect(itemStatus({ ...base, current: clean, latest: clean }, NOW))
      .toBe('ready');
    const bad = file({ scanState: 'infected' });
    expect(itemStatus({ ...base, current: bad, latest: bad }, NOW))
      .toBe('file_not_accepted');
    expect(itemStatus({ ...base, outcome: 'verified', current: f,
      latest: f }, NOW)).toBe('verified');
  });

  it('a scan error never becomes a review outcome', () => {
    const err = file({ scanState: 'error' });
    expect(itemStatus({ ...base, outcome: 'pending_review',
      current: err, latest: err }, NOW)).toBe('under_review');
  });

  it('a sent-back item stays flagged until a new file arrives', () => {
    const old = file({ id: 'old' });
    const sentBack = {
      outcome: 'resubmission_requested' as const,
      current: old, latest: old, decidedFileId: 'old',
    };
    expect(itemStatus(sentBack, NOW)).toBe('needs_correction');
    expect(readyToSubmit(sentBack)).toBe(false);
    const fresh = file({ id: 'new' });
    const replaced = { ...sentBack, current: fresh, latest: fresh };
    expect(itemStatus(replaced, NOW)).toBe('checking');
    expect(readyToSubmit(replaced)).toBe(true);
  });
});

describe('file checks', () => {
  it('recognises the allowed types by their leading bytes', () => {
    const enc = new TextEncoder();
    expect(sniffMime(enc.encode('%PDF-1.7 ...'))).toBe('application/pdf');
    expect(sniffMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])))
      .toBe('image/jpeg');
    expect(sniffMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d,
      0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(sniffMime(enc.encode('<svg onload=alert(1)>'))).toBeNull();
    expect(sniffMime(new Uint8Array())).toBeNull();
  });

  it('hashes with sha256', () => {
    expect(sha256Hex(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
