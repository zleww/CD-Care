import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Eye,
  FileCheck2,
  Globe2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  HEALTHCARE_LOGIN,
  HEALTHCARE_SIGNUP,
  LOGIN,
  OPS_LOGIN,
  WORKER_REGISTRATION,
} from '@/lib/routes';
import { StatusPill, cn, type Tone } from '@/components/ui';
import { JobFeed } from '@/components/landing/JobFeed';
import { LandingMotion } from '@/components/landing/LandingMotion';
import { linkButton } from '@/components/landing/styles';

export const metadata: Metadata = {
  title: 'CDCare · Verified healthcare careers abroad',
  description:
    'One document vault for Filipino nurses, caregivers and students '
    + 'going abroad, checked by the CDCare team before facilities see '
    + 'it.',
};

const NAV = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#checks', label: 'What we check' },
  { href: '#jobs', label: 'Open roles' },
  { href: '#training', label: 'Training' },
];

const DESTINATIONS = [
  'Germany',
  'United Kingdom',
  'United States',
  'Australia',
  'Japan',
  'Middle East',
];

// Example only: what a worker's vault looks like part way through.
const EXAMPLE_VAULT: { name: string; tone: Tone; label: string }[] = [
  { name: 'Passport', tone: 'ok', label: 'Checked' },
  { name: 'PRC nursing licence', tone: 'ok', label: 'Checked' },
  { name: 'Language certificate', tone: 'info', label: 'In review' },
  { name: 'Police clearance', tone: 'neutral', label: 'Not added' },
];

const STEPS = [
  {
    title: 'Create your profile',
    body:
      'Pick your role and where you want to work. We list the '
      + 'documents that destination asks for.',
  },
  {
    title: 'Add your documents',
    body:
      'Upload them once to your private vault. A person on our team '
      + 'checks each one and tells you if anything needs fixing.',
  },
  {
    title: 'Meet facilities',
    body:
      'Once your documents are checked, facilities can see your '
      + 'profile and ask CDCare to introduce you.',
  },
];

const TRAINING = [
  {
    name: 'Goethe-Institut Philippines',
    body: 'German language courses and exams, A1 to B2.',
    href: 'https://www.goethe.de/ins/ph/en/index.html',
  },
  {
    name: 'TESDA',
    body: 'Caregiving NC II and other national certificates.',
    href: 'https://www.tesda.gov.ph',
  },
  {
    name: 'NCLEX',
    body: 'The licensing exam for nurses going to the US.',
    href: 'https://www.nclex.com',
  },
];

// Hero items rise one after another. Literal classes for Tailwind.
const RISE =
  'motion-safe:animate-[rise_0.7s_cubic-bezier(0.16,1,0.3,1)_both]';
const DELAYS = [
  '',
  'motion-safe:[animation-delay:80ms]',
  'motion-safe:[animation-delay:160ms]',
  'motion-safe:[animation-delay:240ms]',
  'motion-safe:[animation-delay:320ms]',
];

function Section({
  id,
  eyebrow,
  title,
  intro,
  children,
  className,
}: {
  id: string;
  eyebrow: string;
  title: string;
  intro?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(
        'mx-auto flex w-full max-w-6xl scroll-mt-20 flex-col gap-8',
        'px-4 py-16 sm:px-8 lg:py-24',
        className,
      )}
    >
      <header data-reveal className="flex max-w-2xl flex-col gap-3">
        <p className="text-eyebrow uppercase text-accent">{eyebrow}</p>
        <h2
          id={`${id}-title`}
          className="font-display text-headline lg:text-[2.5rem]"
        >
          {title}
        </h2>
        {intro && <p className="text-ink-muted">{intro}</p>}
      </header>
      {children}
    </section>
  );
}

function Logo() {
  return (
    <Link
      href="/"
      className="flex min-h-11 items-center gap-2.5 rounded-control"
    >
      {/* The logo is white, so it sits on an accent tile. */}
      <span
        className={cn(
          'grid size-9 place-items-center rounded-control bg-accent',
        )}
      >
        <Image src="/logo.png" alt="" width={24} height={23} priority />
      </span>
      <span className="font-display text-lg font-bold">CDCare</span>
    </Link>
  );
}

