import 'server-only';
import { notFound } from 'next/navigation';
import { type Actor, isOpsAdmin } from './actor';
import { getActor } from './session';

// For server-rendered admin pages: anyone who is not an active ops
// admin gets the 404 page, so the area's existence is not confirmed.
// The proxy only checks the portal; each service checks again.
export async function requireOpsAdminPage(): Promise<Actor> {
  const actor = await getActor();
  if (!isOpsAdmin(actor)) notFound();
  return actor;
}
