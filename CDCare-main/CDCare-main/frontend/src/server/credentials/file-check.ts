import { createHash } from 'node:crypto';

// Checks the bytes Storage holds, not what the browser claimed. Only
// the types the vault allows today are recognised; anything else is
// unknown and the upload fails.

const SIGNATURES: { mime: string; bytes: number[] }[] = [
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  {
    mime: 'image/png',
    bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  },
];

export function sniffMime(data: Uint8Array): string | null {
  for (const sig of SIGNATURES) {
    if (data.length >= sig.bytes.length
        && sig.bytes.every((b, i) => data[i] === b)) {
      return sig.mime;
    }
  }
  return null;
}

export function sha256Hex(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}
