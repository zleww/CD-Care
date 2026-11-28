-- Audit trail (append-only) and notification outbox.
-- audit_events.details holds ids and state names only: never file
-- contents, credentials, secrets or free-text personal data.

create table public.audit_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid references public.profiles (id),
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id uuid not null,
  request_id text,
  details jsonb not null default '{}',
  constraint audit_events_action_format
    check (action ~ '^[a-z_]+\.[a-z_]+$'),
  constraint audit_events_actor_role check (actor_role in (
    'worker', 'employer_member', 'employer_admin', 'ops_reviewer',
    'ops_admin', 'school_coordinator', 'translator', 'system')),
  constraint audit_events_details_object
    check (jsonb_typeof(details) = 'object')
);

create index audit_events_entity
  on public.audit_events (entity_type, entity_id, occurred_at);
create index audit_events_actor
  on public.audit_events (actor_id, occurred_at);

create trigger audit_events_append_only
  before update or delete on public.audit_events
  for each row execute function private.forbid_change();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id),
  channel text not null,
  template text not null,
  payload jsonb not null default '{}',
  status text not null default 'queued',
  attempts smallint not null default 0,
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  read_at timestamptz,
  constraint notifications_channel_values
    check (channel in ('in_app', 'email')),
  constraint notifications_status_values
    check (status in ('queued', 'sent', 'failed')),
  constraint notifications_attempts check (attempts >= 0),
  constraint notifications_sent_at
    check (status <> 'sent' or sent_at is not null)
);

create index notifications_inbox
  on public.notifications (recipient_id, read_at);
create index notifications_outbox
  on public.notifications (status, created_at);
