'use client';

import { useRef, useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { StatusPill, cn, type Tone } from '@/components/ui';

gsap.registerPlugin(ScrollTrigger, useGSAP);

type Status = { tone: Tone; label: string };
const CHECKED: Status = { tone: 'ok', label: 'Checked' };
const REVIEW: Status = { tone: 'info', label: 'In review' };
const MISSING: Status = { tone: 'neutral', label: 'Not added' };

const DOCS = [
  'Passport',
  'PRC nursing licence',
  'Language certificate',
  'Police clearance',
];

// What the example vault shows at each scroll stage. Stage 0 is also
// what the server renders and what reduced-motion visitors see.
const STAGES: Status[][] = [
  [CHECKED, CHECKED, REVIEW, MISSING],
  [CHECKED, CHECKED, CHECKED, MISSING],
  [CHECKED, CHECKED, CHECKED, REVIEW],
  [CHECKED, CHECKED, CHECKED, CHECKED],
];

const LAST = STAGES.length - 1;
const doneAt = (s: number) =>
  STAGES[s].filter((d) => d.tone === 'ok').length;

// Example only: a nurse's vault that fills in as the visitor scrolls.
// On load the count runs up and the bar fills with a small overshoot;
// each status change pops in. All of it is skipped for visitors who
// prefer reduced motion.
export function VaultDemo() {
  const root = useRef<HTMLElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState(0);
  const stageRef = useRef(0);
  // Bumped on each change so only changed pills replay their pop.
  const [changed, setChanged] = useState<Set<number>>(new Set());

  const total = DOCS.length;
  const done = doneAt(stage);

  // Load: count up from 0, fill the bar, rows rise in turn.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // Plays when the card is in view: at once on desktop, after a
        // little scrolling on phones where it starts below the fold.
        const intro = gsap.timeline({
          delay: 0.3,
          scrollTrigger: { trigger: root.current, start: 'top 85%' },
        });
        const n = { v: 0 };
        if (count.current) count.current.textContent = '0';
        intro.to(n, {
          v: doneAt(0),
          duration: 1.2,
          ease: 'power2.out',
          onUpdate: () => {
            if (count.current) {
              count.current.textContent = String(Math.round(n.v));
            }
          },
        });
        intro.from(
          bar.current,
          { scaleX: 0, duration: 1.2, ease: 'back.out(1.7)' },
          0,
        );
        intro.from(
          '[data-vault-row]',
          {
            opacity: 0,
            y: 12,
            duration: 0.6,
            stagger: 0.1,
            ease: 'back.out(2)',
          },
          0,
        );

        // Scroll: once the visitor scrolls the card past the middle of
        // the screen, the vault steps forward on its own (the review
        // finishes, the last document is added and checked). Scrolling
        // back up plays it in reverse.
        const apply = (next: number) => {
          const prev = stageRef.current;
          if (next === prev) return;
          const diff = new Set<number>();
          STAGES[next].forEach((d, i) => {
            if (d !== STAGES[prev][i]) diff.add(i);
          });
          stageRef.current = next;
          setChanged(diff);
          setStage(next);
        };
        const step = { s: 0 };
        const steps = gsap.to(step, {
          s: LAST,
          duration: LAST * 0.9,
          ease: 'none',
          paused: true,
          onUpdate: () => apply(Math.floor(step.s)),
        });
        ScrollTrigger.create({
          trigger: root.current,
          start: 'center 48%',
          onEnter: () => steps.play(),
          onLeaveBack: () => steps.reverse(),
        });
      });
    },
    { scope: root },
  );

  // Every later stage change: tween the count and the bar to match.
  useGSAP(
    () => {
      // Stages only change on scroll, which only runs with motion on.
      if (changed.size === 0) return;
      gsap.to(bar.current, {
        scaleX: done / total,
        duration: 0.7,
        ease: 'back.out(2)',
        overwrite: true,
      });
      const from = Number(count.current?.textContent ?? done);
      const n = { v: from };
      gsap.to(n, {
        v: done,
        duration: 0.5,
        ease: 'power2.out',
        onUpdate: () => {
          if (count.current) {
            count.current.textContent = String(Math.round(n.v));
          }
        },
      });
      if (from !== done) {
        gsap.fromTo(
          count.current,
          { scale: 1.15 },
          { scale: 1, duration: 0.5, ease: 'back.out(3)' },
        );
      }
    },
    { dependencies: [stage], scope: root },
  );

  return (
    <figure
      ref={root}
      aria-label="Example document vault"
      className={cn(
        'flex flex-col gap-5 rounded-card border border-line',
        'bg-surface p-5 shadow-[0_24px_60px_-30px_rgb(0_0_0/0.25)]',
        'sm:p-6',
      )}
    >
      <figcaption className="flex items-center justify-between gap-3">
        <span className="flex flex-col">
          <span className="text-eyebrow uppercase text-ink-muted">
            Example vault
          </span>
          <span className="font-display text-title">
            Nurse · Germany
          </span>
        </span>
        <span
          className={cn(
            'font-display text-stat tabular-nums text-accent',
          )}
        >
          <span
            ref={count}
            className="inline-block origin-right"
          >
            {done}
          </span>
          /{total}
        </span>
      </figcaption>
      <div
        aria-hidden
        className="h-2 overflow-hidden rounded-full bg-neutral-soft"
      >
        <div
          ref={bar}
          className="h-full origin-left rounded-full bg-accent"
          // Server value; GSAP takes over after load.
          style={{ transform: `scaleX(${doneAt(0) / total})` }}
        />
      </div>
      <ul className="flex flex-col divide-y divide-line">
        {DOCS.map((name, i) => {
          const s = STAGES[stage][i];
          return (
            <li
              key={name}
              data-vault-row
              className={cn(
                'flex items-center justify-between gap-3 py-3',
              )}
            >
              <span
                className={cn(
                  'flex items-center gap-2.5 text-sm font-medium',
                )}
              >
                <FileCheck2
                  aria-hidden
                  className="size-4 text-ink-muted"
                />
                {name}
              </span>
              <span
                // A new key remounts the pill so its pop replays.
                key={`${s.label}-${changed.has(i) ? stage : 0}`}
                className={cn(
                  'inline-flex',
                  changed.has(i)
                  && 'motion-safe:animate-[settle_420ms_ease-out]',
                )}
              >
                <StatusPill tone={s.tone} label={s.label} />
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
