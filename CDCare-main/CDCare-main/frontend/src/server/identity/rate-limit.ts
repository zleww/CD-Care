// Fixed-window limiter for sign-in, sign-up and (later) reset/OTP.
// In-memory: correct for one server process only. A multi-instance
// deployment needs a shared store; see docs/open-decisions.md (OD-18).
// Supabase Auth applies its own per-IP limits on top.

type Window = { count: number; resetAt: number };

export type RateRule = { limit: number; windowMs: number };

export class RateLimiter {
  private windows = new Map<string, Window>();

  constructor(private now: () => number = Date.now) {}

  // Returns seconds to wait, or 0 when the hit is allowed.
  hit(key: string, rule: RateRule): number {
    const t = this.now();
    const w = this.windows.get(key);
    if (!w || w.resetAt <= t) {
      this.windows.set(key, { count: 1, resetAt: t + rule.windowMs });
      this.sweep(t);
      return 0;
    }
    if (w.count >= rule.limit) {
      return Math.ceil((w.resetAt - t) / 1000);
    }
    w.count += 1;
    return 0;
  }

  private sweep(t: number) {
    if (this.windows.size < 10_000) return;
    for (const [k, w] of this.windows) {
      if (w.resetAt <= t) this.windows.delete(k);
    }
  }
}

export const AUTH_RULES = {
  signInPerIp: { limit: 30, windowMs: 5 * 60_000 },
  // Per IP + account, so one attacker cannot lock a user out from
  // everywhere. Spread-out guessing needs CAPTCHA (Supabase setting).
  signInPerIpAccount: { limit: 10, windowMs: 5 * 60_000 },
  signUpPerIp: { limit: 5, windowMs: 60 * 60_000 },
  resetPerIp: { limit: 10, windowMs: 60 * 60_000 },
  resetPerIpAccount: { limit: 3, windowMs: 60 * 60_000 },
} satisfies Record<string, RateRule>;

export const authLimiter = new RateLimiter();
