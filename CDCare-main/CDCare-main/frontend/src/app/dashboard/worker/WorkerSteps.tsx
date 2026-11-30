import Link from 'next/link';
import { Check } from 'lucide-react';
import {
  WORKER_PROFILE_SETUP,
  WORKER_REGISTRATION,
  WORKER_UPLOAD_CREDENTIALS,
} from '@/lib/routes';
import { cn } from '@/components/ui';

const STEPS = [
  { label: 'Account', href: WORKER_REGISTRATION },
  { label: 'Profile', href: WORKER_PROFILE_SETUP },
  { label: 'Documents', href: WORKER_UPLOAD_CREDENTIALS },
] as const;

// Three-step sign-up progress. `current` is 1-based.
export function WorkerSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <nav aria-label="Sign-up steps">
      <ol className="flex items-center gap-2">
        {STEPS.map((step, i) => {
          const n = i + 1;
          const done = n < current;
          const active = n === current;
          return (
            <li key={step.label} className="flex flex-1 items-center gap-2">
              <Link
                href={step.href}
                aria-current={active ? 'step' : undefined}
                className="flex min-h-11 items-center gap-2 rounded-control text-sm focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span
                  className={cn(
                    'grid size-7 shrink-0 place-items-center rounded-full',
                    'text-xs font-semibold tabular-nums',
                    active && 'bg-accent text-on-accent',
                    done && 'bg-ok-soft text-ok',
                    !active && !done && 'border border-line-strong text-ink-muted',
                  )}
                >
                  {done ? <Check aria-hidden className="size-4" /> : n}
                </span>
                <span
                  className={cn(
                    'font-medium',
                    active ? 'text-ink' : 'text-ink-muted',
                  )}
                >
                  {step.label}
                </span>
              </Link>
              {n < STEPS.length && (
                <span aria-hidden className="h-px flex-1 bg-line" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
