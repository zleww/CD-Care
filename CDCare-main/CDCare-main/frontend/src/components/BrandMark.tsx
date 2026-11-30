import Image from 'next/image';
import Link from 'next/link';

// Logo + name. The logo art is white, so it sits on an accent tile.
export function BrandMark({
  href,
  label = 'CD Care',
  suffix,
}: {
  href: string;
  label?: string;
  // Small muted word after the name, e.g. "Ops".
  suffix?: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 rounded-control focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span className="grid size-9 place-items-center rounded-control bg-accent">
        <Image src="/logo.png" alt="" width={22} height={21} priority />
      </span>
      <span className="font-display text-title">{label}</span>
      {suffix && (
        <span className="rounded-full bg-neutral-soft px-2 py-0.5 text-eyebrow text-ink-muted uppercase">
          {suffix}
        </span>
      )}
    </Link>
  );
}
