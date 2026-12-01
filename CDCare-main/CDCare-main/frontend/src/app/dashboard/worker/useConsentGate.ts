'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { WORKER_CONSENT } from '@/lib/routes';
import { workerApi } from '@/lib/worker-client';

// Sends a worker who has not accepted the current privacy notice,
// Terms and consent to the consent page first, then back here. The
// server enforces the same rule on every write (D-11); this only
// saves the worker a refused save.
export function useConsentGate() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    let live = true;
    workerApi.consent().then((res) => {
      if (!live || !res.ok || res.data.complete) return;
      const next = encodeURIComponent(pathname);
      router.replace(`${WORKER_CONSENT}?next=${next}`);
    });
    return () => {
      live = false;
    };
  }, [pathname, router]);
}
