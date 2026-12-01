'use client';

import React from 'react';
import Link from 'next/link';
import { Loader2, Lock, LogIn, ArrowLeft, AlertCircle } from 'lucide-react';
import { STITCH_ASSETS } from '@/lib/seed-models';
import { SafeImage } from './safe-image';
import { useWorkspace } from './workspace-provider';

interface AuthGateProps {
  title?: string;
  subtitle?: string;
}

export function AuthGate({
  title = 'Sign in or Register to Access QuiMo',
  subtitle = 'An authenticated Google account is required to design mini-models, execute AI workflows, or view your library.',
}: AuthGateProps) {
  const { authBusy, authError, signInWithGoogle, signInWithGoogleRedirect } =
    useWorkspace();
  const isTopLevelWindow =
    typeof window !== 'undefined' && window.self === window.top;

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col justify-between px-4 py-8">
      <div className="max-w-md w-full mx-auto my-auto bg-surface-lowest border border-outline-variant rounded-md p-6 sm:p-8 shadow-sm flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <SafeImage
              src={STITCH_ASSETS.logo}
              alt="QuiMo"
              width={176}
              height={96}
              priority
              className="h-12 w-auto object-contain rounded-sm dark:bg-white dark:px-1.5 dark:py-0.5"
              fallbackLabel="QuiMo"
              fallbackClassName="h-12 px-3 rounded-sm text-lg"
            />
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Protected Access</span>
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <h1 className="font-headline text-2xl font-bold text-on-surface">
            {title}
          </h1>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            {subtitle}
          </p>
        </div>

        {authError && (
          <div
            role="alert"
            className="rounded border border-error/40 bg-error-container/30 px-3.5 py-2.5 text-xs text-error flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex flex-col gap-2">
              <span>{authError}</span>
              {isTopLevelWindow &&
                !authError.includes('not authorized in Firebase') && (
                  <div>
                    <button
                      type="button"
                      onClick={() => void signInWithGoogleRedirect()}
                      disabled={authBusy}
                      className="inline-flex items-center px-2.5 py-1 rounded border border-error/40 bg-surface-lowest hover:bg-surface-low text-[11px] font-semibold text-on-surface transition-colors"
                    >
                      Try Redirect Sign-In Instead
                    </button>
                  </div>
                )}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={authBusy}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-container disabled:opacity-70 transition-colors duration-150 text-sm font-semibold"
          >
            {authBusy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Connecting Account...</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>Continue with Google (Sign In / Register)</span>
              </>
            )}
          </button>

          <Link
            href="/"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-xs font-semibold text-on-surface transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Overview</span>
          </Link>
        </div>

        <p className="text-xs text-outline leading-relaxed border-t border-outline-variant pt-4">
          New to QuiMo? Continuing with Google automatically registers your
          private workspace and syncs your models to Cloud Firestore.
        </p>
      </div>
    </div>
  );
}
