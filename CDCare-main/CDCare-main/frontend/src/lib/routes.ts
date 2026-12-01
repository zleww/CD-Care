// Centralized route constants for the app
export const DASHBOARD_WORKER = '/dashboard/worker';
export const WORKER_REGISTRATION = `${DASHBOARD_WORKER}/registration`;
export const WORKER_PROFILE_SETUP = `${DASHBOARD_WORKER}/profile-setup`;
export const WORKER_UPLOAD_CREDENTIALS =
  `${DASHBOARD_WORKER}/upload-credentials`;
// Privacy notice, Terms and consent (launch gate D-11).
export const WORKER_CONSENT = `${DASHBOARD_WORKER}/consent`;

// Public legal pages (DRAFT text, OD-14, OD-38).
export const PRIVACY = '/privacy';
export const TERMS = '/terms';

// Employer (healthcare facility) portal.
export const HEALTHCARE_PORTAL = '/dashboard/healthcare';
export const HEALTHCARE_LOGIN = `${HEALTHCARE_PORTAL}/login`;
export const HEALTHCARE_SIGNUP = `${HEALTHCARE_PORTAL}/signup`;

// CD Care internal operations portal. The prototype labelled this route
// "Employer Portal"; employers use HEALTHCARE_PORTAL instead.
export const OPS_PORTAL = '/dashboard/ops';
export const OPS_LOGIN = `${OPS_PORTAL}/login`;

// Ops admin area. Part of the ops portal (same sign-in); every page
// also checks the ops_admin role on the server and 404s otherwise.
export const ADMIN_PORTAL = '/dashboard/admin';

// Kept for existing imports; points at the real employer portal now.
export const EMPLOYER_PORTAL = HEALTHCARE_PORTAL;

export const HOME = '/';
export const LOGIN = '/login';
// Password reset (OD-20): ask for a link, then set a new password.
export const FORGOT_PASSWORD = '/forgot-password';
export const RESET_PASSWORD = '/reset-password';

export type PortalName = 'worker' | 'ops' | 'employer';

export const HOME_FOR_PORTAL: Record<PortalName, string> = {
  worker: DASHBOARD_WORKER,
  ops: OPS_PORTAL,
  employer: HEALTHCARE_PORTAL,
};

export const LOGIN_FOR_PORTAL: Record<PortalName, string> = {
  worker: LOGIN,
  ops: OPS_LOGIN,
  employer: HEALTHCARE_LOGIN,
};

// Pages anyone may open, inside otherwise protected areas.
export const PUBLIC_DASHBOARD_PATHS = [
  WORKER_REGISTRATION,
  OPS_LOGIN,
  HEALTHCARE_LOGIN,
  HEALTHCARE_SIGNUP,
];

// Which portal owns a protected path, or null if public.
export function portalForPath(pathname: string): PortalName | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (PUBLIC_DASHBOARD_PATHS.includes(path)) return null;
  const owns = (base: string) =>
    path === base || path.startsWith(`${base}/`);
  if (owns(DASHBOARD_WORKER)) return 'worker';
  if (owns(OPS_PORTAL) || owns(ADMIN_PORTAL)) return 'ops';
  if (owns(HEALTHCARE_PORTAL)) return 'employer';
  return null;
}

// Only same-site relative paths, to avoid open redirects.
export function safeNextPath(
  next: string | null | undefined,
  fallback: string,
): string {
  // Control characters are refused too: browsers drop tabs and
  // newlines, so "/<tab>/evil.example" would become "//evil.example".
  if (!next || !next.startsWith('/') || next.startsWith('//')
    || next.includes('\\') || /[\u0000-\u001f\u007f]/.test(next)) {
    return fallback;
  }
  return next;
}

const ROUTES = {
  DASHBOARD_WORKER,
  WORKER_REGISTRATION,
  WORKER_PROFILE_SETUP,
  WORKER_UPLOAD_CREDENTIALS,
  WORKER_CONSENT,
  PRIVACY,
  TERMS,
  HEALTHCARE_PORTAL,
  HEALTHCARE_LOGIN,
  HEALTHCARE_SIGNUP,
  EMPLOYER_PORTAL,
  OPS_PORTAL,
  OPS_LOGIN,
  ADMIN_PORTAL,
  HOME,
  LOGIN,
  FORGOT_PASSWORD,
  RESET_PASSWORD,
};

export default ROUTES;
