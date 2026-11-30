'use client';

import { useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, useGSAP);

// Header height, so anchor links do not land under it.
const ANCHOR_OFFSET = -80;

// Smooth scroll (Lenis) and scroll reveals (GSAP) for the landing
// page. Everything runs inside a reduced-motion check: people who ask
// for less motion get the plain page with native scrolling. Without
// JavaScript the page is fully visible too, because nothing is hidden
// in CSS; elements are only hidden here, right before they animate.
export function LandingMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const lenis = new Lenis({
          autoRaf: false,
          anchors: { offset: ANCHOR_OFFSET },
        });
        lenis.on('scroll', ScrollTrigger.update);
        const tick = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);

        // Only what is still below the fold. Anything already on
        // screen stays put, so the first paint never flickers.
        const below = Array.from(
          el.querySelectorAll<HTMLElement>('[data-reveal]'),
        ).filter((n) => n.getBoundingClientRect().top > innerHeight);
        // Opacity only, not visibility, so keyboard focus still works.
        gsap.set(below, { opacity: 0, y: 28 });
        ScrollTrigger.batch(below, {
          start: 'top 90%',
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              duration: 0.7,
              ease: 'power3.out',
              stagger: 0.08,
              overwrite: true,
            }),
        });

        // The line under "How it works" fills as you scroll past.
        const steps = el.querySelector('[data-steps]');
        const line = el.querySelector('[data-steps-line]');
        if (steps && line) {
          gsap.fromTo(
            line,
            { scaleX: 0 },
            {
              scaleX: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: steps,
                start: 'top 80%',
                end: 'bottom 55%',
                scrub: true,
              },
            },
          );
        }

        // The example vault card drifts up a little as the hero leaves.
        const drift = el.querySelector('[data-drift]');
        if (drift) {
          gsap.to(drift, {
            yPercent: -6,
            ease: 'none',
            scrollTrigger: {
              trigger: drift,
              start: 'top 20%',
              end: 'bottom top',
              scrub: true,
            },
          });
        }

        return () => {
          gsap.ticker.remove(tick);
          gsap.ticker.lagSmoothing(500, 33);
          lenis.destroy();
        };
      });
    },
    { scope: root },
  );

  return <div ref={root}>{children}</div>;
}
