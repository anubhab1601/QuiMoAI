'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  X,
  Tag,
  FolderKanban,
  RotateCcw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { MiniModel, OutputType } from '@/lib/types';

export interface ModelFilterState {
  query: string;
  outputTypes: OutputType[];
  categories: string[];
  tags: string[];
  tagMatchMode: 'any' | 'all';
}

export const EMPTY_FILTER_STATE: ModelFilterState = {
  query: '',
  outputTypes: [],
  categories: [],
  tags: [],
  tagMatchMode: 'any',
};

export function hasActiveFilters(state: ModelFilterState): boolean {
  return (
    state.query.trim().length > 0 ||
    state.outputTypes.length > 0 ||
    state.categories.length > 0 ||
    state.tags.length > 0
  );
}

export function countActiveFacets(state: ModelFilterState): number {
  return (
    state.outputTypes.length +
    state.categories.length +
    state.tags.length +
    (state.query.trim().length > 0 ? 1 : 0)
  );
}

export function filterModels(
  models: MiniModel[],
  state: ModelFilterState
): MiniModel[] {
  const rawQuery = state.query.trim().toLowerCase();
  const terms = rawQuery
    ? rawQuery
        .split(/\s+/)
        .map((t) => t.replace(/^#+/, ''))
        .filter(Boolean)
    : [];

  return models.filter((model) => {
    if (
      state.outputTypes.length > 0 &&
      !state.outputTypes.includes(model.outputType)
    ) {
      return false;
    }

    if (
      state.categories.length > 0 &&
      !state.categories.some(
        (cat) => cat.toLowerCase() === model.category.toLowerCase()
      )
    ) {
      return false;
    }

    const modelTags = (model.tags || []).map((t) => t.toLowerCase());
    if (state.tags.length > 0) {
      const normalizedSelected = state.tags.map((t) => t.toLowerCase());
      if (state.tagMatchMode === 'all') {
        const hasAll = normalizedSelected.every((t) => modelTags.includes(t));
        if (!hasAll) return false;
      } else {
        const hasAny = normalizedSelected.some((t) => modelTags.includes(t));
        if (!hasAny) return false;
      }
    }

    if (terms.length > 0) {
      const searchable = [
        model.name,
        model.description,
        model.category,
        model.capability,
        model.outputType,
        ...modelTags,
      ]
        .join(' ')
        .toLowerCase();
      const matchesAllTerms = terms.every((term) => searchable.includes(term));
      if (!matchesAllTerms) return false;
    }

    return true;
  });
}

interface ModelFilterBarProps {
  models: MiniModel[];
  value: ModelFilterState;
  onChange: (next: ModelFilterState) => void;
  totalFiltered: number;
  defaultExpanded?: boolean;
  searchPlaceholder?: string;
}

const OUTPUT_TYPE_OPTIONS: Array<{ key: OutputType; label: string }> = [
  { key: 'structured', label: 'Structured' },
  { key: 'text', label: 'Text' },
  { key: 'image', label: 'Image' },
];

export function ModelFilterBar({
  models,
  value,
  onChange,
  totalFiltered,
  defaultExpanded = true,
  searchPlaceholder = 'Search by name, category, capability, or #tag...',
}: ModelFilterBarProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const { categories, tags } = useMemo(() => {
    const catMap = new Map<string, number>();
    const tagMap = new Map<string, number>();

    for (const model of models) {
      const cat = model.category.trim();
      if (cat) {
        catMap.set(cat, (catMap.get(cat) || 0) + 1);
      }
      for (const rawTag of model.tags || []) {
        const tag = rawTag.trim().toLowerCase();
        if (tag) {
          tagMap.set(tag, (tagMap.get(tag) || 0) + 1);
        }
      }
    }

    const sortedCategories = Array.from(catMap.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));

    const sortedTags = Array.from(tagMap.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));

    return { categories: sortedCategories, tags: sortedTags };
  }, [models]);

  const activeCount = countActiveFacets(value);
  const facetFilterCount =
    value.categories.length + value.tags.length + value.outputTypes.length;

  const toggleOutputType = (type: OutputType) => {
    const exists = value.outputTypes.includes(type);
    const next = exists
      ? value.outputTypes.filter((t) => t !== type)
      : [...value.outputTypes, type];
    onChange({ ...value, outputTypes: next });
  };

  const toggleCategory = (cat: string) => {
    const exists = value.categories.includes(cat);
    const next = exists
      ? value.categories.filter((c) => c !== cat)
      : [...value.categories, cat];
    onChange({ ...value, categories: next });
  };

  const toggleTag = (tag: string) => {
    const exists = value.tags.includes(tag);
    const next = exists
      ? value.tags.filter((t) => t !== tag)
      : [...value.tags, tag];
    onChange({ ...value, tags: next });
  };

  const clearAll = () => {
    onChange({ ...EMPTY_FILTER_STATE, tagMatchMode: value.tagMatchMode });
  };

  return (
    <section
      aria-label="Multi-faceted model search and filters"
      className="bg-surface-lowest border border-outline-variant rounded-md p-4 flex flex-col gap-3.5"
    >
      {/* Top Row: Search input + Multi-select Output Type toggles + Facet Drawer toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search models"
            value={value.query}
            onChange={(e) => onChange({ ...value, query: e.target.value })}
            placeholder={searchPlaceholder}
            className="w-full pl-9 pr-9 py-2 min-h-[40px] rounded bg-surface-low border border-outline-variant text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
          />
          {value.query && (
            <button
              type="button"
              onClick={() => onChange({ ...value, query: '' })}
              aria-label="Clear search query"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded inline-flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Output Type Multi-Select */}
          <div
            role="group"
            aria-label="Filter by output renderer (select multiple)"
            className="flex items-center gap-1 p-1 bg-surface-low border border-outline-variant rounded"
          >
            <button
              type="button"
              aria-pressed={value.outputTypes.length === 0}
              onClick={() => onChange({ ...value, outputTypes: [] })}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                value.outputTypes.length === 0
                  ? 'bg-surface-lowest text-on-surface shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              All
            </button>
            {OUTPUT_TYPE_OPTIONS.map((opt) => {
              const active = value.outputTypes.includes(opt.key);
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleOutputType(opt.key)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                    active
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded border text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
              expanded || facetFilterCount > 0
                ? 'bg-surface-low border-primary/50 text-on-surface'
                : 'bg-surface-lowest border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-low'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Facets
              {facetFilterCount > 0 ? ` (${facetFilterCount})` : ''}
            </span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-outline" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-outline" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Categories & Tags Facets */}
      {expanded && (
        <div className="pt-3 border-t border-outline-variant flex flex-col gap-3">
          {/* Categories Row */}
          {categories.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant min-w-[96px] pt-1 whitespace-nowrap">
                <FolderKanban className="w-3.5 h-3.5 text-secondary shrink-0" />
                <span>Categories</span>
              </div>
              <div
                role="group"
                aria-label="Filter by categories (multi-select)"
                className="flex flex-wrap items-center gap-1.5 flex-1"
              >
                {categories.map((cat) => {
                  const selected = value.categories.includes(cat.name);
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleCategory(cat.name)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                        selected
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-low border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-outline'
                      }`}
                    >
                      <span>{cat.name}</span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          selected ? 'text-on-primary/80' : 'text-outline'
                        }`}
                      >
                        {cat.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tags Row */}
          {tags.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3">
              <div className="flex items-center justify-between sm:justify-start gap-2 min-w-[96px] pt-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant whitespace-nowrap">
                  <Tag className="w-3.5 h-3.5 text-secondary shrink-0" />
                  <span>Tags</span>
                </div>
              </div>
              <div className="flex flex-col gap-2 flex-1">
                <div
                  role="group"
                  aria-label="Filter by tags (multi-select)"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {tags.map((tag) => {
                    const selected = value.tags.includes(tag.name);
                    return (
                      <button
                        key={tag.name}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleTag(tag.name)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded border font-mono text-xs transition-colors duration-150 whitespace-nowrap ${
                          selected
                            ? 'bg-secondary text-white border-secondary font-semibold'
                            : 'bg-surface-low border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-outline'
                        }`}
                      >
                        <span>#{tag.name}</span>
                        <span
                          className={`text-[11px] tabular-nums ${
                            selected ? 'text-white/80' : 'text-outline'
                          }`}
                        >
                          {tag.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {value.tags.length > 1 && (
                  <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                    <span>Tag match mode:</span>
                    <div
                      role="group"
                      aria-label="Tag matching mode"
                      className="inline-flex items-center gap-1 p-0.5 bg-surface-low border border-outline-variant rounded"
                    >
                      <button
                        type="button"
                        aria-pressed={value.tagMatchMode === 'any'}
                        onClick={() =>
                          onChange({ ...value, tagMatchMode: 'any' })
                        }
                        className={`px-2 py-0.5 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                          value.tagMatchMode === 'any'
                            ? 'bg-surface-lowest text-on-surface shadow-sm'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        Match Any
                      </button>
                      <button
                        type="button"
                        aria-pressed={value.tagMatchMode === 'all'}
                        onClick={() =>
                          onChange({ ...value, tagMatchMode: 'all' })
                        }
                        className={`px-2 py-0.5 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                          value.tagMatchMode === 'all'
                            ? 'bg-surface-lowest text-on-surface shadow-sm'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        Match All
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Active Filter Readout & Reset */}
      {activeCount > 0 && (
        <div className="pt-2.5 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-on-surface-variant">
            <span className="font-mono tabular-nums text-on-surface font-semibold">
              {totalFiltered} of {models.length} models
            </span>
            {value.categories.length > 0 && (
              <span>
                · Categories:{' '}
                <span className="text-on-surface font-medium">
                  {value.categories.join(', ')}
                </span>
              </span>
            )}
            {value.tags.length > 0 && (
              <span>
                · Tags ({value.tagMatchMode === 'all' ? 'All' : 'Any'}):{' '}
                <span className="font-mono text-on-surface">
                  {value.tags.map((t) => `#${t}`).join(' ')}
                </span>
              </span>
            )}
            {value.outputTypes.length > 0 && (
              <span>
                · Output:{' '}
                <span className="text-on-surface font-medium">
                  {value.outputTypes.join(', ')}
                </span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={clearAll}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-xs font-semibold text-on-surface whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Clear filters</span>
          </button>
        </div>
      )}
    </section>
  );
}
