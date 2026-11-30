'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { signOut } from '@/lib/auth-client';
import { HOME, OPS_PORTAL } from '@/lib/routes';
import { BrandMark } from '@/components/BrandMark';
import { Button, cn, type Tone } from '@/components/ui';
import type { Tone as OpsTone } from './ops-labels';

type NavItem = { href: string; label: string };

const NAV: NavItem[] = [
  { href: OPS_PORTAL, label: 'Overview' },
  { href: `${OPS_PORTAL}/applicants`, label: 'Applicants' },
];

// ops-labels uses good/bad/neutral; the UI kit uses ok/bad/info.
export function pillTone(t: OpsTone): Tone {
  return t === 'good' ? 'ok' : t === 'bad' ? 'bad' : 'info';
}

// Top bar + page heading for every Ops screen. A top bar instead of
// a sidebar so the console also works on a phone. The admin area
// passes its own nav, home and badge.
export function OpsShell({
  eyebrow,
  title,
  intro,
  actions,
  nav = NAV,
  home = OPS_PORTAL,
  badge = 'Ops',
  children,
}: {
  eyebrow?: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
  nav?: NavItem[];
  home?: string;
  badge?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-canvas font-ui text-ink">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-4 sm:px-8 lg:pb-14">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <BrandMark href={home} suffix={badge} />
          <nav aria-label={badge} className="order-last w-full sm:order-none sm:w-auto">
            <ul className="grid grid-cols-2 gap-1 rounded-control bg-neutral-soft p-1 sm:flex">
              {nav.map((n) => {
                const active =
                  n.href === home
                    ? pathname === home
                    : pathname.startsWith(n.href);
                return (
                  <li key={n.href} className="whitespace-nowrap sm:flex-none">
                    <Link
                      href={n.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex min-h-10 items-center justify-center rounded-[8px] px-4 text-sm font-medium',
                        active
                          ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]'
                          : 'text-ink-muted hover:text-ink',
                      )}
                    >
                      {n.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <Button
            variant="secondary"
            aria-label="Sign out"
            onClick={async () => {
              await signOut();
              router.replace(HOME);
            }}
          >
            <LogOut aria-hidden className="size-4" />
            <span className="hidden sm:inline">Sign out</span>
          </Button>
        </header>

        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            {eyebrow && (
              <p className="text-eyebrow text-ink-muted uppercase">{eyebrow}</p>
            )}
            <h1 className="font-display text-headline lg:text-hero">{title}</h1>
            {intro && (
              <p className="max-w-xl text-base text-ink-muted">{intro}</p>
            )}
          </div>
          {actions}
        </section>

        {children}
      </div>
    </div>
  );
}
