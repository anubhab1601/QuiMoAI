'use client';

import React, { Suspense, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  SlidersHorizontal,
  CopyPlus,
  Trash2,
  Plus,
  RotateCcw,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/workspace-shell';
import { useWorkspace } from '@/components/workspace-provider';
import { ConfigureModelModal } from '@/components/configure-model-modal';
import { LibraryImportModal } from '@/components/library-import-modal';
import {
  EMPTY_FILTER_STATE,
  ModelFilterBar,
  filterModels,
  hasActiveFilters,
  type ModelFilterState,
} from '@/components/model-filter-bar';
import {
  buildLibraryExportPayload,
  parseLibraryImportJson,
} from '@/lib/library-transfer';
import type { MiniModel, OutputType } from '@/lib/types';

const VALID_OUTPUTS: OutputType[] = ['structured', 'text', 'image'];

interface PendingImportState {
  fileName: string;
  models: MiniModel[];
  skippedCount: number;
  warnings: string[];
}

interface TransferFeedback {
  type: 'success' | 'error';
  message: string;
}

function LibraryContent() {
  const searchParams = useSearchParams();
  const { models, updateModel, deleteModel, duplicateModel, importModels } =
    useWorkspace();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [filterState, setFilterState] = useState<ModelFilterState>(() => {
    const q = searchParams.get('q') || '';
    const cats = (searchParams.get('categories') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const tags = (searchParams.get('tags') || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const outputs = (searchParams.get('outputs') || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s): s is OutputType => VALID_OUTPUTS.includes(s as OutputType));
    const mode = searchParams.get('mode') === 'all' ? 'all' : 'any';

    return {
      query: q,
      categories: cats,
      tags,
      outputTypes: outputs,
      tagMatchMode: mode,
    };
  });

  const [editingModel, setEditingModel] = useState<MiniModel | null>(null);
  const [pendingImport, setPendingImport] =
    useState<PendingImportState | null>(null);
  const [transferFeedback, setTransferFeedback] =
    useState<TransferFeedback | null>(null);

  const filteredModels = useMemo(
    () => filterModels(models, filterState),
    [models, filterState]
  );

  const toggleCategoryFilter = (cat: string) => {
    setFilterState((prev) => ({
      ...prev,
      categories: prev.categories.includes(cat)
        ? prev.categories.filter((c) => c !== cat)
        : [...prev.categories, cat],
    }));
  };

  const toggleTagFilter = (tag: string) => {
    const normalized = tag.toLowerCase();
    setFilterState((prev) => ({
      ...prev,
      tags: prev.tags.includes(normalized)
        ? prev.tags.filter((t) => t !== normalized)
        : [...prev.tags, normalized],
    }));
  };

  const handleExportLibrary = () => {
    const envelope = buildLibraryExportPayload(models);
    const json = JSON.stringify(envelope, null, 2);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `quimo-library-${dateStamp}.json`;

    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);

    setTransferFeedback({
      type: 'success',
      message: `Exported ${models.length} ${
        models.length === 1 ? 'model' : 'models'
      } to ${fileName}.`,
    });
  };

  const handleImportClick = () => {
    setTransferFeedback(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseLibraryImportJson(text);
      if (!parsed.ok) {
        setTransferFeedback({
          type: 'error',
          message: parsed.error,
        });
        return;
      }

      setPendingImport({
        fileName: file.name,
        models: parsed.models,
        skippedCount: parsed.skippedCount,
        warnings: parsed.warnings,
      });
    } catch {
      setTransferFeedback({
        type: 'error',
        message: `Could not read "${file.name}". Please try another JSON file.`,
      });
    }
  };

  const handleConfirmImport = async (mode: 'replace' | 'merge') => {
    if (!pendingImport) return;
    const result = await importModels(pendingImport.models, mode);
    if (mode === 'replace') {
      setFilterState(EMPTY_FILTER_STATE);
    }

    const parts: string[] = [];
    if (result.added > 0) parts.push(`${result.added} added`);
    if (result.updated > 0) parts.push(`${result.updated} updated`);
    if (result.removed > 0) parts.push(`${result.removed} removed`);
    const summaryDetail = parts.length > 0 ? ` (${parts.join(', ')})` : '';

    setTransferFeedback({
      type: 'success',
      message: `${
        mode === 'replace' ? 'Restored' : 'Merged'
      } library from ${pendingImport.fileName}: ${result.total} ${
        result.total === 1 ? 'model' : 'models'
      } in library${summaryDetail}.`,
    });
    setPendingImport(null);
  };

  const filtersActive = hasActiveFilters(filterState);

  return (
    <WorkspaceShell title="My Models" activeNav="library">
      <div className="flex flex-col gap-6">
        {/* Library Backup & Restore Bar */}
        <section
          aria-label="Library export and restore"
          className="bg-surface-lowest border border-outline-variant rounded-md px-5 py-4 flex flex-wrap items-center justify-between gap-4"
        >
          <div>
            <h2 className="font-headline text-base font-semibold text-on-surface">
              Library Backup &amp; Restore
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
              {models.length} saved {models.length === 1 ? 'model' : 'models'}{' '}
              — export your entire library as a single JSON file or re-import to
              restore state.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
              aria-label="Import library JSON file"
            />
            <button
              type="button"
              onClick={handleExportLibrary}
              disabled={models.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-sm font-semibold text-on-surface transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Export Library JSON</span>
            </button>
            <button
              type="button"
              onClick={handleImportClick}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-sm font-semibold text-on-surface transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Import / Restore JSON</span>
            </button>
          </div>
        </section>

        {transferFeedback && (
          <div
            role={transferFeedback.type === 'error' ? 'alert' : 'status'}
            className={`rounded-md border px-4 py-3 flex items-center justify-between gap-3 text-sm ${
              transferFeedback.type === 'error'
                ? 'border-error/40 bg-error-container/30 text-error'
                : 'border-outline-variant bg-surface-lowest text-on-surface'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {transferFeedback.type === 'error' ? (
                <AlertCircle
                  className="w-4 h-4 shrink-0 text-error"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="w-4 h-4 shrink-0 text-success"
                  aria-hidden="true"
                />
              )}
              <span className="truncate sm:whitespace-normal">
                {transferFeedback.message}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setTransferFeedback(null)}
              aria-label="Dismiss notification"
              className="w-7 h-7 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-low shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <ModelFilterBar
          models={models}
          value={filterState}
          onChange={setFilterState}
          totalFiltered={filteredModels.length}
          defaultExpanded={true}
          searchPlaceholder="Search saved models by name, category, capability, or #tag..."
        />

        {/* Models Grid */}
        {filteredModels.length === 0 ? (
          <div className="bg-surface-lowest border border-outline-variant rounded-md p-12 text-center flex flex-col items-center gap-3">
            <h2 className="font-headline text-lg font-semibold text-on-surface">
              No matching mini-models
            </h2>
            <p className="text-sm text-on-surface-variant max-w-md">
              {filtersActive
                ? 'No saved models match all selected categories, tags, and search terms.'
                : 'Create your first custom mini-model from plain English, or import a JSON backup.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
              {filtersActive && (
                <button
                  type="button"
                  onClick={() => setFilterState(EMPTY_FILTER_STATE)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded border border-outline-variant bg-surface-low text-on-surface text-sm font-semibold hover:bg-surface-container"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset Filters</span>
                </button>
              )}
              <Link
                href="/create"
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-primary-container"
              >
                <Plus className="w-4 h-4" />
                <span>Create Mini-Model</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
            {filteredModels.map((model) => (
              <article
                key={model.id}
                className="h-full bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-secondary">
                      <button
                        type="button"
                        onClick={() => toggleCategoryFilter(model.category)}
                        title={`Filter by ${model.category}`}
                        className={`hover:underline ${
                          filterState.categories.includes(model.category)
                            ? 'text-primary underline'
                            : ''
                        }`}
                      >
                        {model.category}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span>
                        {model.outputType === 'structured'
                          ? 'Structured'
                          : model.outputType === 'image'
                            ? 'Image'
                            : 'Text'}
                      </span>
                    </div>
                    <span className="font-mono text-outline tabular-nums">
                      {model.runCount} runs
                    </span>
                  </div>

                  <h2 className="font-headline text-lg font-semibold text-on-surface">
                    {model.name}
                  </h2>
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    {model.description}
                  </p>

                  {model.tags && model.tags.length > 0 && (
                    <div
                      aria-label="Model tags"
                      className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 font-mono text-xs text-outline"
                    >
                      {model.tags.map((tag) => {
                        const isSelected = filterState.tags.includes(
                          tag.toLowerCase()
                        );
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleTagFilter(tag)}
                            title={`Filter by #${tag}`}
                            className={`transition-colors hover:text-primary ${
                              isSelected
                                ? 'text-primary font-semibold underline'
                                : ''
                            }`}
                          >
                            #{tag}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <footer className="pt-3 border-t border-outline-variant flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingModel(model)}
                      aria-label={`Configure ${model.name}`}
                      title="Configure schema"
                      className="w-8 h-8 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-low hover:text-on-surface"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateModel(model.id)}
                      aria-label={`Duplicate ${model.name}`}
                      title="Duplicate model"
                      className="w-8 h-8 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-low hover:text-on-surface"
                    >
                      <CopyPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteModel(model.id)}
                      aria-label={`Delete ${model.name}`}
                      title="Delete model"
                      className="w-8 h-8 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-low hover:text-error"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <Link
                    href={`/model/${model.id}/run`}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 min-h-[36px] rounded bg-primary text-on-primary text-sm font-semibold hover:bg-primary-container transition-colors duration-150 whitespace-nowrap shrink-0"
                  >
                    <span>Launch</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </footer>
              </article>
            ))}
          </div>
        )}
      </div>

      {editingModel && (
        <ConfigureModelModal
          model={editingModel}
          onClose={() => setEditingModel(null)}
          onSave={(updated) => updateModel(updated.id, () => updated)}
        />
      )}

      {pendingImport && (
        <LibraryImportModal
          fileName={pendingImport.fileName}
          importedModels={pendingImport.models}
          currentModels={models}
          skippedCount={pendingImport.skippedCount}
          warnings={pendingImport.warnings}
          onClose={() => setPendingImport(null)}
          onConfirm={handleConfirmImport}
        />
      )}
    </WorkspaceShell>
  );
}

export default function LibraryPage() {
  return (
    <Suspense
      fallback={
        <WorkspaceShell title="My Models" activeNav="library">
          <div className="h-64 rounded-md bg-surface-lowest border border-outline-variant animate-pulse" />
        </WorkspaceShell>
      }
    >
      <LibraryContent />
    </Suspense>
  );
}
