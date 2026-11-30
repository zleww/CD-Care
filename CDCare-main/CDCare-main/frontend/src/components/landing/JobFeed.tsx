'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Lock, MapPin, X } from 'lucide-react';
import {
  parseStoredArray,
  useLocalStorageItem,
} from '@/lib/useLocalStorageItem';
import { WORKER_REGISTRATION } from '@/lib/routes';
import { Button, cn } from '@/components/ui';
import { linkButton } from './styles';

export interface JobVacancy {
  id: string;
  title: string;
  facility: string;
  country: string;
  salary: string;
  description?: string;
}

// Shown until a facility posts a job. Labelled as examples on screen.
const EXAMPLE_JOBS: JobVacancy[] = [
  {
    id: 'example-1',
    title: 'ICU registered nurse',
    facility: 'Hospital in Berlin',
    country: 'Germany',
    salary: '€3,200 to €3,800 a month',
    description:
      'Needs German at B1 or B2 and an active Philippine nursing '
      + 'licence.',
  },
  {
    id: 'example-2',
    title: 'Senior caregiver',
    facility: 'Care provider in the UK',
    country: 'United Kingdom',
    salary: '£2,100 to £2,500 a month',
    description: 'Needs caregiving NC II or similar experience.',
  },
  {
    id: 'example-3',
    title: 'Operating room nurse',
    facility: 'Hospital group in Sydney',
    country: 'Australia',
    salary: 'AUD 4,500 to 5,200 a month',
    description:
      'Needs at least 3 years of operating room experience.',
  },
];

// Posts come from this browser's storage (prototype job board), so
// every field is checked before it is shown. They are not reviewed or
// shared between devices; a server feed of reviewed posts replaces
// this before launch.
function isJob(v: unknown): v is JobVacancy {
  if (!v || typeof v !== 'object') return false;
  const j = v as Record<string, unknown>;
  return ['id', 'title', 'facility', 'country', 'salary'].every(
    (k) => typeof j[k] === 'string',
  ) && (j.description === undefined
    || typeof j.description === 'string');
}

export function JobFeed() {
  const saved = useLocalStorageItem('cdcare_job_posts');
  const posted = useMemo(
    () =>
      (parseStoredArray<unknown>(saved, 'stored job vacancies') ?? [])
        .filter(isJob),
    [saved],
  );
  const isExample = posted.length === 0;
  const jobs = isExample ? EXAMPLE_JOBS : posted;

  const [open, setOpen] = useState<JobVacancy | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  // Native modal dialog: traps focus, closes on Escape, and gives
  // focus back to the button that opened it.
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <p className="text-sm text-ink-muted" aria-live="polite">
        {isExample
          ? 'Example listings. Real openings appear here once '
            + 'facilities post them.'
          : `${jobs.length} open role${jobs.length === 1 ? '' : 's'} `
            + 'posted in this pilot.'}
      </p>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {jobs.map((job, i) => (
          <li
            key={`${job.id}-${i}`}
            data-reveal
            className={cn(
              'flex flex-col gap-4 rounded-card border border-line',
              'bg-surface p-5 sm:p-6',
              // Show less on phones: the first three only.
              i > 2 && 'max-sm:hidden',
            )}
          >
            <div className="flex flex-col gap-2">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 text-eyebrow uppercase',
                  'text-ink-muted',
                )}
              >
                <MapPin aria-hidden className="size-3.5" />
                {job.country}
              </span>
              <h3 className="font-display text-title">{job.title}</h3>
              <p className="text-sm text-ink-muted">{job.facility}</p>
            </div>
            <p className="mt-auto font-medium tabular-nums">
              {job.salary}
            </p>
            <Button variant="secondary" onClick={() => setOpen(job)}>
              View details
            </Button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-labelledby="job-dialog-title"
        onClose={() => setOpen(null)}
        data-lenis-prevent
        className={cn(
          'm-auto w-[calc(100%-2rem)] max-w-md rounded-card',
          'bg-surface p-0 text-ink backdrop:bg-black/50',
          'motion-safe:animate-[pop_160ms_ease-out]',
        )}
      >
        {open && (
          <div className="flex flex-col gap-5 p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-eyebrow uppercase text-ink-muted">
                  {open.country}
                  {isExample && ' · Example'}
                </span>
                <h3
                  id="job-dialog-title"
                  className="font-display text-title"
                >
                  {open.title}
                </h3>
                <p className="text-sm text-ink-muted">{open.facility}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(null)}
                aria-label="Close"
                className={cn(
                  'grid size-11 shrink-0 place-items-center rounded-control',
                  'text-ink-muted hover:bg-neutral-soft',
                )}
              >
                <X aria-hidden className="size-5" />
              </button>
            </div>

            <div className="flex flex-col gap-2 text-sm">
              <p className="font-medium tabular-nums">{open.salary}</p>
              {open.description && (
                <p className="text-ink-muted">{open.description}</p>
              )}
            </div>

            <p
              className={cn(
                'flex gap-2 rounded-control bg-info-soft p-3 text-sm text-info',
              )}
            >
              <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
              To apply, create a worker account and add your
              documents. Our team checks them before facilities see
              your profile.
            </p>

            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <Link
                href={WORKER_REGISTRATION}
                className={linkButton('primary', 'w-full sm:w-auto')}
              >
                Create worker account
              </Link>
              <Button
                variant="secondary"
                block
                onClick={() => setOpen(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
