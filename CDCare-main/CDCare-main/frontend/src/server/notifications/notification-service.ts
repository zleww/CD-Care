import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  NotificationList,
  NotificationView,
} from '@/lib/contracts/notifications';
import { AppError } from '../http/errors';
import type { Actor } from '../identity/actor';
import { authorize } from '../identity/authorize';
import { denyToError } from '../intake/application-access';

// The caller's own in-app notifications. RLS limits rows to
// recipient_id = auth.uid(); the query filters on it as well. Payloads
// are reduced to the application id, the only field screens need.

const LIMIT = 20;

type Row = {
  id: string;
  template: string;
  payload: Record<string, unknown> | null;
  created_at: string;
  read_at: string | null;
};

function userIdOf(actor: Actor): string {
  const d = authorize(actor, 'notification.read_own');
  if (!d.allowed) throw denyToError(d);
  return (actor as Extract<Actor, { kind: 'user' }>).userId;
}

function toView(r: Row): NotificationView {
  const app = r.payload?.application_id;
  return {
    id: r.id,
    template: r.template,
    applicationId: typeof app === 'string' ? app : null,
    createdAt: r.created_at,
    readAt: r.read_at,
  };
}

export async function listNotifications(
  client: SupabaseClient,
  actor: Actor,
): Promise<NotificationList> {
  const userId = userIdOf(actor);
  const [list, unread] = await Promise.all([
    client.from('notifications')
      .select('id, template, payload, created_at, read_at')
      .eq('recipient_id', userId).eq('channel', 'in_app')
      .order('created_at', { ascending: false })
      .limit(LIMIT)
      .returns<Row[]>(),
    client.from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', userId).eq('channel', 'in_app')
      .is('read_at', null),
  ]);
  if (list.error || unread.error) {
    throw new AppError(500, 'internal', 'Lookup failed.');
  }
  return { items: list.data.map(toView), unread: unread.count ?? 0 };
}

// Marks one of the caller's notifications read. Unknown or someone
// else's id is a 404. Already read is a no-op.
export async function markNotificationRead(
  client: SupabaseClient,
  actor: Actor,
  id: string,
): Promise<{ id: string; readAt: string }> {
  const userId = userIdOf(actor);
  const found = await client.from('notifications')
    .select('id, read_at').eq('id', id).eq('recipient_id', userId)
    .maybeSingle<{ id: string; read_at: string | null }>();
  if (found.error) throw new AppError(500, 'internal', 'Lookup failed.');
  if (!found.data) {
    throw new AppError(404, 'not_found', 'Not found.');
  }
  if (found.data.read_at) return { id, readAt: found.data.read_at };
  const saved = await client.from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id).eq('recipient_id', userId)
    .select('read_at').single<{ read_at: string }>();
  if (saved.error) throw new AppError(500, 'internal', 'Save failed.');
  return { id, readAt: saved.data.read_at };
}
