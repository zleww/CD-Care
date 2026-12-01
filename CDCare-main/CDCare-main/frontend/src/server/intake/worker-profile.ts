import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  PassportSex,
  WorkerProfileView,
  workerProfileRequest,
} from '@/lib/contracts/intake';
import type { z } from 'zod';
import { fromDbError } from '../http/db-errors';
import { AppError } from '../http/errors';
import type { Actor } from '../identity/actor';
import { authorize } from '../identity/authorize';
import { requireConsent } from '../identity/consent-service';
import { denyToError } from './application-access';

// The worker's own personal details (RA 10173 sensitive data). Written
// through RLS (own row only), and only after the worker accepted the
// current privacy notice, Terms and consent (D-11).

type Row = {
  first_name: string;
  middle_name: string | null;
  last_name: string;
  date_of_birth: string;
  nationality: string;
  address_text: string | null;
};

const COLUMNS = 'first_name, middle_name, last_name, date_of_birth, '
  + 'nationality, address_text';

type Extra = { phone: string | null; sex: PassportSex | null };

function toView(r: Row, x: Extra): WorkerProfileView {
  return {
    firstName: r.first_name,
    middleName: r.middle_name,
    lastName: r.last_name,
    dateOfBirth: r.date_of_birth,
    nationality: r.nationality,
    addressText: r.address_text,
    phone: x.phone,
    sexOnPassport: x.sex,
  };
}

// The phone lives on profiles (OD-02: stored unverified).
async function readPhone(client: SupabaseClient, userId: string) {
  const { data, error } = await client
    .from('profiles').select('phone_e164')
    .eq('id', userId)
    .maybeSingle<{ phone_e164: string | null }>();
  if (error) throw new AppError(500, 'internal', 'Lookup failed.');
  return data?.phone_e164 ?? null;
}

// Sex as on the passport, in its own own-row-only table (RA 10173).
async function readSex(client: SupabaseClient, userId: string) {
  const { data, error } = await client
    .from('worker_passport_details').select('sex')
    .eq('user_id', userId)
    .maybeSingle<{ sex: PassportSex }>();
  if (error) throw new AppError(500, 'internal', 'Lookup failed.');
  return data?.sex ?? null;
}

// Runs after the profile row exists (the foreign key needs it).
async function writeSex(
  client: SupabaseClient,
  userId: string,
  sex: PassportSex | null,
): Promise<PassportSex | null> {
  if (sex === null) {
    const del = await client.from('worker_passport_details')
      .delete().eq('user_id', userId);
    if (del.error) throw dbFail(del.error);
    return null;
  }
  const updated = await client.from('worker_passport_details')
    .update({ sex }).eq('user_id', userId)
    .select('sex').maybeSingle<{ sex: PassportSex }>();
  if (updated.error) throw dbFail(updated.error);
  if (updated.data) return updated.data.sex;
  const inserted = await client.from('worker_passport_details')
    .insert({ user_id: userId, sex })
    .select('sex').single<{ sex: PassportSex }>();
  if (inserted.error) throw dbFail(inserted.error);
  return inserted.data.sex;
}

function requireWorker(actor: Actor): string {
  const d = authorize(actor, 'worker_profile.write');
  if (!d.allowed) throw denyToError(d);
  return (actor as Extract<Actor, { kind: 'user' }>).userId;
}

export async function getWorkerProfile(
  client: SupabaseClient,
  actor: Actor,
): Promise<WorkerProfileView | null> {
  const userId = requireWorker(actor);
  const { data, error } = await client
    .from('worker_profiles').select(COLUMNS)
    .eq('user_id', userId)
    .maybeSingle<Row>();
  if (error) throw new AppError(500, 'internal', 'Lookup failed.');
  if (!data) return null;
  const [phone, sex] = await Promise.all([
    readPhone(client, userId), readSex(client, userId),
  ]);
  return toView(data, { phone, sex });
}

export async function saveWorkerProfile(
  client: SupabaseClient,
  actor: Actor,
  input: z.output<typeof workerProfileRequest>,
): Promise<WorkerProfileView> {
  const userId = requireWorker(actor);
  await requireConsent(client, actor);
  const fields = {
    first_name: input.firstName,
    middle_name: input.middleName ?? null,
    last_name: input.lastName,
    date_of_birth: input.dateOfBirth,
    nationality: input.nationality,
    address_text: input.addressText ?? null,
  };

  // Leaving phone out keeps the stored one; null clears it.
  let phone: string | null;
  if (input.phone === undefined) {
    phone = await readPhone(client, userId);
  } else {
    const saved = await client
      .from('profiles').update({ phone_e164: input.phone })
      .eq('id', userId)
      .select('phone_e164')
      .single<{ phone_e164: string | null }>();
    if (saved.error) throw dbFail(saved.error);
    phone = saved.data.phone_e164;
  }

  // Update first: column grants allow update without user_id, so a
  // single upsert would be refused.
  const updated = await client
    .from('worker_profiles').update(fields)
    .eq('user_id', userId)
    .select(COLUMNS)
    .maybeSingle<Row>();
  if (updated.error) throw dbFail(updated.error);
  let saved = updated.data;
  if (!saved) {
    const inserted = await client
      .from('worker_profiles').insert({ user_id: userId, ...fields })
      .select(COLUMNS)
      .single<Row>();
    if (inserted.error) throw dbFail(inserted.error);
    saved = inserted.data;
  }

  // Leaving it out keeps the stored value; null removes it.
  const sex = input.sexOnPassport === undefined
    ? await readSex(client, userId)
    : await writeSex(client, userId, input.sexOnPassport);
  return toView(saved, { phone, sex });
}

function dbFail(err: { code?: string }): AppError {
  // Consent withdrawn between the check and the write (trigger).
  if (err.code === 'CD403') return fromDbError(err);
  // Date of birth in the future, bad nationality or phone format.
  if (err.code === '23514') {
    return new AppError(400, 'validation_error',
      'Some fields are invalid.');
  }
  return new AppError(500, 'internal', 'Save failed.');
}
