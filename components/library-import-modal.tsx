'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  FileJson,
  Loader2,
  RefreshCw,
  Layers,
  X,
} from 'lucide-react';
import { useRegisterShortcuts } from './shortcut-provider';
import type { MiniModel } from '@/lib/types';

interface LibraryImportModalProps {
  fileName: string;
  importedModels: MiniModel[];
  currentModels: MiniModel[];
  skippedCount: number;
  warnings: string[];
  onClose: () => void;
  onConfirm: (mode: 'replace' | 'merge') => Promise<void>;
}

export function LibraryImportModal({
  fileName,
  importedModels,
  currentModels,
  skippedCount,
  warnings,
  onClose,
  onConfirm,
}: LibraryImportModalProps) {
  const [mode, setMode] = useState<'replace' | 'merge'>('replace');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useRegisterShortcuts({
    priority: 20,
    blocksBackground: true,
    onEscape: () => {
      if (!busy) onClose();
    },
  });

  const summary = useMemo(() => {
    const currentIds = new Set(currentModels.map((m) => m.id));
    const importedIds = new Set(importedModels.map((m) => m.id));

    let added = 0;
    let updated = 0;
    for (const m of importedModels) {
      if (currentIds.has(m.id)) updated += 1;
      else added += 1;
    }

    const removedModels = currentModels.filter((m) => !importedIds.has(m.id));
    return {
      currentIds,
      added,
      updated,
      removedModels,
      removedCount: mode === 'replace' ? removedModels.length : 0,
    };
  }, [currentModels, importedModels, mode]);

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(mode);
    } catch (err) {
      let message = 'Failed to import model library.';
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          message = parsed.error || err.message;
        } catch {
          message = err.message;
        }
      }
      setError(message);
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="library-import-modal-title"
    >
      <div className="bg-surface-lowest border border-outline-variant rounded-md w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl">
        <header className="px-6 py-4 border-b border-outline-variant flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileJson className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="library-import-modal-title"
                className="font-headline text-lg font-semibold text-on-surface"
              >
                Import &amp; Restore Library
              </h2>
              <p className="text-xs text-outline font-mono truncate">
                {fileName} · {importedModels.length} valid{' '}
                {importedModels.length === 1 ? 'model' : 'models'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close import preview"
            className="w-8 h-8 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-low shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-5">
          {error && (
            <div
              role="alert"
              className="rounded border border-error/40 bg-error-container/30 px-4 py-3 text-sm text-error"
            >
              {error}
            </div>
          )}

          {(skippedCount > 0 || warnings.length > 0) && (
            <div className="rounded border border-outline-variant bg-surface-low px-4 py-3 flex items-start gap-2.5 text-xs text-on-surface-variant">
              <AlertTriangle
                className="w-4 h-4 text-secondary shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-1">
                <span className="font-semibold text-on-surface">
                  {skippedCount > 0
                    ? `${skippedCount} invalid ${skippedCount === 1 ? 'entry was' : 'entries were'} skipped during validation.`
                    : 'Import normalization notes:'}
                </span>
                <ul className="list-disc pl-4 space-y-0.5">
                  {warnings.slice(0, 4).map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                  {warnings.length > 4 && (
                    <li>+{warnings.length - 4} more notices</li>
                  )}
                </ul>
              </div>
            </div>
          )}

          {/* Mode Selection */}
          <fieldset className="flex flex-col gap-2.5">
            <legend className="text-xs font-semibold uppercase tracking-wide text-outline mb-1">
              Restore Strategy
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMode('replace')}
                disabled={busy}
                aria-pressed={mode === 'replace'}
                className={`text-left p-4 rounded border transition-colors ${
                  mode === 'replace'
                    ? 'border-primary bg-primary/5'
                    : 'border-outline-variant bg-surface-low hover:bg-surface-container'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                  <RefreshCw className="w-4 h-4 text-primary shrink-0" />
                  <span>Restore Exact State</span>
                </div>
                <p className="text-xs text-on-surface-variant mt-1.5 leading-relaxed">
                  Replaces your current library with the exact models in this
                  JSON file.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('merge')}
                disabled={busy}
                aria-pressed={mode === 'merge'}
                className={`text-left p-4 rounded border transition-colors ${
                  mode === 'merge'
                    ? 'border-primary bg-primary/5'
                    : 'border-outline-variant bg-surface-low hover:bg-surface-container'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                  <Layers className="w-4 h-4 text-secondary shrink-0" />
                  <span>Merge into Library</span>
                </div>
                <p className="text-xs text-on-surface-variant mt-1.5 leading-relaxed">
                  Adds new models and updates matching IDs while keeping your
                  other saved models.
                </p>
              </button>
            </div>
          </fieldset>

          {/* Summary Metrics */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded border border-outline-variant bg-surface-low px-3.5 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-outline">
                Add New
              </p>
              <p className="font-mono text-lg font-semibold text-on-surface tabular-nums mt-0.5">
                {summary.added}
              </p>
            </div>
            <div className="rounded border border-outline-variant bg-surface-low px-3.5 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-outline">
                Update Existing
              </p>
              <p className="font-mono text-lg font-semibold text-on-surface tabular-nums mt-0.5">
                {summary.updated}
              </p>
            </div>
            <div className="rounded border border-outline-variant bg-surface-low px-3.5 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-outline">
                Remove
              </p>
              <p
                className={`font-mono text-lg font-semibold tabular-nums mt-0.5 ${
                  summary.removedCount > 0 ? 'text-error' : 'text-on-surface'
                }`}
              >
                {summary.removedCount}
              </p>
            </div>
          </div>

          {/* Model Preview List */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wide text-outline">
                Models in File ({importedModels.length})
              </span>
              {summary.removedCount > 0 && (
                <span className="text-error font-medium tabular-nums">
                  {summary.removedCount} existing{' '}
                  {summary.removedCount === 1 ? 'model' : 'models'} will be
                  removed
                </span>
              )}
            </div>

            <div className="border border-outline-variant rounded divide-y divide-outline-variant max-h-56 overflow-y-auto bg-surface-low">
              {importedModels.map((item) => {
                const isUpdate = summary.currentIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-on-surface truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-outline truncate">
                        {item.category} ·{' '}
                        {item.inputSchema.fields.length}{' '}
                        {item.inputSchema.fields.length === 1
                          ? 'field'
                          : 'fields'}{' '}
                        · {item.outputType}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border shrink-0 ${
                        isUpdate
                          ? 'border-outline-variant bg-surface-lowest text-on-surface-variant'
                          : 'border-primary/30 bg-primary/10 text-primary'
                      }`}
                    >
                      {isUpdate ? 'Update' : 'New'}
                    </span>
                  </div>
                );
              })}

              {mode === 'replace' &&
                summary.removedModels.map((removed) => (
                  <div
                    key={`remove-${removed.id}`}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-error-container/15"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-on-surface-variant line-through truncate">
                        {removed.name}
                      </p>
                      <p className="text-xs text-outline truncate">
                        {removed.category} · Not in imported file
                      </p>
                    </div>
                    <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded border border-error/30 text-error shrink-0">
                      Remove
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>

        <footer className="px-6 py-4 border-t border-outline-variant flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-4 py-2 rounded border border-outline-variant bg-surface-low text-sm font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-primary-container disabled:opacity-60"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>
              {mode === 'replace'
                ? 'Restore Library State'
                : 'Merge Imported Models'}
            </span>
          </button>
        </footer>
      </div>
    </div>
  );
}
