// Centralized route constants for the app
export const DASHBOARD_WORKER = '/dashboard/worker';
export const WORKER_REGISTRATION = `${DASHBOARD_WORKER}/registration`;
export const WORKER_PROFILE_SETUP = `${DASHBOARD_WORKER}/profile-setup`;
export const WORKER_UPLOAD_CREDENTIALS = `${DASHBOARD_WORKER}/upload-credentials`;

// Non-Worker Portal Routes
export const HEALTHCARE_PORTAL = '/dashboard/healthcare';

// UI Renaming Mappings:
// - Employer Portal (UI label) points to your actual `/dashboard/ops` folder 
export const EMPLOYER_PORTAL = '/dashboard/ops';

// - Ops Portal fallback (maps to the same route for compatibility)
export const OPS_PORTAL = EMPLOYER_PORTAL;

export const HOME = '/';
export const LOGIN = '/login';

const ROUTES = {
  DASHBOARD_WORKER,
  WORKER_REGISTRATION,
  WORKER_PROFILE_SETUP,
  WORKER_UPLOAD_CREDENTIALS,
  HEALTHCARE_PORTAL,
  EMPLOYER_PORTAL,
  OPS_PORTAL,
  HOME,
  LOGIN,
};

export default ROUTES;