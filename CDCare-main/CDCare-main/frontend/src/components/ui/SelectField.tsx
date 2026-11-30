import type { SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from './cn';

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  id: string;
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
};

// Native select styled like Field, so phones get their own picker.
export function SelectField({
  id,
  label,
  options,
  required,
  className,
  ...rest
}: SelectFieldProps) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={id} className="font-ui text-sm font-medium text-ink">
        {label}
        {required && <span className="text-ink-muted"> (required)</span>}
      </label>
      <div className="relative">
        <select
          id={id}
          required={required}
          className={cn(
            'min-h-12 w-full appearance-none rounded-control border',
            'border-line-strong bg-surface pr-10 pl-4 font-ui text-base',
            'text-ink focus-visible:outline-2 focus-visible:outline-offset-1',
            'focus-visible:outline-accent',
          )}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
        />
      </div>
    </div>
  );
}
