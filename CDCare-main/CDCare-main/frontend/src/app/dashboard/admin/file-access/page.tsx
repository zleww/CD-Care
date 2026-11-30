import Link from 'next/link';
import { DataTable, StatusPill, type Column } from '@/components/ui';
import type { FileGrantView } from '@/lib/contracts/admin';
import { OPS_PORTAL } from '@/lib/routes';
import { requireOpsAdminPage } from '@/server/identity/page-guard';
import { createUserClient } from '@/server/identity/supabase';
import { listFileGrants } from '@/server/reviews/admin-views';
import { AdminFrame, LOAD_ERROR, manilaTime } from '../AdminFrame';

export const metadata = { title: 'File access · Admin · CD Care' };

const STATE = {
  active: { tone: 'warn', label: 'Active' },
  expired: { tone: 'neutral', label: 'Expired' },
  revoked: { tone: 'neutral', label: 'Revoked' },
} as const;

const COLUMNS: Column<FileGrantView>[] = [
  {
    key: 'case',
    header: 'Case',
    primary: true,
    cell: (g) => (
      <Link
        href={`${OPS_PORTAL}/applicants/${encodeURIComponent(g.applicationId)}`}
        className="font-medium text-accent hover:underline"
      >
        {g.publicRef}
      </Link>
    ),
  },
  { key: 'who', header: 'Admin', cell: (g) => g.granteeName },
  {
    key: 'reason',
    header: 'Reason',
    cell: (g) => <span className="line-clamp-2">{g.reason}</span>,
  },
  {
    key: 'granted',
    header: 'Granted',
    numeric: true,
    cell: (g) => manilaTime(g.grantedAt),
  },
  {
    key: 'until',
    header: 'Until',
    numeric: true,
    cell: (g) => manilaTime(g.expiresAt),
  },
  {
    key: 'state',
    header: 'Status',
    cell: (g) => (
      <StatusPill tone={STATE[g.state].tone} label={STATE[g.state].label} />
    ),
  },
];

export default async function AdminFileAccessPage() {
  const actor = await requireOpsAdminPage();
  const client = await createUserClient();
  let rows: FileGrantView[] = [];
  let error: string | undefined;
  try {
    rows = await listFileGrants(client, actor);
  } catch {
    error = LOAD_ERROR;
  }

  return (
    <AdminFrame
      eyebrow="Admin"
      title="File access"
      intro="Every time an admin asked to open a case's files: who, why and until when. Newest first, last 100."
    >
      <DataTable
        caption="File access grants"
        columns={COLUMNS}
        rows={rows}
        rowKey={(g) => g.id}
        error={error}
        emptyTitle="No file access granted yet"
      />
    </AdminFrame>
  );
}
