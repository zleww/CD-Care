import type { ReactNode } from 'react';
import { DASHBOARD_WORKER } from '@/lib/routes';
import { BrandMark } from '@/components/BrandMark';

// Top bar shared by the worker screens. `actions` sits on the right.
export function WorkerHeader({ actions }: { actions?: ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-4 py-2">
      <BrandMark href={DASHBOARD_WORKER} />
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}
