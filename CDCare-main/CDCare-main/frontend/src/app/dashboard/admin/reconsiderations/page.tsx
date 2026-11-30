import Link from 'next/link';
import { DataTable, type Column } from '@/components/ui';
import type { OpenReconsiderationView } from '@/lib/contracts/admin';
import { OPS_PORTAL } from '@/lib/routes';
import { requireOpsAdminPage } from '@/server/identity/page-guard';
import { createUserClient } from '@/server/identity/supabase';
import { listOpenReconsiderations } from '@/server/reviews/admin-views';
import { AdminFrame, LOAD_ERROR, manilaTime } from '../AdminFrame';

export const metadata = { title: 'Reconsideration · Admin · CD Care' };

const caseHref = (id: string) =>
  `${OPS_PORTAL}/applicants/${encodeURIComponent(id)}`;

const COLUMNS: Column<OpenReconsiderationView>[] = [
  {
    key: 'case',
    header: 'Case',
    primary: true,
    cell: (r) => r.publicRef,
  },
  {
    key: 'requested',
    header: 'Asked on',
    numeric: true,
    cell: (r) => manilaTime(r.requestedAt),
  },
  {
    key: 'open',
    header: 'Action',
    cell: (r) => (
      <Link
        href={caseHref(r.applicationId)}
        className="inline-flex min-h-11 items-center font-medium text-accent hover:underline"
      >
        Open case to decide
      </Link>
    ),
  },
];

export default async function AdminReconsiderationsPage() {
  const actor = await requireOpsAdminPage();
  const client = await createUserClient();
  let rows: OpenReconsiderationView[] = [];
  let error: string | undefined;
  try {
    rows = await listOpenReconsiderations(client, actor);
  } catch {
    error = LOAD_ERROR;
  }

  return (
    <AdminFrame
      eyebrow="Admin"
      title="Reconsideration requests"
      intro="Workers whose application was rejected and who asked for another look. Oldest first. Read the message and decide on the case page."
    >
      <DataTable
        caption="Open reconsideration requests"
        columns={COLUMNS}
        rows={rows}
        rowKey={(r) => r.id}
        error={error}
        emptyTitle="No open requests"
      />
    </AdminFrame>
  );
}
