'use client';

import { Fragment, useRef, useState, type ReactNode } from 'react';
import { Button, Progress, cn } from '@/components/ui';

// Splits a long form into parts on phones only (under 640px), with a
// progress bar and Back / Next, so nobody has to scroll one endless
// page. From 640px up every part shows at once and the page keeps its
// own buttons. Hiding is CSS only, so field state is never lost.
export function usePhoneSteps(titles: string[]) {
  const [part, setPart] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);
  const total = titles.length;
  const current = Math.min(part, total - 1);

  const go = (next: number) => {
    setPart(next);
    topRef.current?.scrollIntoView({ block: 'start' });
  };

  // True when every field in the visible part passes its own checks.
  // Shows the browser's message on the first one that fails.
  const partIsValid = () => {
    const el = topRef.current?.parentElement?.querySelector(
      `[data-part="${current}"]`,
    );
    if (!el) return true;
    const fields = el.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >('input, select, textarea');
    for (const f of fields) {
      if (!f.checkValidity()) {
        f.reportValidity();
        return false;
      }
    }
    return true;
  };

  return {
    part: current,
    total,
    isLast: current === total - 1,
    // Spread on each part's wrapper: hides it on phones unless current.
    partProps: (i: number, className?: string) => ({
      'data-part': i,
      className: cn(className, i !== current && 'max-sm:hidden'),
    }),
    next: () => {
      if (partIsValid() && current < total - 1) go(current + 1);
    },
    back: () => go(Math.max(0, current - 1)),
    header: (
      <div
        ref={topRef}
        className="flex scroll-mt-4 flex-col gap-2 sm:hidden"
      >
        <p className="flex justify-between text-sm">
          <span className="font-medium">{titles[current]}</span>
          <span className="text-ink-muted tabular-nums">
            {current + 1} of {total}
          </span>
        </p>
        <Progress
          value={current + 1}
          max={total}
          label={`Part ${current + 1} of ${total}`}
        />
      </div>
    ),
  };
}

// Phone-only button row. `onFirstBack` leaves the page from part 1;
// `finish` is the page's own primary button, shown on the last part.
export function PhoneStepNav({
  steps,
  onFirstBack,
  finish,
}: {
  steps: ReturnType<typeof usePhoneSteps>;
  onFirstBack: () => void;
  finish: ReactNode;
}) {
  return (
    <div className="flex flex-col-reverse gap-2 sm:hidden">
      <Button
        block
        variant="secondary"
        onClick={steps.part === 0 ? onFirstBack : steps.back}
      >
        Back
      </Button>
      {/* Distinct keys: reusing the Next button's element for a
          submit button would submit the form on the Next click. */}
      {steps.isLast ? (
        <Fragment key="finish">{finish}</Fragment>
      ) : (
        <Button key="next" block onClick={steps.next}>
          Next
        </Button>
      )}
    </div>
  );
}
