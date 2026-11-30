import type { InputHTMLAttributes } from 'react';
import { cn } from './cn';

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
};

// Labelled text input. 16px text stops iOS from zooming on focus.
export function Field({
  id,
  label,
  hint,
  error,
  required,
  className,
  ...rest
}: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy =
    [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label
        htmlFor={id}
        className="font-ui text-sm font-medium text-ink"
      >
        {label}
        {required && <span className="text-ink-muted"> (required)</span>}
      </label>
      <input
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          'min-h-12 w-full rounded-control border bg-surface px-4',
          'font-ui text-base text-ink placeholder:text-ink-muted',
          'focus-visible:outline-2 focus-visible:outline-offset-1',
          'focus-visible:outline-accent',
          'disabled:cursor-not-allowed disabled:bg-neutral-soft',
          error ? 'border-bad' : 'border-line-strong',
        )}
        {...rest}
      />
      {hint && (
        <p id={hintId} className="font-ui text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="font-ui text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
