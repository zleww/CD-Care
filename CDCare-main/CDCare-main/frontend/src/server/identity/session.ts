import 'server-only';
import { cache } from 'react';
import type { Actor } from './actor';
import { loadActor } from './load-actor';
import { createUserClient } from './supabase';

// One actor lookup per request, shared by every service call.
export const getActor = cache(async (): Promise<Actor> => {
  const client = await createUserClient();
  return loadActor(client);
});
