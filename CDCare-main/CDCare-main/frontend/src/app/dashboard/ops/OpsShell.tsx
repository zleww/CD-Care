'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  FileLock2,
  Inbox,
  LayoutDashboard,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { OpsSessionView } from '@/lib/contracts/ops';
import { opsApi } from '@/lib/ops-client';
import { ADMIN_PORTAL, OPS_PORTAL } from '@/lib/routes';
import {
  DashboardShell,
  type NavGroupSpec,
} from '@/components/DashboardShell';
import type { Tone } from '@/components/ui';
import type { Tone as OpsTone } from './ops-labels';

const REVIEW: NavGroupSpec = {
  label: 'Review',
  items: [
    { href: OPS_PORTAL, label: 'Overview', icon: LayoutDashboard },
    { href: `${OPS_PORTAL}/applicants`, label: 'Applicants', icon: Inbox },
  ],
};

// Shown only to ops admins. The pages check the role on the server
// too; hiding the links is not the protection.
const ADMIN: NavGroupSpec = {
  label: 'Admin',
  items: [
    { href: ADMIN_PORTAL, label: 'Admin overview', icon: ShieldCheck },
    { href: `${ADMIN_PORTAL}/staff`, label: 'Staff', icon: Users },
    {
      href: `${ADMIN_PORTAL}/file-access`,
      label: 'File access',
      icon: FileLock2,
    },
    {
      href: `${ADMIN_PORTAL}/reconsiderations`,
      label: 'Reconsideration',
      icon: RotateCcw,
    },
  ],
};

// ops-labels uses good/bad/neutral; the UI kit uses ok/bad/info.
export function pillTone(t: OpsTone): Tone {
  return t === 'good' ? 'ok' : t === 'bad' ? 'bad' : 'info';
}

// Every Ops and admin screen.
export function OpsShell(props: {
  eyebrow?: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [me, setMe] = useState<OpsSessionView | null>(null);

  // Name and role for the profile button and the admin links.
  useEffect(() => {
    let live = true;
    opsApi.me().then((r) => {
      if (live && r.ok) setMe(r.data);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <DashboardShell
      {...props}
      home={OPS_PORTAL}
      badge="Ops"
      groups={me?.isAdmin ? [REVIEW, ADMIN] : [REVIEW]}
      profile={me && {
        name: me.displayName || 'Ops staff',
        role: me.isAdmin ? 'Ops admin' : 'Reviewer',
      }}
    />
  );
}
