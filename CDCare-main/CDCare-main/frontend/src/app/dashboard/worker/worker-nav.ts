import {
  FileUp,
  LayoutDashboard,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import type { NavGroupSpec } from '@/components/DashboardShell';
import {
  DASHBOARD_WORKER,
  WORKER_CONSENT,
  WORKER_PROFILE_SETUP,
  WORKER_UPLOAD_CREDENTIALS,
} from '@/lib/routes';

// Left sidebar of the worker dashboard screens.
export const WORKER_NAV: NavGroupSpec[] = [
  {
    label: 'My application',
    items: [
      { href: DASHBOARD_WORKER, label: 'Dashboard', icon: LayoutDashboard },
      {
        href: WORKER_UPLOAD_CREDENTIALS,
        label: 'Documents',
        icon: FileUp,
      },
      { href: WORKER_PROFILE_SETUP, label: 'Profile', icon: UserRound },
    ],
  },
  {
    label: 'Account',
    items: [
      {
        href: WORKER_CONSENT,
        label: 'Privacy and consent',
        icon: ShieldCheck,
      },
    ],
  },
];
