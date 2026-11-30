'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { OpsSessionView } from '@/lib/contracts/ops';
import { loadQueues, opsApi, type QueueRow } from '@/lib/ops-client';
import {
  ageLabel,
  destinationLabel,
  professionLabel,
  stageLabel,
  statusLabel,
  statusTone,
} from './ops-labels';
import { ArrowRight, Building2, Info, Search, X } from 'lucide-react';
import { ADMIN_PORTAL } from '@/lib/routes';
import {
  BentoGrid,
  BentoTile,
  Button,
  DataTable,
  EmptyState,
  Stat,
  StatusPill,
  cn,
  type Column,
} from '@/components/ui';
import { OpsShell, pillTone } from './OpsShell';

function SearchBox({
  id,
  label,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative w-full sm:w-72">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
      />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-h-12 w-full rounded-control border border-line-strong bg-surface pr-4 pl-10 text-base focus-visible:outline-2 focus-visible:outline-accent"
      />
    </div>
  );
}
import {
  useLocalStorageItem,
  parseStoredArray,
} from '@/lib/useLocalStorageItem';

interface HealthcareInquiry {
  id: string;
  candidateCode: string;
  facilityName: string;
  notes: string;
  date: string;
}

interface SystemUser {
  id: string;
  name: string;
  email: string;
  role: 'Super Admin' | 'Standard Admin' | 'Worker' | 'Healthcare Partner';
  clearance: 'Granted' | 'Revoked';
}

// Sample accounts for the user management tab. Staff management has no
// backend yet; this tab is still prototype data (ops admins only).
const INITIAL_SYSTEM_USERS: SystemUser[] = [
  { id: 'USR-101', name: 'Elena Rostova', email: 'elena@cdcare.com', role: 'Super Admin', clearance: 'Granted' },
  { id: 'USR-102', name: 'Marcus Vance', email: 'marcus@cdcare.com', role: 'Standard Admin', clearance: 'Granted' },
  { id: 'USR-103', name: 'Anna Reyes', email: 'anna@cdcare.com', role: 'Standard Admin', clearance: 'Revoked' },
  { id: 'USR-104', name: 'Jane Marie Doe', email: 'jane.doe@candidate.com', role: 'Worker', clearance: 'Granted' },
  { id: 'USR-105', name: 'St. Jude General Hospital', email: 'recruitment@stjude.org', role: 'Healthcare Partner', clearance: 'Granted' },
];

