import 'server-only';
import { z } from 'zod';

// Read once per process. Only the URL and anon key may be public; the
// service-role key stays server-side and is read only by
// serviceRoleKey(), for the few audited server-only calls.
const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  // Malware scanner (clamd). Unset: uploads wait unscanned.
  CLAMD_HOST: z.string().min(1).optional(),
  CLAMD_PORT: z.coerce.number().int().min(1).max(65535).default(3310),
  // Shared secret for the scan retry job. Unset: the job is off.
  SCAN_JOB_SECRET: z.string().min(32).optional(),
  // Demo only: with no clamd set up, mark every upload clean so Ops
  // can open files. Synthetic data only. In production it also needs
  // DEMO_ALLOW_IN_PRODUCTION; without it the switch is ignored.
  DEMO_MARK_UPLOADS_CLEAN: z.enum(['true', 'false']).default('false'),
  DEMO_ALLOW_IN_PRODUCTION: z.enum(['true', 'false']).default('false'),
  NODE_ENV: z.enum(['development', 'production', 'test'])
    .default('development'),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const keys = parsed.error.issues.map((i) => i.path.join('.'));
    // Names only; never print values.
    throw new Error(`Missing or invalid env: ${keys.join(', ')}`);
  }
  cached = parsed.data;
  return cached;
}

// Throws when unset, so a missing key fails the one request that needs
// it instead of every page.
export function serviceRoleKey(): string {
  const key = serverEnv().SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error('Missing or invalid env: SUPABASE_SERVICE_ROLE_KEY');
  }
  return key;
}
