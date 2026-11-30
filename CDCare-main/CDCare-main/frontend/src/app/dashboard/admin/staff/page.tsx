import { DataTable, StatusPill, type Column } from '@/components/ui';
import type { StaffMemberView } from '@/lib/contracts/admin';
import { requireOpsAdminPage } from '@/server/identity/page-guard';
import { createUserClient } from '@/server/identity/supabase';
import { listStaff } from '@/server/reviews/admin-views';
import { AdminFrame, LOAD_ERROR } from '../AdminFrame';

export const metadata = { title: 'Staff · Admin · CD Care' };

const ROLE_LABEL = { ops_admin: 'Admin', ops_reviewer: 'Reviewer' };

const COLUMNS: Column<StaffMemberView>[] = [
  {
    key: 'name',
    header: 'Name',
    primary: true,
    cell: (s) => s.displayName,
  },
  {
    key: 'roles',
    header: 'Roles',
    cell: (s) => s.roles.map((r) => ROLE_LABEL[r]).join(', '),
  },
  {
    key: 'files',
    header: 'Can ask for file access',
    cell: (s) => (s.canRequestFileAccess ? 'Yes' : 'No'),
  },
  {
    key: 'status',
    header: 'Account',
    cell: (s) => (
      <StatusPill
        tone={s.status === 'active' ? 'ok' : 'bad'}
        label={s.status === 'active' ? 'Active' : 'Suspended'}
      />
    ),
  },
];

export default async function AdminStaffPage() {
  const actor = await requireOpsAdminPage();
  const client = await createUserClient();
  let rows: StaffMemberView[] = [];
  let error: string | undefined;
  try {
    rows = await listStaff(client, actor);
  } catch {
    error = LOAD_ERROR;
  }

  return (
    <AdminFrame
      eyebrow="Admin"
      title="Ops staff"
      intro="Read only for now. Adding staff and changing roles is still done in the database by the project owner."
    >
      <DataTable
        caption="Ops staff"
        columns={COLUMNS}
        rows={rows}
        rowKey={(s) => s.userId}
        error={error}
        emptyTitle="No ops staff yet"
      />
    </AdminFrame>
  );
}
