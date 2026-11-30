'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadQueues, type QueueRow } from '@/lib/ops-client';
import {
  ageLabel,
  destinationLabel,
  professionLabel,
  stageLabel,
  statusLabel,
  statusTone,
} from '../ops-labels';
import { ChevronRight, Search } from 'lucide-react';
import { BentoTile, DataTable, StatusPill, type Column } from '@/components/ui';
import { OpsShell, pillTone } from '../OpsShell';

const caseHref = (a: QueueRow) => `/dashboard/ops/applicants/${a.applicationId}`;

const COLUMNS: Column<QueueRow>[] = [
  {
    key: 'ref',
    header: 'Application',
    primary: true,
    cell: (a) => (
      <Link
        href={caseHref(a)}
        className="group flex items-center gap-2 font-medium text-ink hover:text-accent"
      >
        <span className="flex flex-col">
          <span className="whitespace-nowrap tabular-nums">{a.publicRef}</span>
          <span className="text-sm font-normal text-ink-muted">
            {stageLabel(a.stage)} review
          </span>
        </span>
        <ChevronRight
          aria-hidden
          className="size-4 text-ink-muted group-hover:text-accent"
        />
      </Link>
    ),
  },
  { key: 'role', header: 'Profession', cell: (a) => professionLabel(a.profession) },
  { key: 'dest', header: 'Destination', cell: (a) => destinationLabel(a.destination) },
  {
    key: 'status',
    header: 'Status',
    cell: (a) => (
      <StatusPill tone={pillTone(statusTone(a.status))} label={statusLabel(a.status)} />
    ),
  },
  {
    key: 'age',
    header: 'Waiting',
    numeric: true,
    cell: (a) => ageLabel(a.reviewAgeHours),
  },
];

export default function ApplicantsPage() {
  
  // Open review cases the caller may see (assigned ones for reviewers,
  // all for ops admins). The queue carries no personal data.
  const [applicants, setApplicants] = useState<QueueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let live = true;
    loadQueues().then((r) => {
      if (!live) return;
      if (r.ok) setApplicants(r.data);
      else setError(r.message);
      setLoading(false);
    });
    return () => { live = false; };
  }, []);

  const term = search.toLowerCase();
  const shown = applicants.filter((a) =>
    a.publicRef.toLowerCase().includes(term)
    || professionLabel(a.profession).toLowerCase().includes(term)
    || destinationLabel(a.destination).toLowerCase().includes(term));

  return (
    <OpsShell
      eyebrow="Review queue"
      title="Applicants"
      intro="Applications with an open intake or documents review."
      actions={
        <div className="relative w-full sm:w-72">
          <label htmlFor="search" className="sr-only">
            Search applicants
          </label>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
          />
          <input
            id="search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Reference, profession or country"
            className="min-h-12 w-full rounded-control border border-line-strong bg-surface pr-4 pl-10 text-base focus-visible:outline-2 focus-visible:outline-accent"
          />
        </div>
      }
    >
      <BentoTile cols={4}>
        <DataTable
          caption="Open review cases"
          columns={COLUMNS}
          rows={shown}
          rowKey={(a) => `${a.stage}-${a.applicationId}`}
          loading={loading}
          error={error ?? undefined}
          emptyTitle={search ? 'No matches' : 'Queue is clear'}
          emptyBody={
            search
              ? 'Try a reference number, profession or country.'
              : 'New submissions show up here.'
          }
        />
      </BentoTile>
    </OpsShell>
  );
}
