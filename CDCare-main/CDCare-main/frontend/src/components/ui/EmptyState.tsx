import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from './cn';

type EmptyStateProps = {
  title: string;
  body?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  // "error" announces itself to screen readers.
  kind?: 'empty' | 'error';
  className?: string;
};

export function EmptyState({
  title,
  body,
  icon: Icon,
  action,
  kind = 'empty',
  className,
}: EmptyStateProps) {
  return (
    <div
      role={kind === 'error' ? 'alert' : undefined}
      className={cn(
        'flex flex-col items-start gap-3 py-12 sm:items-center',
        'sm:text-center',
        className,
      )}
    >
      {Icon && (
        <Icon
          aria-hidden
          strokeWidth={1.5}
          className={cn(
            'size-6',
            kind === 'error' ? 'text-bad' : 'text-ink-muted',
          )}
        />
      )}
      <p className="font-ui text-base font-semibold text-ink">{title}</p>
      {body && (
        <p className="max-w-prose font-ui text-sm text-ink-muted">{body}</p>
      )}
      {action}
    </div>
  );
}
