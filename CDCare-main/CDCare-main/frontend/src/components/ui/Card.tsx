import type { ReactNode } from 'react';
import { cn } from './cn';

type CardProps = {
  title?: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
};

export function Card({
  title,
  description,
  actions,
  className,
  children,
}: CardProps) {
  return (
    <section
      className={cn(
        'rounded-card border border-line bg-surface p-4 sm:p-6',
        className,
      )}
    >
      {(title || actions) && (
        <header className="mb-6 flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            {title && (
              <h2 className="font-display text-[22px] font-semibold text-ink">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-1 font-ui text-sm text-ink-muted">
                {description}
              </p>
            )}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}