export default function OpsDashboardPage() {
  const router = useRouter();

  // Access tier comes from the server (ops admin or reviewer); the
  // browser cannot switch it.
  const [me, setMe] = useState<OpsSessionView | null>(null);
  const currentUserRole: 'Super Admin' | 'Standard Admin' =
    me?.isAdmin ? 'Super Admin' : 'Standard Admin';
  const [activeTab, setActiveTab] = useState<'triage' | 'healthcare_log' | 'user_management'>('triage');

  // Dashboard Data States
  const [candidates, setCandidates] = useState<QueueRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [usersList, setUsersList] = useState<SystemUser[]>(INITIAL_SYSTEM_USERS);
  const [searchTerm, setSearchTerm] = useState('');
  const [userSearchTerm, setUserSearchTerm] = useState('');

  // Selected Candidate Drawer State
  const [selectedCandidate, setSelectedCandidate] =
    useState<QueueRow | null>(null);
  const [showToast, setShowToast] = useState<string | null>(null);

  // Read Healthcare Inquiries from Local Storage
  const savedInquiries = useLocalStorageItem('cdcare_ops_inquiries');
  const inquiries = useMemo(() => {
    const parsed = parseStoredArray<HealthcareInquiry>(
      savedInquiries,
      'healthcare inquiries',
    );
    return parsed ?? [];
  }, [savedInquiries]);

  // Live review queues: assigned cases for reviewers, all for admins.
  useEffect(() => {
    let live = true;
    Promise.all([opsApi.me(), loadQueues()]).then(([who, queues]) => {
      if (!live) return;
      if (who.ok) setMe(who.data);
      if (queues.ok) setCandidates(queues.data);
      else setLoadError(queues.message);
      setLoading(false);
    });
    return () => { live = false; };
  }, []);

  const triggerToast = (msg: string) => {
    setShowToast(msg);
    setTimeout(() => setShowToast(null), 3000);
  };

  // SUPER ADMIN FEATURE 1: Change User Role Assignment
  const handleRoleChange = (userId: string, newRole: SystemUser['role']) => {
    setUsersList((prev) =>
      prev.map((user) => {
        if (user.id === userId) {
          triggerToast(`Updated ${user.name}'s role to ${newRole}.`);
          return { ...user, role: newRole };
        }
        return user;
      })
    );
  };

  // SUPER ADMIN FEATURE 2: Toggle Clearance Access (Granted / Revoked)
  const handleToggleClearance = (userId: string) => {
    setUsersList((prev) =>
      prev.map((user) => {
        if (user.id === userId) {
          const nextClearance = user.clearance === 'Granted' ? 'Revoked' : 'Granted';
          triggerToast(`Clearance for ${user.name} changed to ${nextClearance}.`);
          return { ...user, clearance: nextClearance };
        }
        return user;
      })
    );
  };

  const term = searchTerm.toLowerCase();
  const filteredCandidates = candidates.filter(
    (c) =>
      c.publicRef.toLowerCase().includes(term) ||
      professionLabel(c.profession).toLowerCase().includes(term) ||
      destinationLabel(c.destination).toLowerCase().includes(term)
  );
  const assigneeLabel = (c: QueueRow) =>
    !c.assigneeId ? 'Unassigned'
      : c.assigneeId === me?.userId ? 'Assigned to you' : 'Assigned';

  const filteredUsers = usersList.filter(
    (u) =>
      u.name.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
      u.id.toLowerCase().includes(userSearchTerm.toLowerCase())
  );

  const caseHref = (c: QueueRow) =>
    `/dashboard/ops/applicants/${c.applicationId}`;
  const pending = candidates.filter(
    (c) => c.status === 'submitted' || c.status === 'in_review',
  ).length;
  const waiting = candidates.filter(
    (c) => c.status === 'action_required',
  ).length;

  const queueColumns: Column<QueueRow>[] = [
    {
      key: 'ref',
      header: 'Reference',
      primary: true,
      cell: (c) => (
        <span className="font-medium tabular-nums">{c.publicRef}</span>
      ),
    },
    {
      key: 'review',
      header: 'Review',
      cell: (c) => (
        <span className="flex flex-col">
          <span>{stageLabel(c.stage)}</span>
          <span className="text-sm text-ink-muted">
            {assigneeLabel(c)} · {ageLabel(c.reviewAgeHours)}
          </span>
        </span>
      ),
    },
    {
      key: 'role',
      header: 'Profession',
      cell: (c) => professionLabel(c.profession),
    },
    {
      key: 'dest',
      header: 'Destination',
      cell: (c) => destinationLabel(c.destination),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (c) => (
        <StatusPill
          tone={pillTone(statusTone(c.status))}
          label={statusLabel(c.status)}
        />
      ),
    },
    {
      key: 'act',
      header: 'Actions',
      cell: (c) => (
        <span className="flex justify-end gap-1">
          <Button
            variant="link"
            className="px-2 text-sm"
            onClick={() => setSelectedCandidate(c)}
          >
            Summary
          </Button>
          <Link
            href={caseHref(c)}
            className="inline-flex min-h-11 items-center rounded-control px-2 text-sm font-medium text-accent hover:underline"
          >
            Open case
          </Link>
        </span>
      ),
    },
  ];

  type TabId = typeof activeTab;
  const TABS: { id: TabId; label: string }[] = [
    { id: 'triage', label: 'Review queue' },
    { id: 'healthcare_log', label: 'Employer requests' },
    ...(currentUserRole === 'Super Admin'
      ? [{ id: 'user_management' as const, label: 'Staff and roles' }]
      : []),
  ];

  return (
    <OpsShell
      eyebrow={me ? (me.isAdmin ? 'Ops admin' : 'Reviewer') : 'Ops'}
      title="Overview"
      intro="Open reviews and requests from employers."
      actions={me?.isAdmin && (
        <Link
          href={ADMIN_PORTAL}
          className="inline-flex min-h-11 items-center gap-2 rounded-control text-sm font-medium text-accent hover:underline"
        >
          Admin area
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      )}
    >
      {showToast && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 rounded-control bg-ink px-4 py-3 text-sm text-canvas shadow-lg motion-safe:animate-[pop_180ms_ease-out]"
        >
          {showToast}
        </div>
      )}

      <BentoGrid>
        <BentoTile tone="accent">
          <Stat value={loading ? '–' : candidates.length} label="open cases" />
        </BentoTile>
        <BentoTile>
          <Stat value={loading ? '–' : pending} label="waiting for review" />
        </BentoTile>
        <BentoTile>
          <Stat value={loading ? '–' : waiting} label="waiting on the worker" />
        </BentoTile>
        <BentoTile>
          <Stat value={inquiries.length} label="employer requests" />
        </BentoTile>

        <BentoTile cols={4}>
          <div
            role="tablist"
            aria-label="Overview sections"
            className="mb-6 flex w-full gap-1 overflow-x-auto rounded-control bg-neutral-soft p-1 sm:w-fit"
          >
            {TABS.map((t) => {
              const on = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setActiveTab(t.id)}
                  className={cn(
                    'min-h-10 shrink-0 rounded-[8px] px-4 text-sm font-medium whitespace-nowrap',
                    on
                      ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]'
                      : 'text-ink-muted hover:text-ink',
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'triage' && (
            <div className="flex flex-col gap-4">
              <SearchBox
                id="queue-search"
                label="Search the review queue"
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder="Reference, profession or country"
              />
              <DataTable
                caption="Review queue"
                columns={queueColumns}
                rows={filteredCandidates}
                rowKey={(c) => `${c.stage}-${c.applicationId}`}
                loading={loading}
                error={loadError ?? undefined}
                emptyTitle={searchTerm ? 'No matches' : 'Queue is clear'}
              />
            </div>
          )}

          {activeTab === 'healthcare_log' &&
            (inquiries.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No employer requests yet"
                body="When an employer asks to meet a candidate, it shows here."
              />
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {inquiries.map((inq) => (
                  <li key={inq.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-display text-title">
                        {inq.facilityName}
                      </p>
                      <span className="text-sm text-ink-muted tabular-nums">
                        {new Date(inq.date).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                    <p className="text-sm text-ink-muted">
                      Asked about{' '}
                      <span className="font-medium text-ink">
                        {inq.candidateCode}
                      </span>
                    </p>
                    <p className="rounded-control bg-neutral-soft p-3 text-sm">
                      {inq.notes}
                    </p>
                  </li>
                ))}
              </ul>
            ))}

          {activeTab === 'user_management' &&
            currentUserRole === 'Super Admin' && (
              <div className="flex flex-col gap-4">
                <p className="flex gap-2 rounded-control bg-warn-soft p-3 text-sm text-warn">
                  <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
                  Sample data. Changes here are not saved. Staff and roles
                  move to the admin area in a later release.
                </p>
                <SearchBox
                  id="user-search"
                  label="Search accounts"
                  value={userSearchTerm}
                  onChange={setUserSearchTerm}
                  placeholder="Name, email or ID"
                />
                <DataTable
                  caption="Accounts"
                  rows={filteredUsers}
                  rowKey={(u) => u.id}
                  columns={[
                    {
                      key: 'name',
                      header: 'Name',
                      primary: true,
                      cell: (u) => (
                        <span className="flex flex-col">
                          <span className="font-medium">{u.name}</span>
                          <span className="text-sm font-normal text-ink-muted">
                            {u.email}
                          </span>
                        </span>
                      ),
                    },
                    {
                      key: 'role',
                      header: 'Role',
                      cell: (u) => (
                        <select
                          aria-label={`Role for ${u.name}`}
                          value={u.role}
                          onChange={(e) =>
                            handleRoleChange(
                              u.id,
                              e.target.value as SystemUser['role'],
                            )
                          }
                          className="min-h-11 rounded-control border border-line-strong bg-surface px-3 text-sm"
                        >
                          <option value="Super Admin">Super admin</option>
                          <option value="Standard Admin">Reviewer</option>
                          <option value="Worker">Worker</option>
                          <option value="Healthcare Partner">Employer</option>
                        </select>
                      ),
                    },
                    {
                      key: 'access',
                      header: 'Access',
                      cell: (u) => (
                        <StatusPill
                          tone={u.clearance === 'Granted' ? 'ok' : 'bad'}
                          label={u.clearance === 'Granted' ? 'Active' : 'Revoked'}
                        />
                      ),
                    },
                    {
                      key: 'toggle',
                      header: 'Change',
                      cell: (u) => (
                        <Button
                          variant="link"
                          className="text-sm"
                          onClick={() => handleToggleClearance(u.id)}
                        >
                          {u.clearance === 'Granted' ? 'Revoke' : 'Restore'}
                        </Button>
                      ),
                    },
                  ]}
                />
              </div>
            )}
        </BentoTile>
      </BentoGrid>

      {selectedCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="summary-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
        >
          <div className="w-full max-w-md rounded-card bg-surface p-6 text-ink motion-safe:animate-[pop_180ms_ease-out] sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-eyebrow text-ink-muted uppercase">
                  Case summary
                </p>
                <h2
                  id="summary-title"
                  className="mt-1 font-display text-headline tabular-nums"
                >
                  {selectedCandidate.publicRef}
                </h2>
                <p className="text-sm text-ink-muted">
                  {professionLabel(selectedCandidate.profession)} ·{' '}
                  {destinationLabel(selectedCandidate.destination)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSelectedCandidate(null)}
                className="grid size-11 shrink-0 place-items-center rounded-control text-ink-muted hover:bg-neutral-soft"
              >
                <X aria-hidden className="size-5" />
              </button>
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-ink-muted">Review</dt>
                <dd className="font-medium">
                  {stageLabel(selectedCandidate.stage)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Status</dt>
                <dd className="font-medium">
                  {statusLabel(selectedCandidate.status)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Assignment</dt>
                <dd className="font-medium">
                  {assigneeLabel(selectedCandidate)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Waiting</dt>
                <dd className="font-medium">
                  {ageLabel(selectedCandidate.reviewAgeHours)}
                </dd>
              </div>
            </dl>
            <p className="mt-6 text-sm text-ink-muted">
              Decisions are made per document on the case page, where the
              exact file version is shown.
            </p>
            <Button
              block
              className="mt-6 w-full sm:w-full"
              onClick={() => router.push(caseHref(selectedCandidate))}
            >
              Open case
            </Button>
          </div>
        </div>
      )}
    </OpsShell>
  );
}
