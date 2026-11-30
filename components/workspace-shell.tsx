'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  PlusSquare,
  FolderOpen,
  Settings,
  Zap,
  Menu,
  X,
  LogIn,
  LogOut,
  Loader2,
  Search,
} from 'lucide-react';
import { STITCH_ASSETS } from '@/lib/seed-models';
import { SafeImage } from './safe-image';
import { useWorkspace } from './workspace-provider';
import { useShortcuts } from './shortcut-provider';

interface WorkspaceShellProps {
  title: string;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
  activeNav?: 'dashboard' | 'create' | 'library' | 'settings';
  children: React.ReactNode;
}

const NAV_ITEMS = [
  {
    key: 'dashboard' as const,
    label: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    key: 'create' as const,
    label: 'Create Model',
    href: '/create',
    icon: PlusSquare,
  },
  {
    key: 'library' as const,
    label: 'My Models',
    href: '/library',
    icon: FolderOpen,
  },
  {
    key: 'settings' as const,
    label: 'Settings',
    href: '/settings',
    icon: Settings,
  },
];

export function WorkspaceShell({
  title,
  headerLeft,
  headerRight,
  activeNav,
  children,
}: WorkspaceShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, authReady, authBusy, authError, signInWithGoogle, signOutUser } =
    useWorkspace();
  const { openPalette, modKeyLabel } = useShortcuts();

  const resolvedNav =
    activeNav ||
    (pathname.startsWith('/create')
      ? 'create'
      : pathname.startsWith('/library') || pathname.startsWith('/model/')
        ? 'library'
        : pathname.startsWith('/settings')
          ? 'settings'
          : 'dashboard');

  const displayName = user?.displayName || 'Guest Workspace';
  const email = user?.email || 'Sign in to sync to Firestore';
  const photo = user?.photoURL || STITCH_ASSETS.avatarMaya;
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full">
      <div className="p-6 flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2.5 px-1 whitespace-nowrap shrink-0"
          >
            <SafeImage
              src={STITCH_ASSETS.logo}
              alt="QuiMo"
              width={112}
              height={32}
              priority
              className="h-8 w-auto object-contain rounded-sm"
              fallbackLabel="QuiMo"
              fallbackClassName="h-8 px-2.5 rounded-sm text-base"
            />
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded text-on-surface-variant hover:bg-surface-low"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-4">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              openPalette();
            }}
            aria-label="Open command palette"
            aria-keyshortcuts="Meta+K Control+K"
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors whitespace-nowrap"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Command Menu</span>
            </span>
            <kbd className="px-1.5 py-0.5 rounded border border-outline-variant bg-surface-lowest font-mono text-[11px] text-outline">
              {modKeyLabel}K
            </kbd>
          </button>

          <nav aria-label="Workspace" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = resolvedNav === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-2.5 px-4 py-2.5 rounded text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-surface-container text-primary'
                      : 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="p-4 border-t border-outline-variant flex flex-col gap-3">
        {user ? (
          <div className="flex items-center gap-2.5">
            <SafeImage
              src={photo}
              alt={displayName}
              width={36}
              height={36}
              className="w-9 h-9 rounded-full object-cover border border-outline-variant shrink-0"
              fallbackLabel={initials}
              fallbackClassName="w-9 h-9 rounded-full border border-outline-variant text-xs shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-on-surface truncate">
                {displayName}
              </p>
              <p className="text-xs text-outline truncate">{email}</p>
            </div>
            <button
              type="button"
              onClick={() => void signOutUser()}
              disabled={authBusy}
              title="Sign out"
              aria-label="Sign out"
              className="w-8 h-8 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-low hover:text-on-surface shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-on-surface-variant">
              Sign in with Google to persist models and runs to Cloud Firestore.
            </p>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 min-h-[38px] rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-xs font-semibold text-on-surface transition-colors duration-150"
            >
              {authBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LogIn className="w-3.5 h-3.5" />
              )}
              <span>Sign in with Google</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 min-h-screen sticky top-0 max-h-screen bg-surface-lowest border-r border-outline-variant flex-col justify-between">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw] bg-surface-lowest border-r border-outline-variant min-h-screen flex flex-col justify-between">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-surface-lowest border-b border-outline-variant px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded text-on-surface-variant hover:bg-surface-low shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            {headerLeft ? (
              headerLeft
            ) : (
              <h1 className="font-headline text-lg font-semibold text-on-surface truncate">
                {title}
              </h1>
            )}
          </div>

          <div className="shrink-0 flex items-center gap-2">
            {headerRight !== undefined ? (
              headerRight
            ) : (
              <Link
                href="/create"
                className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2 min-h-[40px] rounded bg-primary text-on-primary hover:bg-primary-container transition-colors duration-150 text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Create New Model</span>
              </Link>
            )}
          </div>
        </header>

        {authReady && !user && (
          <div className="bg-surface-low border-b border-outline-variant px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-on-surface-variant">
              Preview mode active. Sign in with Google to save mini-models and
              execution history to your Firebase account.
            </p>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in with Google</span>
            </button>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="bg-error-container/40 border-b border-error/40 px-4 sm:px-8 py-2 text-xs text-error"
          >
            {authError}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
