import type { ItemStatus } from '@/lib/contracts/credentials';

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral';

// Worker-facing item status to colour. A failed upload or scan is
// "warn" (the worker can fix it), never "bad": only a reviewer's
// rejection or an expired credential is shown as bad.
const ITEM_TONES: Record<ItemStatus, Tone> = {
  missing: 'neutral',
  uploading: 'info',
  upload_failed: 'warn',
  checking: 'info',
  file_not_accepted: 'warn',
  ready: 'info',
  under_review: 'info',
  needs_correction: 'warn',
  rejected: 'bad',
  verified: 'ok',
  expired: 'bad',
};

export function itemStatusTone(s: ItemStatus): Tone {
  return ITEM_TONES[s] ?? 'neutral';
}
