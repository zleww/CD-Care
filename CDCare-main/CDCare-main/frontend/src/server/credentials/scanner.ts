import 'server-only';
import { connect } from 'node:net';
import { serverEnv } from '../env';

// Malware scanner (OD-08). ClamAV's clamd, spoken to over its INSTREAM
// protocol: the bytes go to our own scanner and nowhere else. clamd has
// no login, so it must only be reachable on a private network.
//
// The verdict never touches the review outcome: scan_record_result()
// moves only scan_state, and a scanner error is retried.

export type ScanVerdict = 'clean' | 'infected' | 'error';

export interface Scanner {
  scan(bytes: Uint8Array): Promise<ScanVerdict>;
}

// clamd answers "stream: OK", "stream: <name> FOUND" or "... ERROR".
// The signature name is not kept: it could echo file content.
export function parseClamdReply(reply: string): ScanVerdict {
  const text = reply.replace(/\0+$/, '').trim();
  if (text === 'stream: OK') return 'clean';
  if (/^stream: \S.* FOUND$/.test(text)) return 'infected';
  return 'error';
}

type ClamdOptions = {
  host: string;
  port: number;
  timeoutMs?: number;
  chunkBytes?: number;
};

const MAX_REPLY = 1024;

export function clamdScanner(opts: ClamdOptions): Scanner {
  const timeoutMs = opts.timeoutMs ?? 30_000;
  const chunkBytes = opts.chunkBytes ?? 64 * 1024;
  return {
    scan: (bytes) => new Promise<ScanVerdict>((resolve) => {
      let reply = '';
      let done = false;
      const finish = (v: ScanVerdict) => {
        if (done) return;
        done = true;
        socket.destroy();
        resolve(v);
      };
      const socket = connect({ host: opts.host, port: opts.port });
      socket.setTimeout(timeoutMs, () => finish('error'));
      socket.on('error', () => finish('error'));
      socket.on('data', (d) => {
        reply += d.toString('utf8');
        if (reply.length > MAX_REPLY) finish('error');
        else if (reply.includes('\0')) finish(parseClamdReply(reply));
      });
      socket.on('end', () => finish(parseClamdReply(reply)));
      socket.on('connect', () => {
        socket.write('zINSTREAM\0');
        for (let i = 0; i < bytes.length; i += chunkBytes) {
          const chunk = bytes.subarray(i, i + chunkBytes);
          const len = Buffer.alloc(4);
          len.writeUInt32BE(chunk.length);
          socket.write(len);
          socket.write(chunk);
        }
        socket.write(Buffer.alloc(4));
      });
    }),
  };
}

// Null when no scanner is set up: files then wait in 'pending' and
// stay hidden from reviewers, which is the safe default.
export function scannerFromEnv(): Scanner | null {
  const env = serverEnv();
  if (!env.CLAMD_HOST) return null;
  return clamdScanner({ host: env.CLAMD_HOST, port: env.CLAMD_PORT });
}
