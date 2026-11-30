import { cn } from './cn';

// Placeholder block while data loads. Pulses only when motion is OK.
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        'rounded-control bg-neutral-soft motion-safe:animate-pulse',
        className,
      )}
    />
  );
}
