import type { ReactNode } from 'react';
import { cn } from './cn';

// Desktop bento grid. One column on phones, 2 from 640px, 4 from
// 1024px. Tiles span columns/rows on large screens only, so the
// phone order is simply the source order.
export function BentoGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-4 sm:grid-cols-2',
        'lg:auto-rows-[minmax(10rem,auto)] lg:grid-cols-4 lg:gap-5',
        className,
      )}
    >
      {children}
    </div>
  );
}

type Span = 1 | 2 | 3 | 4;
type Tone = 'surface' | 'accent' | 'muted';

// Literal class names so Tailwind can see them.
const COLS: Record<Span, string> = {
  1: 'lg:col-span-1',
  2: 'sm:col-span-2 lg:col-span-2',
  3: 'sm:col-span-2 lg:col-span-3',
  4: 'sm:col-span-2 lg:col-span-4',
};
const ROWS: Record<1 | 2, string> = { 1: '', 2: 'lg:row-span-2' };
const TONES: Record<Tone, string> = {
  surface: 'border border-line bg-surface text-ink',
  accent: 'bg-accent text-on-accent',
  muted: 'bg-neutral-soft text-ink',
};

export function BentoTile({
  cols = 1,
  rows = 1,
  tone = 'surface',
  className,
  children,
}: {
  cols?: Span;
  rows?: 1 | 2;
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'flex flex-col rounded-card p-5 sm:p-6',
        COLS[cols],
        ROWS[rows],
        TONES[tone],
        className,
      )}
    >
      {children}
    </section>
  );
}
