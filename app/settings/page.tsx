'use client';

import React, { useState } from 'react';
import { Sun, Moon, Download, RotateCcw, LogIn, LogOut } from 'lucide-react';
import { WorkspaceShell } from '@/components/workspace-shell';
import { useWorkspace } from '@/components/workspace-provider';
import { SafeImage } from '@/components/safe-image';
import { STITCH_ASSETS } from '@/lib/seed-models';

export default function SettingsPage() {
  const {
    user,
    authBusy,
    signInWithGoogle,
    signOutUser,
    theme,
    setTheme,
    models,
    runs,
    resetWorkspace,
  } = useWorkspace();
  const [resetDone, setResetDone] = useState(false);

  const handleExportAll = () => {
    const payload = JSON.stringify({ models, runs }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'quimo-workspace-export.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    resetWorkspace();
    setResetDone(true);
    setTimeout(() => setResetDone(false), 2500);
  };

  const displayName = user?.displayName || 'Guest Workspace';
  const email = user?.email || 'Not signed in — Local Preview Mode';
  const avatar = user?.photoURL || STITCH_ASSETS.avatarMaya;
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <WorkspaceShell title="Settings" activeNav="settings">
      <div className="max-w-3xl flex flex-col gap-6">
        {/* Firebase Account & Sync Status */}
        <section className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <SafeImage
              src={avatar}
              alt={displayName}
              width={56}
              height={56}
              className="w-14 h-14 rounded-full object-cover border border-outline-variant"
              fallbackLabel={initials}
              fallbackClassName="w-14 h-14 rounded-full border border-outline-variant text-base"
            />
            <div>
              <h2 className="font-headline text-lg font-semibold text-on-surface">
                {displayName}
              </h2>
              <p className="text-sm text-on-surface-variant">{email}</p>
              <p className="font-mono text-xs text-outline mt-0.5 tabular-nums">
                {user ? 'Cloud Firestore Synced' : 'Local Preview'} ·{' '}
                {models.length} saved models · {runs.length} recorded runs
              </p>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => void signOutUser()}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-sm font-semibold text-on-surface"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Sign in with Google</span>
            </button>
          )}
        </section>

        {/* Appearance */}
        <section className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-lg font-semibold text-on-surface">
              Appearance
            </h2>
            <p className="text-sm text-on-surface-variant">
              Switch between QuiMo’s daylight studio theme and low-glare dark
              workspace.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setTheme('light')}
              aria-pressed={theme === 'light'}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded border text-sm font-semibold transition-colors duration-150 ${
                theme === 'light'
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-low text-on-surface border-outline-variant hover:bg-surface-container'
              }`}
            >
              <Sun className="w-4 h-4" aria-hidden="true" />
              <span>Light Mode</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              aria-pressed={theme === 'dark'}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded border text-sm font-semibold transition-colors duration-150 ${
                theme === 'dark'
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-low text-on-surface border-outline-variant hover:bg-surface-container'
              }`}
            >
              <Moon className="w-4 h-4" aria-hidden="true" />
              <span>Dark Mode</span>
            </button>
          </div>
        </section>

        {/* Workspace Data */}
        <section className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-lg font-semibold text-on-surface">
              Workspace Data
            </h2>
            <p className="text-sm text-on-surface-variant">
              Export your JSON mini-model schemas or restore the starter
              workspace library.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportAll}
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-sm font-semibold text-on-surface"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Export Models JSON</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-outline-variant bg-surface-lowest hover:bg-surface-low text-sm font-semibold text-on-surface"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Restore Starter Library</span>
            </button>
            {resetDone && (
              <span className="text-xs font-semibold text-success">
                Starter library restored.
              </span>
            )}
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
