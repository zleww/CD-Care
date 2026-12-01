'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bell,
  FileUp,
  LayoutDashboard,
  UserRound,
  X,
} from 'lucide-react';
import {
  WORKER_PROFILE_SETUP,
  WORKER_UPLOAD_CREDENTIALS,
  DASHBOARD_WORKER,
} from '@/lib/routes';
import {
  BentoGrid,
  BentoTile,
  Button,
  CardHeader,
  DataTable,
  EmptyState,
  Progress,
  Skeleton,
  Stat,
  StatusPill,
  type Column,
  type Tone,
} from '@/components/ui';
import {
  DashboardShell,
  type NavGroupSpec,
} from '@/components/DashboardShell';
import type {
  ItemStatus,
  VaultItem,
  VaultView,
} from '@/lib/contracts/credentials';
import type {
  ApplicationSummary,
  WorkerProfileView,
} from '@/lib/contracts/intake';
import type { NotificationView } from '@/lib/contracts/notifications';
import { currentApplication, workerApi } from '@/lib/worker-client';
import {
  APPLICATION_STATUS,
  ITEM_STATUS,
  displayStatus,
  destinationLabel,
  formatDate,
  notificationCopy,
  professionLabel,
} from './worker-data';

const WORKER_NAV: NavGroupSpec[] = [
  {
    label: 'My application',
    items: [
      { href: DASHBOARD_WORKER, label: 'Dashboard', icon: LayoutDashboard },
      {
        href: WORKER_UPLOAD_CREDENTIALS,
        label: 'Documents',
        icon: FileUp,
      },
      { href: WORKER_PROFILE_SETUP, label: 'Profile', icon: UserRound },
    ],
  },
];

type DocRow = {
  id: string;
  name: string;
  description: string;
  tone: Tone;
  status: string;
  updatedAt: string;
};

