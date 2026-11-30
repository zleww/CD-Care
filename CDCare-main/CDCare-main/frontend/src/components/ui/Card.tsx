import type { ReactNode } from 'react';
import { cn } from './cn';

type CardProps = {
  eyebrow?: string;
  title?: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
};

export function Card({
  eyebrow,
  title,
  description,
  actions,
  className,
  children,
}: CardProps) {
  return (
    <section
      className={cn(
        'rounded-card border border-line bg-surface p-5 sm:p-6',
        className,
      )}
    >
      {(eyebrow || title || actions) && (
        <CardHeader
          eyebrow={eyebrow}
          title={title}
          description={description}
          actions={actions}
        />
      )}
      {children}
    </section>
  );
}

// Eyebrow (small, muted) -> title (bold) -> description (muted).
export function CardHeader({
  eyebrow,
  title,
  description,
  actions,
}: Omit<CardProps, 'className' | 'children'>) {
  return (
    <header className="mb-5 flex flex-wrap items-start gap-3">
      <div className="min-w-0 flex-1">
        {eyebrow && (
          <p className="mb-1.5 font-ui text-eyebrow text-ink-muted uppercase">
            {eyebrow}
          </p>
        )}
        {title && (
          <h2 className="font-display text-title text-ink">{title}</h2>
        )}
        {description && (
          <p className="mt-1 font-ui text-sm text-ink-muted">
            {description}
          </p>
        )}
      </div>
      {actions}
    </header>
  );
}
