import { cn } from './cn';

// A big number with a short label, for real counts only.
export function Stat({
  value,
  label,
  className,
}: {
  value: string | number;
  label: string;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <span className="font-display text-stat tabular-nums">{value}</span>
      <span className="font-ui text-sm opacity-80">{label}</span>
    </div>
  );
}
