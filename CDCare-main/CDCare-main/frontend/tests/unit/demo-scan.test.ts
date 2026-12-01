import { afterEach, describe, expect, it, vi } from 'vitest';

// The demo switch: off by default, a real clamd wins, and production
// refuses it unless DEMO_ALLOW_IN_PRODUCTION is also set.

const base = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'x'.repeat(20),
};

async function load(env: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries({ ...base, ...env })) {
    vi.stubEnv(k, v);
  }
  return import('@/server/credentials/scanner');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('scannerFromEnv demo switch', () => {
  it('is off by default: no scanner, files wait', async () => {
    const m = await load({ NODE_ENV: 'development' });
    expect(m.scannerFromEnv()).toBeNull();
  });

  it('marks uploads clean when switched on', async () => {
    const m = await load({
      NODE_ENV: 'development',
      DEMO_MARK_UPLOADS_CLEAN: 'true',
    });
    const s = m.scannerFromEnv();
    expect(s).toBe(m.demoCleanScanner);
    expect(await s!.scan(new Uint8Array([1, 2]))).toBe('clean');
  });

  it('prefers a real clamd over the switch', async () => {
    const m = await load({
      NODE_ENV: 'development',
      DEMO_MARK_UPLOADS_CLEAN: 'true',
      CLAMD_HOST: '127.0.0.1',
    });
    expect(m.scannerFromEnv()).not.toBe(m.demoCleanScanner);
    expect(m.scannerFromEnv()).not.toBeNull();
  });

  it('ignores the switch in production without the second flag',
    async () => {
      const m = await load({
        NODE_ENV: 'production',
        DEMO_MARK_UPLOADS_CLEAN: 'true',
      });
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(m.scannerFromEnv()).toBeNull();
      expect(warn).toHaveBeenCalledOnce();
      warn.mockRestore();
    });

  it('allows it in production when explicitly enabled', async () => {
    const m = await load({
      NODE_ENV: 'production',
      DEMO_MARK_UPLOADS_CLEAN: 'true',
      DEMO_ALLOW_IN_PRODUCTION: 'true',
    });
    expect(m.scannerFromEnv()).toBe(m.demoCleanScanner);
  });

  it('rejects values other than true or false', async () => {
    const m = await load({ DEMO_MARK_UPLOADS_CLEAN: 'yes' });
    expect(() => m.scannerFromEnv()).toThrow(/DEMO_MARK_UPLOADS_CLEAN/);
  });
});