export default function LandingPage() {
  return (
    <LandingMotion>
      <div className="min-h-screen bg-canvas font-ui text-ink">
        <a
          href="#main"
          className={cn(
            'sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4',
            'focus:z-50 focus:rounded-control focus:bg-surface focus:px-4',
            'focus:py-3',
          )}
        >
          Skip to content
        </a>

        <header
          className={cn(
            'sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur',
          )}
        >
          <div
            className={cn(
              'mx-auto flex max-w-6xl items-center justify-between gap-4 px-4',
              'py-2 sm:px-8',
            )}
          >
            <Logo />
            <nav
              aria-label="Sections"
              className="hidden items-center gap-1 lg:flex"
            >
              {NAV.map((n) => (
                <a
                  key={n.href}
                  href={n.href}
                  className={cn(
                    'rounded-control px-3 py-2 text-sm text-ink-muted',
                    'hover:bg-neutral-soft hover:text-ink',
                  )}
                >
                  {n.label}
                </a>
              ))}
            </nav>
            <div className="flex items-center gap-2">
              <Link
                href={LOGIN}
                className={linkButton('ghost', 'min-h-11 px-3 text-sm')}
              >
                Log in
              </Link>
              <Link
                href={WORKER_REGISTRATION}
                className={linkButton(
                  'primary',
                  'min-h-11 px-4 text-sm max-sm:hidden',
                )}
              >
                Create account
              </Link>
            </div>
          </div>
        </header>

        <main id="main">
          {/* Hero: copy on the left, an example vault on the right. */}
          <section
            className={cn(
              'mx-auto grid max-w-6xl gap-10 px-4 pt-10 pb-16 sm:px-8',
              'lg:grid-cols-12 lg:items-center lg:gap-12 lg:pt-20 lg:pb-24',
            )}
          >
            <div className="flex flex-col gap-6 lg:col-span-7">
              <p className={cn('text-eyebrow uppercase text-accent', RISE)}>
                For Filipino nurses, caregivers and students
              </p>
              <h1
                className={cn(
                  'font-display text-hero sm:text-[3rem] lg:text-[3.75rem]',
                  RISE,
                  DELAYS[1],
                )}
              >
                Get your documents checked once. Work abroad with
                confidence.
              </h1>
              <p
                className={cn(
                  'max-w-xl text-lg text-ink-muted',
                  RISE,
                  DELAYS[2],
                )}
              >
                Keep your licence, IDs and certificates in one private
                vault. Our team checks them against what your
                destination asks for, then facilities can find you.
              </p>
              <div
                className={cn(
                  'flex flex-col gap-3 sm:flex-row',
                  RISE,
                  DELAYS[3],
                )}
              >
                <Link
                  href={WORKER_REGISTRATION}
                  className={linkButton('primary', 'group')}
                >
                  Create worker account
                  <ArrowRight
                    aria-hidden
                    className={cn(
                      'size-4 transition-transform group-hover:translate-x-0.5',
                      'motion-reduce:transition-none',
                    )}
                  />
                </Link>
                <Link
                  href={HEALTHCARE_SIGNUP}
                  className={linkButton('secondary')}
                >
                  I&apos;m hiring
                </Link>
              </div>
              <ul
                aria-label="Destinations"
                className={cn('flex flex-wrap gap-2', RISE, DELAYS[4])}
              >
                {DESTINATIONS.map((d) => (
                  <li
                    key={d}
                    className={cn(
                      'rounded-full border border-line px-3 py-1 text-sm',
                      'text-ink-muted',
                    )}
                  >
                    {d}
                  </li>
                ))}
              </ul>
            </div>

            <div
              data-drift
              className={cn('lg:col-span-5', RISE, DELAYS[2])}
            >
              <figure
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
                    2/4
                  </span>
                </figcaption>
                <div
                  aria-hidden
                  className="h-2 overflow-hidden rounded-full bg-neutral-soft"
                >
                  <div
                    className={cn(
                      'h-full w-1/2 origin-left rounded-full bg-accent',
                      'motion-safe:animate-[fill_1s_0.5s_cubic-bezier(0.16,1,0.3,1)_both]',
                    )}
                  />
                </div>
                <ul className="flex flex-col divide-y divide-line">
                  {EXAMPLE_VAULT.map((item, i) => (
                    <li
                      key={item.name}
                      className={cn(
                        'flex items-center justify-between gap-3 py-3',
                        // Show less on phones.
                        i > 2 && 'max-sm:hidden',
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
                        {item.name}
                      </span>
                      <StatusPill tone={item.tone} label={item.label} />
                    </li>
                  ))}
                </ul>
              </figure>
            </div>
          </section>

          {/* Two ways in: bento on desktop, stacked on phones. */}
          <section
            aria-label="Who CDCare is for"
            className={cn(
              'mx-auto grid max-w-6xl gap-4 px-4 sm:px-8 lg:grid-cols-5',
              'lg:gap-5',
            )}
          >
            <div
              data-reveal
              className={cn(
                'flex flex-col gap-6 rounded-card bg-accent p-6 text-on-accent',
                'sm:p-8 lg:col-span-3',
              )}
            >
              <Users aria-hidden className="size-7" strokeWidth={1.75} />
              <div className="flex flex-col gap-2">
                <h2 className="font-display text-headline">
                  Healthcare workers
                </h2>
                <p className="max-w-md opacity-90">
                  Nurses, caregivers and students. Build one vault,
                  see what is missing for your destination, and track
                  every check.
                </p>
              </div>
              <Link
                href={WORKER_REGISTRATION}
                className={linkButton('inverse', 'mt-auto self-start')}
              >
                Start your profile
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
            <div
              data-reveal
              className={cn(
                'flex flex-col gap-6 rounded-card border border-line',
                'bg-surface p-6 sm:p-8 lg:col-span-2',
              )}
            >
              <Building2
                aria-hidden
                className="size-7 text-accent"
                strokeWidth={1.75}
              />
              <div className="flex flex-col gap-2">
                <h2 className="font-display text-headline">
                  Facilities
                </h2>
                <p className="text-ink-muted">
                  Post openings and browse candidates whose documents
                  are already checked. Introductions go through CDCare.
                </p>
              </div>
              <div className="mt-auto flex flex-col gap-2 sm:flex-row">
                <Link
                  href={HEALTHCARE_SIGNUP}
                  className={linkButton('primary')}
                >
                  Register a facility
                </Link>
                <Link
                  href={HEALTHCARE_LOGIN}
                  className={linkButton('ghost')}
                >
                  Facility log in
                </Link>
              </div>
            </div>
          </section>

          <Section
            id="how-it-works"
            eyebrow="How it works"
            title="Three steps, one place"
          >
            <div data-steps className="flex flex-col gap-6">
              <div
                aria-hidden
                className={cn(
                  'hidden h-0.5 overflow-hidden rounded-full bg-line lg:block',
                )}
              >
                <div
                  data-steps-line
                  className="h-full origin-left bg-accent"
                />
              </div>
              <ol className="grid gap-4 lg:grid-cols-3 lg:gap-5">
                {STEPS.map((s, i) => (
                  <li
                    key={s.title}
                    data-reveal
                    className={cn(
                      'flex flex-col gap-3 rounded-card border border-line',
                      'bg-surface p-5 sm:p-6',
                    )}
                  >
                    <span
                      className={cn(
                        'grid size-9 place-items-center rounded-full',
                        'bg-info-soft font-display text-sm font-bold text-info',
                      )}
                    >
                      {i + 1}
                    </span>
                    <h3 className="font-display text-title">
                      {s.title}
                    </h3>
                    <p className="text-sm text-ink-muted">{s.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </Section>

          <Section
            id="checks"
            eyebrow="What we check"
            title="Checked by people, kept private"
            intro={
              'Recruitment gets slow when papers go back and forth. '
              + 'We sort them out before anyone is introduced.'
            }
          >
            {/* Bento: wide, narrow / narrow, wide on desktop. */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
              <div
                data-reveal
                className={cn(
                  'flex flex-col gap-3 rounded-card bg-neutral-soft p-6',
                  'sm:col-span-2 lg:p-8',
                )}
              >
                <Globe2
                  aria-hidden
                  className="size-6 text-accent"
                  strokeWidth={1.75}
                />
                <h3 className="font-display text-headline">
                  Documents by destination
                </h3>
                <p className="text-ink-muted">
                  Germany asks for different papers than the US or
                  Japan. Your checklist follows the country you pick,
                  so you only gather what you need.
                </p>
              </div>
              <div
                data-reveal
                className={cn(
                  'flex flex-col gap-3 rounded-card border border-line',
                  'bg-surface p-6',
                )}
              >
                <ShieldCheck
                  aria-hidden
                  className="size-6 text-accent"
                  strokeWidth={1.75}
                />
                <h3 className="font-display text-title">
                  A person checks every file
                </h3>
                <p className="text-sm text-ink-muted">
                  If something is unclear, you get a plain reason and
                  can upload again.
                </p>
              </div>
              <div
                data-reveal
                className={cn(
                  'flex flex-col gap-3 rounded-card border border-line',
                  'bg-surface p-6',
                )}
              >
                <Eye
                  aria-hidden
                  className="size-6 text-accent"
                  strokeWidth={1.75}
                />
                <h3 className="font-display text-title">
                  Private by default
                </h3>
                <p className="text-sm text-ink-muted">
                  Your files are stored privately and are not shared
                  with facilities.
                </p>
              </div>
              <div
                data-reveal
                className={cn(
                  'flex flex-col gap-3 rounded-card border border-line',
                  'bg-surface p-6 sm:col-span-2',
                )}
              >
                <Building2
                  aria-hidden
                  className="size-6 text-accent"
                  strokeWidth={1.75}
                />
                <h3 className="font-display text-title">
                  Introductions go through CDCare
                </h3>
                <p className="text-sm text-ink-muted">
                  Facilities ask us to introduce a candidate instead
                  of contacting people directly.
                </p>
              </div>
            </div>
          </Section>

          <Section
            id="jobs"
            eyebrow="Open roles"
            title="Roles facilities are hiring for"
          >
            <JobFeed />
          </Section>

          <Section
            id="training"
            eyebrow="Training"
            title="Need a certificate first?"
            intro="These are outside providers. Links open their own websites."
          >
            <ul className="grid gap-4 sm:grid-cols-3 lg:gap-5">
              {TRAINING.map((t) => (
                <li key={t.name} data-reveal>
                  <a
                    href={t.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      'group flex h-full flex-col gap-2 rounded-card border',
                      'border-line bg-surface p-5 hover:border-line-strong',
                      'sm:p-6',
                    )}
                  >
                    <span
                      className={cn(
                        'flex items-center justify-between gap-2 font-display',
                        'text-title',
                      )}
                    >
                      {t.name}
                      <ArrowUpRight
                        aria-hidden
                        className={cn(
                          'size-5 text-ink-muted transition-transform',
                          'group-hover:-translate-y-0.5',
                          'group-hover:translate-x-0.5',
                          'motion-reduce:transition-none',
                        )}
                      />
                    </span>
                    <span className="text-sm text-ink-muted">
                      {t.body}
                    </span>
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </Section>

          <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-8 lg:pb-24">
            <div
              data-reveal
              className={cn(
                'flex flex-col gap-6 rounded-card bg-accent p-6 text-on-accent',
                'sm:p-10 lg:flex-row lg:items-center lg:justify-between',
              )}
            >
              <div className="flex flex-col gap-2">
                <h2 className="font-display text-headline lg:text-[2.25rem]">
                  Ready when your papers are.
                </h2>
                <p className="opacity-90">
                  Start with the documents you have and add the rest
                  later.
                </p>
              </div>
              <Link
                href={WORKER_REGISTRATION}
                className={linkButton('inverse', 'shrink-0')}
              >
                Create worker account
              </Link>
            </div>
          </section>
        </main>

        <footer className="border-t border-line">
          <div
            className={cn(
              'mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-8',
              'lg:flex-row lg:items-center lg:justify-between',
            )}
          >
            <div className="flex flex-col gap-1">
              <Logo />
              <p className="text-sm text-ink-muted">
                © 2026 CDCare. Pilot version.
              </p>
            </div>
            <nav
              aria-label="Footer"
              className="flex flex-wrap gap-x-2 gap-y-1 text-sm"
            >
              <Link
                href={LOGIN}
                className={cn(
                  'rounded-control px-2 py-3 text-ink-muted hover:text-ink',
                )}
              >
                Worker log in
              </Link>
              <Link
                href={HEALTHCARE_LOGIN}
                className={cn(
                  'rounded-control px-2 py-3 text-ink-muted hover:text-ink',
                )}
              >
                Facility log in
              </Link>
              <Link
                href={OPS_LOGIN}
                className={cn(
                  'rounded-control px-2 py-3 text-ink-muted hover:text-ink',
                )}
              >
                Staff sign in
              </Link>
            </nav>
          </div>
        </footer>
      </div>
    </LandingMotion>
  );
}
