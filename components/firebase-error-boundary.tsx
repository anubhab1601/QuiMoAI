'use client';

import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { FIREBASE_CONSOLE_DB_URL } from '@/lib/firebase';

interface State {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class FirebaseErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    const raw = error?.message || 'An unexpected workspace error occurred.';
    let parsedMessage = raw;
    try {
      const json = JSON.parse(raw) as { error?: string };
      if (json.error) parsedMessage = json.error;
    } catch {
      // keep raw message
    }
    const isQuotaError =
      parsedMessage.includes('Quota exceeded') ||
      parsedMessage.includes('Free daily read units');
    return {
      hasError: true,
      message: parsedMessage,
      isQuotaError,
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-error shrink-0 mt-0.5" />
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-lg font-semibold text-on-surface">
                  {this.state.isQuotaError
                    ? 'Firestore Free Tier Quota Reached'
                    : 'Workspace Sync Error'}
                </h1>
                <p className="text-sm text-on-surface-variant">
                  {this.state.isQuotaError
                    ? 'Your Firestore daily free-tier quota has been exceeded. It resets tomorrow, or you can review your database plan in Firebase Console.'
                    : this.state.message}
                </p>
                {this.state.isQuotaError && (
                  <a
                    href={FIREBASE_CONSOLE_DB_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-primary hover:underline mt-1"
                  >
                    Open Firestore Database in Firebase Console
                  </a>
                )}
              </div>
            </div>
            <div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-primary-container"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reload Workspace</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
