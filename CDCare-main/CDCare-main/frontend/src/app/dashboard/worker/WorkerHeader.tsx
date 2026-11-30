import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { DASHBOARD_WORKER } from '@/lib/routes';

// Top bar shared by the worker screens. `actions` sits on the right.
export function WorkerHeader({ actions }: { actions?: ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-4 py-2">
      <Link
        href={DASHBOARD_WORKER}
        className="flex items-center gap-2.5 rounded-control focus-visible:outline-2 focus-visible:outline-accent"
      >
        {/* The logo art is white, so it sits on an accent tile. */}
        <span className="grid size-9 place-items-center rounded-control bg-accent">
          <Image
            src="/logo.png"
            alt=""
            width={22}
            height={22}
            className="object-contain"
            priority
          />
        </span>
        <span className="font-display text-title">CD Care</span>
      </Link>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}
