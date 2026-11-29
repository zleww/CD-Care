import 'server-only';
import { z } from 'zod';

// Read once per process. Only the URL and anon key may be public; the
// service-role key stays server-side and is not needed until audited
// server functions arrive.
const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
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
