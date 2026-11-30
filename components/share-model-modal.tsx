'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import { useRegisterShortcuts } from './shortcut-provider';
import type { ShareModelResult } from './workspace-provider';

interface ShareModelModalProps {
  modelName: string;
  shareResult: ShareModelResult;
  shareUrl: string;
  initialCopied?: boolean;
  onClose: () => void;
  onRevoke?: (shareId: string) => Promise<void>;
}

export function ShareModelModal({
  modelName,
  shareResult,
  shareUrl,
  initialCopied = false,
  onClose,
  onRevoke,
}: ShareModelModalProps) {
  const [copied, setCopied] = useState(initialCopied);
  const [revoking, setRevoking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useRegisterShortcuts({
    priority: 20,
    blocksBackground: true,
    onEscape: () => {
      if (!revoking) onClose();
    },
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Could not copy automatically. Select and copy the URL below.');
    }
  };

  const handleRevoke = async () => {
    if (!onRevoke) return;
    setRevoking(true);
    setError(null);
    try {
      await onRevoke(shareResult.shareId);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to revoke public link.'
      );
      setRevoking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !revoking) onClose();
      }}
    >
      <div className="bg-surface-lowest border border-outline-variant rounded-md w-full max-w-lg flex flex-col shadow-xl">
        <header className="px-6 py-4 border-b border-outline-variant flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Globe className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="share-modal-title"
                className="font-headline text-lg font-semibold text-on-surface"
              >
                Share Model Schema
              </h2>
              <p className="text-xs text-outline truncate">{modelName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={revoking}
            aria-label="Close share dialog"
            className="w-8 h-8 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-low shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-6 flex flex-col gap-4">
          <p className="text-sm text-on-surface-variant leading-relaxed">
            Anyone with this public URL can inspect the input schema, view the
            raw JSON definition, and clone this mini-model into their own
            workspace.
          </p>

          {error && (
            <div
              role="alert"
              className="rounded border border-error/40 bg-error-container/30 px-3.5 py-2.5 text-xs text-error"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="public-share-url-input"
              className="text-xs font-semibold text-on-surface"
            >
              Public Schema URL
            </label>
            <div className="flex items-center gap-2">
              <input
                id="public-share-url-input"
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 px-3 py-2 rounded bg-surface-low border border-outline-variant font-mono text-xs text-on-surface focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <p className="text-xs text-outline">
            {shareResult.isCloud
              ? 'Published to Cloud Firestore. Updating the model and clicking Share again refreshes this link.'
              : 'Portable preview link (guest mode). Sign in with Google to publish short Cloud Firestore links you can revoke anytime.'}
          </p>
        </div>

        <footer className="px-6 py-4 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
          {shareResult.isCloud && onRevoke ? (
            <button
              type="button"
              onClick={() => void handleRevoke()}
              disabled={revoking}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-outline-variant bg-surface-low hover:bg-error-container/20 text-xs font-semibold text-error whitespace-nowrap disabled:opacity-50"
            >
              {revoking ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>Revoke Link</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2.5">
            <Link
              href={shareResult.path}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-xs font-semibold text-on-surface whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>View Public Page</span>
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded border border-outline-variant bg-surface-lowest hover:bg-surface-low text-xs font-semibold text-on-surface"
            >
              Done
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
