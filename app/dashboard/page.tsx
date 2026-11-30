'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Sparkles,
  MoreHorizontal,
  ArrowRight,
  ArrowUpRight,
  SlidersHorizontal,
  CopyPlus,
  Trash2,
  RotateCcw,
  Clock,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/workspace-shell';
import { useWorkspace } from '@/components/workspace-provider';
import { useRegisterShortcuts, useShortcuts } from '@/components/shortcut-provider';
import { SUGGESTED_TEMPLATES } from '@/lib/seed-models';
import { ConfigureModelModal } from '@/components/configure-model-modal';
import {
  EMPTY_FILTER_STATE,
  ModelFilterBar,
  filterModels,
  hasActiveFilters,
  type ModelFilterState,
} from '@/components/model-filter-bar';
import type { MiniModel } from '@/lib/types';

function formatRelativeDate(iso: string | null): string {
  if (!iso) return 'Never used';
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const minutes = Math.floor(diffMs / (1000 * 60));
  if (minutes < 1) return 'Used just now';
  if (minutes < 60) return `Used ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Used ${hours}h ago`;
  if (hours < 48) return 'Used Yesterday';
  return `Used ${new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })}`;
}

function formatCreatedDate(iso: string): string {
  return `Created ${new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })}`;
}

function buildLibraryHref(state: ModelFilterState): string {
  const params = new URLSearchParams();
  if (state.query.trim()) params.set('q', state.query.trim());
  if (state.categories.length > 0)
    params.set('categories', state.categories.join(','));
  if (state.tags.length > 0) params.set('tags', state.tags.join(','));
  if (state.outputTypes.length > 0)
    params.set('outputs', state.outputTypes.join(','));
  if (state.tagMatchMode === 'all') params.set('mode', 'all');
  const qs = params.toString();
  return qs ? `/library?${qs}` : '/library';
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, models, runs, updateModel, deleteModel, duplicateModel } =
    useWorkspace();
  const { modKeyLabel } = useShortcuts();
  const [quickPrompt, setQuickPrompt] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [editingModel, setEditingModel] = useState<MiniModel | null>(null);
  const [filterState, setFilterState] =
    useState<ModelFilterState>(EMPTY_FILTER_STATE);

  const firstName = user?.displayName
    ? user.displayName.split(' ')[0]
    : 'Builder';

  const stats = useMemo(() => {
    const totalModels = models.length;
    const totalExecutions =
      models.reduce((acc, m) => acc + m.runCount, 0) +
      (user ? 0 : Math.max(0, runs.length - 3));

    const counts: Record<string, number> = {
      Structured: 0,
      Text: 0,
      Image: 0,
    };
    for (const m of models) {
      const label =
        m.outputType === 'structured'
          ? 'Structured'
          : m.outputType === 'image'
            ? 'Image'
            : 'Text';
      counts[label] += m.runCount + 1;
    }
    const mostActive =
      Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      'Structured';

    return { totalModels, totalExecutions, mostActive };
  }, [models, runs, user]);

  const sortedModels = useMemo(() => {
    return [...models].sort((a, b) => {
      const ta = new Date(a.lastUsedAt || a.createdAt).getTime();
      const tb = new Date(b.lastUsedAt || b.createdAt).getTime();
      return tb - ta;
    });
  }, [models]);

  const filtersActive = hasActiveFilters(filterState);

  const filteredModels = useMemo(
    () => filterModels(sortedModels, filterState),
    [sortedModels, filterState]
  );

  const displayedModels = useMemo(() => {
    if (filtersActive) return filteredModels;
    return sortedModels.slice(0, 3);
  }, [filtersActive, filteredModels, sortedModels]);

  const templateActivity = useMemo(() => {
    const entries = SUGGESTED_TEMPLATES.map((tpl) => {
      const matchedModel = models.find(
        (m) =>
          (tpl.linkedModelId && m.id === tpl.linkedModelId) ||
          m.name.toLowerCase() === tpl.title.toLowerCase()
      );
      const latestRun = matchedModel
        ? runs.find((r) => r.modelId === matchedModel.id)
        : undefined;

      const modelLastMs = matchedModel?.lastUsedAt
        ? new Date(matchedModel.lastUsedAt).getTime()
        : 0;
      const runLastMs = latestRun?.executedAt
        ? new Date(latestRun.executedAt).getTime()
        : 0;

      const lastUsedMs = Math.max(modelLastMs, runLastMs);
      const lastUsedIso =
        lastUsedMs > 0
          ? runLastMs >= modelLastMs && latestRun
            ? latestRun.executedAt
            : matchedModel?.lastUsedAt || null
          : null;

      return {
        id: tpl.id,
        lastUsedIso,
        lastUsedMs,
        runCount: matchedModel?.runCount ?? 0,
      };
    });

    const usedSorted = [...entries]
      .filter((e) => e.lastUsedMs > 0)
      .sort((a, b) => b.lastUsedMs - a.lastUsedMs);

    const recentIds = new Set(usedSorted.slice(0, 2).map((e) => e.id));

    return new Map(
      entries.map((entry) => [
        entry.id,
        {
          ...entry,
          isTopRecent: recentIds.has(entry.id),
        },
      ])
    );
  }, [models, runs]);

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

  const handleQuickGenerate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = quickPrompt.trim();
    if (!trimmed) {
      router.push('/create');
      return;
    }
    router.push(`/create?prompt=${encodeURIComponent(trimmed)}&autorun=1`);
  };

  useRegisterShortcuts({
    enabled: !editingModel,
    triggerLabel: 'Generate Model',
    onTrigger: () => handleQuickGenerate(),
  });

  return (
    <WorkspaceShell title="Dashboard" activeNav="dashboard">
      <div className="flex flex-col gap-8">
        {/* Welcome & Quick Creation Input */}
        <section className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-2xl font-semibold text-on-surface">
              Welcome back, {firstName}
            </h2>
            <p className="text-sm text-on-surface-variant">
              Describe a new mini-model to generate its schema, or filter and
              relaunch your saved tools below.
            </p>
          </div>
          <form
            onSubmit={handleQuickGenerate}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="relative flex-1 flex items-center">
              <Sparkles
                className="w-[18px] h-[18px] text-outline absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Quick creation input"
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder="e.g. Build a weekly meal prep planner with grocery list output..."
                className="w-full pl-10 pr-4 py-2 min-h-[40px] rounded bg-surface-low border border-outline-variant text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
              />
            </div>
            <button
              type="submit"
              aria-keyshortcuts="Meta+Enter Control+Enter"
              className="inline-flex items-center justify-center gap-2 px-5 py-2 min-h-[40px] rounded bg-primary text-on-primary hover:bg-primary-container transition-colors duration-150 text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <span>Generate Model</span>
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-[11px] font-medium">
                {modKeyLabel}↵
              </kbd>
            </button>
          </form>
        </section>

        {/* Usage Statistics */}
        <section
          aria-label="Model usage statistics"
          className="grid grid-cols-1 md:grid-cols-3 gap-6"
        >
          <article className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-1">
            <span className="text-xs font-semibold text-on-surface-variant">
              Saved Mini-Models
            </span>
            <p className="font-headline text-[34px] leading-[42px] font-bold text-on-surface tabular-nums">
              {stats.totalModels}
            </p>
          </article>
          <article className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-1">
            <span className="text-xs font-semibold text-on-surface-variant">
              Runtime Executions (30d)
            </span>
            <p className="font-headline text-[34px] leading-[42px] font-bold text-on-surface tabular-nums">
              {stats.totalExecutions}
            </p>
          </article>
          <article className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-1">
            <span className="text-xs font-semibold text-on-surface-variant">
              Most Active Output
            </span>
            <p className="font-headline text-[34px] leading-[42px] font-bold text-primary">
              {stats.mostActive}
            </p>
          </article>
        </section>

        {/* Recently Used / Multi-Faceted Filtered Models */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-baseline gap-2.5">
              <h2 className="font-headline text-lg font-semibold text-on-surface">
                {filtersActive ? 'Matching Models' : 'Recently Used Models'}
              </h2>
              {filtersActive && (
                <span className="font-mono text-xs text-outline tabular-nums">
                  ({filteredModels.length})
                </span>
              )}
            </div>
            <Link
              href={buildLibraryHref(filterState)}
              className="text-sm font-semibold text-primary hover:underline whitespace-nowrap"
            >
              {filtersActive ? 'Open in Library' : 'View all'}
            </Link>
          </div>

          <ModelFilterBar
            models={models}
            value={filterState}
            onChange={setFilterState}
            totalFiltered={filteredModels.length}
            defaultExpanded={false}
            searchPlaceholder="Filter dashboard models by name, category, capability, or #tag..."
          />

          {displayedModels.length === 0 ? (
            <div className="bg-surface-lowest border border-outline-variant rounded-md p-10 text-center flex flex-col items-center gap-3">
              <h3 className="font-headline text-base font-semibold text-on-surface">
                No matching mini-models
              </h3>
              <p className="text-sm text-on-surface-variant max-w-md">
                Try clearing one or more categories, tags, or search keywords to
                broaden the results.
              </p>
              <button
                type="button"
                onClick={() => setFilterState(EMPTY_FILTER_STATE)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-outline-variant bg-surface-low text-on-surface text-sm font-semibold hover:bg-surface-container"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset Filters</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {displayedModels.map((model) => (
                <article
                  key={model.id}
                  className="relative h-full bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-2.5">
                    <header className="flex items-start justify-between gap-2">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-secondary">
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
                        <h3 className="font-headline text-lg font-semibold text-on-surface">
                          {model.name}
                        </h3>
                      </div>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuId(
                              openMenuId === model.id ? null : model.id
                            )
                          }
                          aria-label={`More options for ${model.name}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-low"
                        >
                          <MoreHorizontal className="w-5 h-5" />
                        </button>
                        {openMenuId === model.id && (
                          <div className="absolute right-0 mt-1 w-44 bg-surface-lowest border border-outline-variant rounded-md shadow-lg py-1 z-20">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingModel(model);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-2 text-left text-xs font-semibold text-on-surface hover:bg-surface-low flex items-center gap-2"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                              <span>Configure Schema</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                duplicateModel(model.id);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-2 text-left text-xs font-semibold text-on-surface hover:bg-surface-low flex items-center gap-2"
                            >
                              <CopyPlus className="w-3.5 h-3.5" />
                              <span>Duplicate</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteModel(model.id);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-2 text-left text-xs font-semibold text-error hover:bg-surface-low flex items-center gap-2"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </header>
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

                  <footer className="flex items-center justify-between pt-3 border-t border-outline-variant gap-2">
                    <div className="flex flex-col">
                      <span className="font-mono text-xs text-outline tabular-nums">
                        {formatRelativeDate(model.lastUsedAt)}
                      </span>
                      <span className="font-mono text-xs text-outline tabular-nums">
                        {formatCreatedDate(model.createdAt)}
                      </span>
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
        </section>

        {/* Suggested Mini-Model Templates */}
        <section className="flex flex-col gap-4">
          <h2 className="font-headline text-lg font-semibold text-on-surface">
            Suggested Mini-Model Templates
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {SUGGESTED_TEMPLATES.map((tpl) => {
              const meta = templateActivity.get(tpl.id);
              return (
                <Link
                  key={tpl.id}
                  href={
                    tpl.linkedModelId
                      ? `/model/${tpl.linkedModelId}/run`
                      : `/create?prompt=${encodeURIComponent(tpl.prompt)}&autorun=1`
                  }
                  className="h-full bg-surface-low border border-outline-variant rounded-md p-4 flex flex-col justify-between gap-3 hover:bg-surface-lowest hover:border-primary transition-colors duration-150"
                >
                  <div className="flex flex-col gap-2">
                    <header className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-semibold text-on-surface">
                        {tpl.title}
                      </h3>
                      <ArrowUpRight
                        className="w-[18px] h-[18px] text-primary shrink-0"
                        aria-hidden="true"
                      />
                    </header>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      {tpl.description}
                    </p>
                  </div>

                  <footer className="pt-2.5 border-t border-outline-variant/60 flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                    {meta?.isTopRecent && meta.lastUsedIso ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                          <Clock
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Recent</span>
                        </span>
                        <span className="text-outline">
                          {formatRelativeDate(meta.lastUsedIso)}
                        </span>
                      </>
                    ) : meta?.lastUsedIso ? (
                      <>
                        <span className="text-outline">
                          {formatRelativeDate(meta.lastUsedIso)}
                        </span>
                        {meta.runCount > 0 && (
                          <span className="text-outline">
                            {meta.runCount} runs
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="text-outline">Quick start</span>
                        <span className="text-outline">Template</span>
                      </>
                    )}
                  </footer>
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      {editingModel && (
        <ConfigureModelModal
          model={editingModel}
          onClose={() => setEditingModel(null)}
          onSave={(updated) => updateModel(updated.id, () => updated)}
        />
      )}
    </WorkspaceShell>
  );
}
