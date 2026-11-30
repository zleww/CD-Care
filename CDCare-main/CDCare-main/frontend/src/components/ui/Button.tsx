import type { ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from './cn';

type Variant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  // For use on an accent-coloured tile.
  | 'inverse'
  // Text-only action that lines up with the text around it.
  | 'link';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  // Full width on phones, natural width from 640px up.
  block?: boolean;
  loading?: boolean;
};

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary:
    'border border-line-strong bg-surface text-ink hover:bg-neutral-soft',
  ghost: 'text-accent hover:bg-info-soft',
  danger: 'bg-bad text-on-accent hover:opacity-90',
  inverse: 'bg-surface text-accent hover:bg-info-soft',
  link: 'text-accent underline-offset-4 hover:underline',
};

export function Button({
  variant = 'primary',
  block = false,
  loading = false,
  disabled,
  type = 'button',
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        // 48px tall: thumb-sized on phones.
        'inline-flex items-center justify-center gap-2',
        'rounded-control font-ui text-base font-medium',
        // Link actions still get a 44px tap area, without side padding.
        variant === 'link' ? 'min-h-11' : 'min-h-12 px-5',
        'transition-[transform,background-color] duration-100',
        'active:scale-[0.97] motion-reduce:transition-none',
        'motion-reduce:active:scale-100',
        'focus-visible:outline-2 focus-visible:outline-offset-2',
        'focus-visible:outline-accent',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'disabled:active:scale-100',
        VARIANTS[variant],
        block && 'w-full sm:w-auto',
        className,
      )}
      {...rest}
    >
      {loading && (
        <Loader2
          aria-hidden
          className="size-4 motion-safe:animate-spin"
        />
      )}
      {children}
    </button>
  );
}
