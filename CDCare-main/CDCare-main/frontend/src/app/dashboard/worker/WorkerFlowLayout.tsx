import type { ReactNode } from 'react';
import { BentoGrid, BentoTile, cn } from '@/components/ui';
import { WorkerHeader } from './WorkerHeader';
import { WorkerSteps } from './WorkerSteps';

// Sign-up step layout: a side tile with context next to the form on
// desktop; on phones the heading and form come first, context last.
export function WorkerFlowLayout({
  step,
  eyebrow,
  title,
  intro,
  aside,
  headerActions,
  asideFirstOnPhone = false,
  children,
}: {
  step: 1 | 2 | 3;
  eyebrow: string;
  title: string;
  intro: string;
  // Context tile beside the form. Without it the form spans the row.
  aside?: ReactNode;
  headerActions?: ReactNode;
  // Put the side tile above the form on phones (e.g. progress).
  asideFirstOnPhone?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-canvas font-ui text-ink">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-4 sm:px-8 lg:pb-14">
        <WorkerHeader actions={headerActions} />
        <WorkerSteps current={step} />
        <section className="flex flex-col gap-2">
          <p className="text-eyebrow text-ink-muted uppercase">{eyebrow}</p>
          <h1 className="font-display text-hero lg:text-[3rem]">{title}</h1>
          <p className="max-w-xl text-base text-ink-muted">{intro}</p>
        </section>
        <BentoGrid>
          <BentoTile cols={aside ? 3 : 4}>{children}</BentoTile>
          {/* Sticks beside the form on desktop instead of stretching. */}
          {aside && <BentoTile
            tone="accent"
            className={cn(
              'lg:sticky lg:top-6 lg:self-start',
              asideFirstOnPhone && 'order-first sm:order-none',
            )}
          >
            {aside}
          </BentoTile>}
        </BentoGrid>
      </div>
    </div>
  );
}
