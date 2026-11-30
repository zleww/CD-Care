'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Menu, X, type LucideIcon } from 'lucide-react';
import { signOut } from '@/lib/auth-client';
import { HOME } from '@/lib/routes';
import { BrandMark } from './BrandMark';
import { cn } from './ui';

export type NavItem = { href: string; label: string; icon: LucideIcon };
export type NavGroupSpec = { label: string; items: NavItem[] };
export type ProfileSpec = { name: string; role: string };

// Portal roots and in-page anchors match exactly; other links also
// match their sub-pages.
function isActive(href: string, pathname: string, roots: string[]) {
  if (href.includes('#')) return false;
  return roots.includes(href)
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
  roots,
  onNavigate,
}: {
  label: string;
  items: NavItem[];
  pathname: string;
  roots: string[];
  onNavigate: () => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <p className="px-3 pb-1 text-eyebrow text-ink-muted uppercase">
        {label}
      </p>
      <ul className="flex flex-col gap-1">
        {items.map(({ href, label: text, icon: Icon }) => {
          const active = isActive(href, pathname, roots);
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
function ProfileMenu({ profile }: { profile: ProfileSpec | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const name = profile?.name || 'Account';
  const role = profile?.role ?? '';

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

type ShellNav = {
  home: string;
  badge: string;
  groups: NavGroupSpec[];
  profile: ProfileSpec | null;
};

function SidebarBody({
  nav,
  pathname,
  onNavigate,
}: {
  nav: ShellNav;
  pathname: string;
  onNavigate: () => void;
}) {
  const roots = [nav.home, ...nav.groups.map((g) => g.items[0]?.href)];
  return (
    <div className="flex h-full flex-col gap-8 p-4">
      <div className="px-1 pt-1">
        <BrandMark href={nav.home} suffix={nav.badge} />
      </div>
      <nav aria-label={nav.badge} className="flex flex-1 flex-col gap-6">
        {nav.groups.map((g) => (
          <NavGroup
            key={g.label}
            label={g.label}
            items={g.items}
            pathname={pathname}
            roots={roots}
            onNavigate={onNavigate}
          />
        ))}
      </nav>
      <div className="border-t border-line pt-3">
        <ProfileMenu profile={nav.profile} />
      </div>
    </div>
  );
}

// Signed-in dashboard layout: a labelled sidebar on the left from
// 1024px, a menu button that opens the same sidebar on smaller
// screens, then the page heading and content. Sign out sits in the
// profile menu at the bottom of the sidebar.
export function DashboardShell({
  home,
  badge,
  groups,
  profile,
  eyebrow,
  title,
  intro,
  actions,
  children,
}: ShellNav & {
  eyebrow?: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const nav = { home, badge, groups, profile };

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
        <SidebarBody nav={nav} pathname={pathname} onNavigate={close} />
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
            <SidebarBody nav={nav} pathname={pathname} onNavigate={close} />
          </div>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-canvas/95 px-4 py-3 sm:px-8 lg:hidden">
          <BrandMark href={home} suffix={badge} />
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
