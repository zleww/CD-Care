import { createServer, type Server } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import {
  clamdScanner,
  parseClamdReply,
} from '@/server/credentials/scanner';

// The clamd client against a stand-in server that speaks INSTREAM, so
// the framing is checked without ClamAV installed.

describe('parseClamdReply', () => {
  it('reads clean, infected and everything else as error', () => {
    expect(parseClamdReply('stream: OK\0')).toBe('clean');
    expect(parseClamdReply('stream: Eicar-Test-Signature FOUND\0'))
      .toBe('infected');
    expect(parseClamdReply('INSTREAM size limit exceeded. ERROR\0'))
      .toBe('error');
    expect(parseClamdReply('')).toBe('error');
    expect(parseClamdReply('stream: FOUND')).toBe('error');
    expect(parseClamdReply('stream: OK extra')).toBe('error');
  });
});

let server: Server | null = null;

afterEach(async () => {
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
  server = null;
});

// Parses the INSTREAM frames, then answers with reply(bytes).
function fakeClamd(reply: (bytes: Buffer, cmd: string) => string | null) {
  return new Promise<number>((resolve) => {
    server = createServer((sock) => {
      let buf: Buffer = Buffer.alloc(0);
      sock.on('data', (d) => {
        buf = Buffer.concat([buf, d]);
        const cmdEnd = buf.indexOf(0);
        if (cmdEnd < 0) return;
        const cmd = buf.subarray(0, cmdEnd).toString();
        let at = cmdEnd + 1;
        const parts: Buffer[] = [];
        while (at + 4 <= buf.length) {
          const len = buf.readUInt32BE(at);
          if (len === 0) {
            const out = reply(Buffer.concat(parts), cmd);
            if (out !== null) sock.end(out);
            return;
          }
          if (at + 4 + len > buf.length) return;
          parts.push(buf.subarray(at + 4, at + 4 + len));
          at += 4 + len;
        }
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server!.address();
      resolve(typeof addr === 'object' && addr ? addr.port : 0);
    });
  });
}

describe('clamdScanner', () => {
  it('streams the bytes in chunks and reads the verdict', async () => {
    let seen: Buffer = Buffer.alloc(0);
    let command = '';
    const port = await fakeClamd((bytes, cmd) => {
      seen = bytes;
      command = cmd;
      return bytes.includes('MARKER') ? 'stream: Test FOUND\0'
        : 'stream: OK\0';
    });
    const scan = clamdScanner({ host: '127.0.0.1', port, chunkBytes: 7 });
    const clean = new TextEncoder().encode('%PDF-1.4 synthetic bytes');
    expect(await scan.scan(clean)).toBe('clean');
    expect(command).toBe('zINSTREAM');
    expect(new Uint8Array(seen)).toEqual(clean);
    expect(await scan.scan(new TextEncoder().encode('xx MARKER xx')))
      .toBe('infected');
  });

  it('a silent scanner times out as error', async () => {
    const port = await fakeClamd(() => null);
    const scan = clamdScanner({ host: '127.0.0.1', port, timeoutMs: 200 });
    expect(await scan.scan(new Uint8Array([1, 2, 3]))).toBe('error');
  });

  it('a scanner that is down is an error, never clean', async () => {
    const port = await fakeClamd(() => 'stream: OK\0');
    await new Promise<void>((r) => server!.close(() => r()));
    server = null;
    const scan = clamdScanner({ host: '127.0.0.1', port, timeoutMs: 500 });
    expect(await scan.scan(new Uint8Array([1]))).toBe('error');
  });

  // Real ClamAV, only when one is running (CLAMD_TEST_HOST). The EICAR
  // string is the standard harmless antivirus test file.
  it.skipIf(!process.env.CLAMD_TEST_HOST)('real clamd flags EICAR',
    async () => {
      const scan = clamdScanner({
        host: process.env.CLAMD_TEST_HOST!, port: 3310,
      });
      const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-'
        + 'ANTIVIRUS-TEST-FILE!$H+H*';
      expect(await scan.scan(new TextEncoder().encode(eicar)))
        .toBe('infected');
      expect(await scan.scan(new TextEncoder().encode('%PDF-1.4 ok')))
        .toBe('clean');
    });
});
