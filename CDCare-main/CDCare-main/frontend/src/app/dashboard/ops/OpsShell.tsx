'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  FileLock2,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  RotateCcw,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { signOut } from '@/lib/auth-client';
import type { OpsSessionView } from '@/lib/contracts/ops';
import { opsApi } from '@/lib/ops-client';
import { ADMIN_PORTAL, HOME, OPS_PORTAL } from '@/lib/routes';
import { BrandMark } from '@/components/BrandMark';
import { cn, type Tone } from '@/components/ui';
import type { Tone as OpsTone } from './ops-labels';

type NavItem = { href: string; label: string; icon: LucideIcon };

const REVIEW_NAV: NavItem[] = [
  { href: OPS_PORTAL, label: 'Overview', icon: LayoutDashboard },
  { href: `${OPS_PORTAL}/applicants`, label: 'Applicants', icon: Inbox },
];

// Shown only to ops admins. The pages check the role on the server
// too; hiding the links is not the protection.
const ADMIN_NAV: NavItem[] = [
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
];

const ROOTS = [OPS_PORTAL, ADMIN_PORTAL];

// ops-labels uses good/bad/neutral; the UI kit uses ok/bad/info.
export function pillTone(t: OpsTone): Tone {
  return t === 'good' ? 'ok' : t === 'bad' ? 'bad' : 'info';
}

function isActive(href: string, pathname: string) {
  return ROOTS.includes(href)
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

function NavGroup({
  label,
  items,
  pathname,
  onNavigate,
}: {
  label: string;
  items: NavItem[];
  pathname: string;
  onNavigate: () => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <p className="px-3 pb-1 text-eyebrow text-ink-muted uppercase">
        {label}
      </p>
      <ul className="flex flex-col gap-1">
        {items.map(({ href, label: text, icon: Icon }) => {
          const active = isActive(href, pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-control px-3',
                  'text-sm font-medium focus-visible:outline-2',
                  'focus-visible:outline-accent',
                  active
                    ? 'bg-info-soft text-accent'
                    : 'text-ink-muted hover:bg-neutral-soft hover:text-ink',
                )}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                {text}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Profile button at the bottom of the sidebar. Opens a small menu
// above it with Sign out.
function ProfileMenu({ me }: { me: OpsSessionView | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const name = me?.displayName || 'Ops staff';
  const role = me ? (me.isAdmin ? 'Ops admin' : 'Reviewer') : '';

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="relative">
      {open && (
        <div
          id={menuId}
          className="absolute right-0 bottom-full left-0 mb-2 rounded-control border border-line bg-surface p-1 shadow-lg motion-safe:animate-[pop_150ms_ease-out]"
        >
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await signOut();
              router.replace(HOME);
            }}
            className="flex min-h-11 w-full items-center gap-3 rounded-[8px] px-3 text-sm font-medium text-bad hover:bg-bad-soft focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
          >
            <LogOut aria-hidden className="size-4" />
            {busy ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-14 w-full items-center gap-3 rounded-control px-2 text-left hover:bg-neutral-soft focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-on-accent"
        >
          {initials(name)}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">{name}</span>
          <span className="truncate text-xs text-ink-muted">
            {role || 'Account'}
          </span>
        </span>
      </button>
    </div>
  );
}

function SidebarBody({
  me,
  pathname,
  onNavigate,
}: {
  me: OpsSessionView | null;
  pathname: string;
  onNavigate: () => void;
}) {
  return (
    <div className="flex h-full flex-col gap-8 p-4">
      <div className="px-1 pt-1">
        <BrandMark href={OPS_PORTAL} suffix="Ops" />
      </div>
      <nav aria-label="Ops" className="flex flex-1 flex-col gap-6">
        <NavGroup
          label="Review"
          items={REVIEW_NAV}
          pathname={pathname}
          onNavigate={onNavigate}
        />
        {me?.isAdmin && (
          <NavGroup
            label="Admin"
            items={ADMIN_NAV}
            pathname={pathname}
            onNavigate={onNavigate}
          />
        )}
      </nav>
      <div className="border-t border-line pt-3">
        <ProfileMenu me={me} />
      </div>
    </div>
  );
}

// Layout for every Ops and admin screen: a labelled sidebar on the
// left from 1024px, a menu button that opens the same sidebar on
// smaller screens, then the page heading and content.
export function OpsShell({
  eyebrow,
  title,
  intro,
  actions,
  children,
}: {
  eyebrow?: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [me, setMe] = useState<OpsSessionView | null>(null);
  const [drawer, setDrawer] = useState(false);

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

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(false);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [drawer]);

  const close = () => setDrawer(false);

  return (
    <div className="min-h-screen bg-canvas font-ui text-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-surface lg:block">
        <SidebarBody me={me} pathname={pathname} onNavigate={close} />
      </aside>

      {drawer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="fixed inset-0 z-50 lg:hidden"
        >
          <button
            type="button"
            aria-label="Close menu"
            onClick={close}
            className="absolute inset-0 bg-black/50"
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface motion-safe:animate-[pop_150ms_ease-out]">
            <button
              type="button"
              aria-label="Close menu"
              onClick={close}
              className="absolute top-4 right-3 grid size-11 place-items-center rounded-control text-ink-muted hover:bg-neutral-soft"
            >
              <X aria-hidden className="size-5" />
            </button>
            <SidebarBody me={me} pathname={pathname} onNavigate={close} />
          </div>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-canvas/95 px-4 py-3 sm:px-8 lg:hidden">
          <BrandMark href={OPS_PORTAL} suffix="Ops" />
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
            className="grid size-12 place-items-center rounded-control border border-line-strong hover:bg-neutral-soft focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Menu aria-hidden className="size-5" />
          </button>
        </header>

        <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-6 sm:px-8 lg:py-10">
          <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-2">
              {eyebrow && (
                <p className="text-eyebrow text-ink-muted uppercase">
                  {eyebrow}
                </p>
              )}
              <h1 className="font-display text-headline lg:text-hero">
                {title}
              </h1>
              {intro && (
                <p className="max-w-xl text-base text-ink-muted">{intro}</p>
              )}
            </div>
            {actions}
          </section>

          {children}
        </main>
      </div>
    </div>
  );
}
