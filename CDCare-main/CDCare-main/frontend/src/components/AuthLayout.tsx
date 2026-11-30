import type { ReactNode } from 'react';
import { BentoGrid, BentoTile } from '@/components/ui';
import { BrandMark } from './BrandMark';

// Sign-in and sign-up pages: form tile plus a context tile on
// desktop; one column on phones with the form first.
export function AuthLayout({
  portal,
  eyebrow,
  title,
  intro,
  aside,
  footer,
  children,
}: {
  portal?: string;
  eyebrow: string;
  title: string;
  intro: string;
  aside: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-canvas font-ui text-ink">
      <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-4 sm:px-8 lg:pb-14">
        <header className="flex min-h-14 items-center">
          <BrandMark href="/" suffix={portal} />
        </header>
        <section className="flex flex-col gap-2">
          <p className="text-eyebrow text-ink-muted uppercase">{eyebrow}</p>
          <h1 className="font-display text-hero lg:text-[3rem]">{title}</h1>
          <p className="max-w-xl text-base text-ink-muted">{intro}</p>
        </section>
        <BentoGrid>
          <BentoTile cols={2}>
            {children}
            {footer && (
              <div className="mt-6 border-t border-line pt-4 text-sm text-ink-muted">
                {footer}
              </div>
            )}
          </BentoTile>
          <BentoTile cols={2} tone="accent" className="lg:self-start">
            {aside}
          </BentoTile>
        </BentoGrid>
      </div>
    </div>
  );
}
