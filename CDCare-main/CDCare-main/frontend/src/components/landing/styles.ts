import { cn } from '@/components/ui';

type Look = 'primary' | 'secondary' | 'inverse' | 'ghost';

const LOOKS: Record<Look, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary:
    'border border-line-strong bg-surface text-ink hover:bg-neutral-soft',
  inverse: 'bg-surface text-accent hover:bg-info-soft',
  ghost: 'text-ink hover:bg-neutral-soft',
};

// A link that looks like the UI kit's Button. Navigation stays a real
// link, so it opens in a new tab and works before JavaScript loads.
export function linkButton(look: Look, className?: string): string {
  return cn(
    'inline-flex min-h-12 items-center justify-center gap-2 px-5',
    'rounded-control font-ui text-base font-medium',
    'transition-[transform,background-color] duration-100',
    'active:scale-[0.97] motion-reduce:transition-none',
    'motion-reduce:active:scale-100',
    'focus-visible:outline-2 focus-visible:outline-offset-2',
    'focus-visible:outline-accent',
    LOOKS[look],
    className,
  );
}
