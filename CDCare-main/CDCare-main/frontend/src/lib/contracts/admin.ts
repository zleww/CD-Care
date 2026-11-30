// Contracts for the ops admin area (/dashboard/admin). Ops admins only;
// every view is read-only and carries no applicant documents.

export type StaffRole = 'ops_admin' | 'ops_reviewer';

export type StaffMemberView = {
  userId: string;
  displayName: string;
  status: 'active' | 'suspended';
  roles: StaffRole[];
  // Ops admin permission to ask for case file access (D-09).
  canRequestFileAccess: boolean;
};

export type FileGrantView = {
  id: string;
  applicationId: string;
  publicRef: string;
  granteeName: string;
  reason: string;
  grantedAt: string;
  expiresAt: string;
  state: 'active' | 'expired' | 'revoked';
};

export type OpenReconsiderationView = {
  id: string;
  applicationId: string;
  publicRef: string;
  requestedAt: string;
};
