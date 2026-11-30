import type { ReactNode } from 'react';
import { OpsShell } from '../ops/OpsShell';

// Every admin page: the Ops layout, with an admin eyebrow.
export function AdminFrame(props: {
  eyebrow?: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <OpsShell {...props} />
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
