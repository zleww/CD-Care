import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ADMIN_PORTAL, OPS_PORTAL } from '@/lib/routes';
import { BentoGrid, Stat, cn } from '@/components/ui';
import { requireOpsAdminPage } from '@/server/identity/page-guard';
import { createUserClient } from '@/server/identity/supabase';
import {
  listFileGrants,
  listOpenReconsiderations,
  listStaff,
} from '@/server/reviews/admin-views';
import { AdminFrame, LOAD_ERROR } from './AdminFrame';

export const metadata = { title: 'Admin · CD Care' };

const TILES = [
  {
    href: `${ADMIN_PORTAL}/staff`,
    label: 'Ops staff',
    body: 'Who can review cases and who is an admin.',
  },
  {
    href: `${ADMIN_PORTAL}/file-access`,
    label: 'Active file access',
    body: 'Case file access granted to admins, with the reason.',
  },
  {
    href: `${ADMIN_PORTAL}/reconsiderations`,
    label: 'Waiting reconsideration',
    body: 'Workers asking you to look at a rejection again.',
  },
];

export default async function AdminOverviewPage() {
  const actor = await requireOpsAdminPage();
  const client = await createUserClient();
  let counts: number[] | null = null;
  try {
    const [staff, grants, recon] = await Promise.all([
      listStaff(client, actor),
      listFileGrants(client, actor),
      listOpenReconsiderations(client, actor),
    ]);
    counts = [
      staff.length,
      grants.filter((g) => g.state === 'active').length,
      recon.length,
    ];
  } catch {
    counts = null;
  }

  return (
    <AdminFrame
      eyebrow="Ops admin"
      title="Admin"
      intro="Staff, file access and reconsideration requests. Case decisions stay in the Ops console."
      actions={
        <Link
          href={OPS_PORTAL}
          className="inline-flex min-h-11 items-center gap-2 rounded-control text-sm font-medium text-accent hover:underline"
        >
          Go to Ops console
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      }
    >
      {!counts && (
        <p role="alert" className="text-sm text-bad">{LOAD_ERROR}</p>
      )}
      <BentoGrid>
        {TILES.map((t, i) => {
          const hot = i === 2 && (counts?.[2] ?? 0) > 0;
          return (
            <Link
              key={t.href}
              href={t.href}
              className={cn(
                'flex flex-col justify-between gap-6 rounded-card p-5 sm:p-6',
                'focus-visible:outline-2 focus-visible:outline-offset-2',
                'focus-visible:outline-accent',
                i === 2 && 'sm:col-span-2 lg:col-span-2',
                hot
                  ? 'bg-accent text-on-accent'
                  : 'border border-line bg-surface hover:border-line-strong',
              )}
            >
              <Stat value={counts ? counts[i] : '–'} label={t.label} />
              <span className="flex items-end justify-between gap-3 text-sm opacity-80">
                {t.body}
                <ArrowRight aria-hidden className="size-4 shrink-0" />
              </span>
            </Link>
          );
        })}
      </BentoGrid>
    </AdminFrame>
  );
}
