import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { cn } from './cn';
import type { Tone } from './tone';

const STYLES: Record<Tone, { cls: string; Icon: LucideIcon }> = {
  ok: { cls: 'bg-ok-soft text-ok', Icon: CheckCircle2 },
  warn: { cls: 'bg-warn-soft text-warn', Icon: AlertTriangle },
  bad: { cls: 'bg-bad-soft text-bad', Icon: XCircle },
  info: { cls: 'bg-info-soft text-info', Icon: Clock },
  neutral: { cls: 'bg-neutral-soft text-ink-muted', Icon: Circle },
};

// Status is always an icon plus a word, never colour alone.
export function StatusPill({
  tone,
  label,
  className,
}: {
  tone: Tone;
  label: string;
  className?: string;
}) {
  const { cls, Icon } = STYLES[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1',
        'font-ui text-sm font-medium whitespace-nowrap',
        cls,
        className,
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
      {label}
    </span>
  );
}
