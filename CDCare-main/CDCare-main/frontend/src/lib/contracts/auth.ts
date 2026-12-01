import { z } from 'zod';

// Request and response contracts for /api/auth/*. Shared by route
// handlers (validation) and forms (types). No secrets here.

export const PORTALS = ['worker', 'ops', 'employer'] as const;
export type SignInPortal = (typeof PORTALS)[number];

// A portal from a URL parameter; anything else means the worker one.
export function portalParam(value: unknown): SignInPortal {
  return PORTALS.includes(value as SignInPortal)
    ? value as SignInPortal : 'worker';
}

const email = z.email().max(254).transform((v) => v.toLowerCase());

export const signInRequest = z.object({
  email,
  password: z.string().min(1).max(72),
  portal: z.enum(PORTALS),
});
export type SignInRequest = z.input<typeof signInRequest>;

// Matches supabase/config.toml: 10+ chars, upper, lower and a digit.
export const newPassword = z.string()
  .min(10, 'Use at least 10 characters.')
  .max(72, 'Use at most 72 characters.')
  .regex(/[a-z]/, 'Add a lowercase letter.')
  .regex(/[A-Z]/, 'Add an uppercase letter.')
  .regex(/[0-9]/, 'Add a number.');

export const workerSignUpRequest = z.object({
  email,
  password: newPassword,
  displayName: z.string().trim().min(1).max(120),
});
export type WorkerSignUpRequest = z.input<typeof workerSignUpRequest>;

export const passwordResetRequest = z.object({
  email,
  portal: z.enum(PORTALS),
});
export type PasswordResetRequest = z.input<typeof passwordResetRequest>;

export const newPasswordRequest = z.object({ password: newPassword });

export type SignInResponse = { redirectTo: string };
export type SignUpResponse = { status: 'confirmation_sent' };