const DOC_COLUMNS: Column<DocRow>[] = [
  {
    key: 'name',
    header: 'Document',
    primary: true,
    cell: (d) => (
      <span className="flex flex-col gap-0.5">
        <span className="font-medium text-ink">{d.name}</span>
        <span className="text-sm font-normal text-ink-muted">
          {d.description}
        </span>
      </span>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    cell: (d) => <StatusPill tone={d.tone} label={d.status} />,
  },
  {
    key: 'updated',
    header: 'Updated',
    numeric: true,
    cell: (d) => d.updatedAt,
  },
];

const TO_FIX: ItemStatus[] = [
  'needs_correction', 'file_not_accepted', 'upload_failed', 'expired',
];
const IN_REVIEW: ItemStatus[] = ['under_review', 'checking', 'ready'];

function rowOf(i: VaultItem, app: ApplicationSummary): DocRow {
  const s = displayStatus(i, app);
  return {
    id: i.requirementId,
    name: i.label,
    description: i.hint ?? (i.isRequired ? 'Required' : 'Optional'),
    tone: s.tone,
    status: s.label,
    updatedAt: formatDate(i.verifiedAt ?? i.currentFile?.completedAt
      ?? null),
  };
}

export default function WorkerDashboardPage() {
  const router = useRouter();

  const [showNotifications, setShowNotifications] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const [profile, setProfile] = useState<WorkerProfileView | null>(null);
  const [vault, setVault] = useState<VaultView | null>(null);
  const [notifications, setNotifications] = useState<NotificationView[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    let live = true;
    Promise.all([
      workerApi.profile(),
      workerApi.applications(),
      workerApi.notifications(),
    ]).then(async ([p, apps, notes]) => {
      if (!live) return;
      if (p.ok) setProfile(p.data.profile);
      if (notes.ok) {
        setNotifications(notes.data.items);
        setUnreadCount(notes.data.unread);
      }
      if (!apps.ok) {
        setLoadError(apps.message);
        return;
      }
      const current = currentApplication(apps.data);
      if (!current) return;
      const v = await workerApi.vault(current.id);
      if (!live) return;
      if (v.ok) setVault(v.data);
      else setLoadError(v.message);
    }).finally(() => {
      if (live) setLoading(false);
    });
    return () => {
      live = false;
    };
  }, []);

  // Close notification drawer when user clicks outside card borders
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const markAsRead = (id: string) => {
    const note = notifications.find((n) => n.id === id);
    if (!note || note.readAt) return;
    workerApi.markRead(id).then((res) => {
      if (!res.ok) return;
      setNotifications((prev) => prev.map((n) =>
        n.id === id ? { ...n, readAt: res.data.readAt } : n));
      setUnreadCount((c) => Math.max(0, c - 1));
    });
  };

  const markAllAsRead = () => {
    for (const n of notifications) if (!n.readAt) markAsRead(n.id);
  };

  const application = vault?.application ?? null;
  const items = vault?.items ?? [];
  const documents = application
    ? items.map((i) => rowOf(i, application)) : [];
  // Counts cover required documents; optional ones are extra.
  const required = items.filter((i) => i.isRequired);
  const verifiedCount = application ? required.filter((i) =>
    displayStatus(i, application).tone === 'ok').length : 0;
  const reviewCount = required.filter((i) =>
    IN_REVIEW.includes(i.status)).length;
  const missingCount = required.filter((i) => i.status === 'missing')
    .length;
  const totalCount = required.length;
  const toFix = items.find((i) => TO_FIX.includes(i.status));

  const workerName = profile
    ? [profile.firstName, profile.lastName].join(' ')
    : '';
  const firstName = profile?.firstName ?? '';
  const workerRole = application
    ? professionLabel(application.profession) : 'Applicant';
  const country = application
    ? destinationLabel(application.destination) : '';
  const subtitle = loading
    ? 'Loading your application.'
    : !application
      ? 'Start your application to see your documents here.'
      : toFix
        ? `${toFix.label} needs your action.`
        : missingCount > 0
          ? `${missingCount} required document still to upload.`
          : APPLICATION_STATUS[application.status] + '.';
  const nextPath = profile ? WORKER_UPLOAD_CREDENTIALS
    : WORKER_PROFILE_SETUP;
  return (
    <DashboardShell
      home={DASHBOARD_WORKER}
      badge="Worker"
      groups={WORKER_NAV}
      profile={{ name: workerName, role: workerRole }}
      eyebrow={country ? `${country} · ${workerRole}` : workerRole}
      title={firstName ? `Hi, ${firstName}` : 'Welcome'}
      intro={subtitle}
      actions={
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  aria-label={`Notifications, ${unreadCount} unread`}
                  aria-expanded={showNotifications}
                  onClick={() => setShowNotifications(!showNotifications)}
                  className="relative grid size-11 place-items-center rounded-control text-ink hover:bg-neutral-soft focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Bell aria-hidden className="size-5" strokeWidth={1.75} />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-accent text-[11px] font-semibold text-on-accent tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute left-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] origin-top-left sm:right-0 sm:left-auto sm:origin-top-right rounded-card border border-line bg-surface p-2 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)] motion-safe:animate-[pop_180ms_ease-out]">
                    <div className="flex items-center justify-between px-3 py-2">
                      <p className="font-display text-title">Updates</p>
                      <div className="flex items-center gap-1">
                        {unreadCount > 0 && (
                          <Button
                            variant="link"
                            className="text-sm"
                            onClick={markAllAsRead}
                          >
                            Mark all read
                          </Button>
                        )}
                        <button
                          type="button"
                          aria-label="Close updates"
                          onClick={() => setShowNotifications(false)}
                          className="grid size-11 place-items-center rounded-control text-ink-muted hover:bg-neutral-soft"
                        >
                          <X aria-hidden className="size-4" />
                        </button>
                      </div>
                    </div>
                    {notifications.length === 0 && (
                      <p className="px-3 py-4 text-sm text-ink-muted">
                        No updates yet.
                      </p>
                    )}
                    <ul className="max-h-80 overflow-y-auto">
                      {notifications.map((n) => (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => markAsRead(n.id)}
                            className="flex w-full flex-col gap-1 rounded-control px-3 py-3 text-left hover:bg-neutral-soft"
                          >
                            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                              {!n.readAt && (
                                <span
                                  aria-label="Unread"
                                  className="size-2 shrink-0 rounded-full bg-accent"
                                />
                              )}
                              {notificationCopy(n.template).title}
                            </span>
                            <span className="text-xs text-ink-muted">
                              {formatDate(n.createdAt)}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
      }
    >
        {loadError && (
          <p role="alert" className="mb-4 text-sm text-bad">
            {loadError}
          </p>
        )}
        <BentoGrid>
          <BentoTile cols={2} tone="accent">
            <p className="text-eyebrow uppercase opacity-80">
              {country ? `Documents for ${country}` : 'Your documents'}
            </p>
            <div className="mt-6 flex flex-1 flex-col justify-end gap-4">
              {loading ? (
                <Skeleton className="h-16 bg-white/20" />
              ) : application ? (
                <>
                  <Stat
                    value={`${verifiedCount} of ${totalCount}`}
                    label={`required verified · ${reviewCount} in `
                      + `review · ${missingCount} missing`}
                  />
                  <Progress
                    value={verifiedCount}
                    max={Math.max(totalCount, 1)}
                    label="Documents verified"
                    className="bg-white/20 [&>div]:bg-on-accent"
                  />
                </>
              ) : (
                <p className="font-display text-title">
                  No application yet
                </p>
              )}
              <Button
                variant="inverse"
                block
                className="mt-2 self-start"
                onClick={() => router.push(nextPath)}
              >
                {application ? 'Upload documents' : 'Start your application'}
              </Button>
            </div>
          </BentoTile>

          <BentoTile tone={toFix ? 'surface' : 'muted'}>
            <p className="text-eyebrow text-ink-muted uppercase">
              Needs your action
            </p>
            {toFix ? (
              <div className="mt-4 flex flex-1 flex-col gap-3">
                <StatusPill
                  tone={ITEM_STATUS[toFix.status].tone}
                  label={ITEM_STATUS[toFix.status].label}
                  className="self-start"
                />
                <p className="font-display text-title">{toFix.label}</p>
                <p className="text-sm text-ink-muted">
                  {toFix.workerReason ?? toFix.statusMessage}
                </p>
                <Button
                  variant="link"
                  className="mt-auto self-start"
                  onClick={() => router.push(WORKER_UPLOAD_CREDENTIALS)}
                >
                  Upload a new file
                  <ArrowRight aria-hidden className="size-4" />
                </Button>
              </div>
            ) : (
              <p className="mt-4 font-display text-title">
                {loading ? '…' : 'Nothing to fix'}
              </p>
            )}
          </BentoTile>

          <BentoTile>
            <p className="text-eyebrow text-ink-muted uppercase">Profile</p>
            <div className="mt-4 flex flex-1 flex-col gap-4">
              <div>
                <p className="font-display text-title">
                  {workerName || 'Add your details'}
                </p>
                <p className="text-sm text-ink-muted">{workerRole}</p>
              </div>
              {application && (
                <dl className="flex flex-col gap-1 text-sm">
                  <dt className="font-medium">Destination</dt>
                  <dd className="text-ink-muted">{country}</dd>
                  <dt className="mt-2 font-medium">Status</dt>
                  <dd className="text-ink-muted">
                    {APPLICATION_STATUS[application.status]}
                    {' · '}
                    <span className="tabular-nums">
                      {application.publicRef}
                    </span>
                  </dd>
                </dl>
              )}
              <Button
                variant="link"
                className="mt-auto self-start"
                onClick={() => router.push(WORKER_PROFILE_SETUP)}
              >
                Edit profile
                <ArrowRight aria-hidden className="size-4" />
              </Button>
            </div>
          </BentoTile>

          <BentoTile cols={4}>
            <CardHeader
              eyebrow="Checklist"
              title={country ? `Documents for ${country}` : 'Documents'}
              description={application?.stage === 'intake'
                ? 'We check your ID first. The rest of the list opens '
                  + 'after that.'
                : 'You will see an update here after each review.'}
            />
            {loading ? (
              <Skeleton className="h-24" />
            ) : documents.length > 0 ? (
              <DataTable
                caption={country ? `Documents for ${country}` : 'Documents'}
                columns={DOC_COLUMNS}
                rows={documents}
                rowKey={(d) => d.id}
              />
            ) : (
              <EmptyState
                title="No documents yet"
                body="Start your application to see what to upload."
              />
            )}
          </BentoTile>
        </BentoGrid>
    </DashboardShell>
  );
}
