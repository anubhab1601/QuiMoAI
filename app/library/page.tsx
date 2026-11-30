'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  SlidersHorizontal,
  CopyPlus,
  Trash2,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/workspace-shell';
import { useWorkspace } from '@/components/workspace-provider';
import { ConfigureModelModal } from '@/components/configure-model-modal';
import {
  EMPTY_FILTER_STATE,
  ModelFilterBar,
  filterModels,
  hasActiveFilters,
  type ModelFilterState,
} from '@/components/model-filter-bar';
import type { MiniModel, OutputType } from '@/lib/types';

const VALID_OUTPUTS: OutputType[] = ['structured', 'text', 'image'];

function LibraryContent() {
  const searchParams = useSearchParams();
  const { models, updateModel, deleteModel, duplicateModel } = useWorkspace();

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

  const filtersActive = hasActiveFilters(filterState);

  return (
    <WorkspaceShell title="My Models" activeNav="library">
      <div className="flex flex-col gap-6">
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
                : 'Create your first custom mini-model from plain English.'}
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
