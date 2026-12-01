import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { serverEnv, serviceRoleKey } from '../env';

// Service-role client. Bypasses RLS, so it is used only after
// authorize() and a user-scoped database check have passed, and only
// for calls that signed-in users must not make themselves:
//   - vault_complete_upload, with the hash and type the server measured
//     (OD-26)
//   - signing a staff download link after review_file_access() audited
//     the access
//   - the malware scan: reading pending objects and recording the
//     verdict through scan_record_result()
// Never pass it to code that takes request input as a query.

let cached: SupabaseClient | null = null;

export function serviceClient(): SupabaseClient {
  if (cached) return cached;
  cached = createClient(serverEnv().NEXT_PUBLIC_SUPABASE_URL,
    serviceRoleKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  return cached;
}
