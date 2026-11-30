import type { ReactNode } from 'react';
import { ADMIN_PORTAL } from '@/lib/routes';
import { OpsShell } from '../ops/OpsShell';

export const ADMIN_NAV = [
  { href: ADMIN_PORTAL, label: 'Overview' },
  { href: `${ADMIN_PORTAL}/staff`, label: 'Staff' },
  { href: `${ADMIN_PORTAL}/file-access`, label: 'File access' },
  { href: `${ADMIN_PORTAL}/reconsiderations`, label: 'Reconsideration' },
];

// Every admin page: the Ops top bar with the admin nav.
export function AdminFrame(props: {
  eyebrow?: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <OpsShell {...props} nav={ADMIN_NAV} home={ADMIN_PORTAL} badge="Admin" />
  );
}

// Dates in the Philippines' time zone, whatever the server's is.
const FMT = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function manilaTime(iso: string): string {
  return FMT.format(new Date(iso));
}

export const LOAD_ERROR = 'Could not load this list. Try again.';
