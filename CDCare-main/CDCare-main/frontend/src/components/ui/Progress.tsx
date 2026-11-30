import { cn } from './cn';

export function Progress({
  value,
  max,
  label,
  className,
}: {
  value: number;
  max: number;
  label: string;
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn(
        'h-2 w-full overflow-hidden rounded-full bg-neutral-soft',
        className,
      )}
    >
      <div
        className={cn(
          'h-full rounded-full bg-accent',
          'motion-safe:transition-[width] motion-safe:duration-300',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
