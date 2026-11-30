'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Search,
  Home,
  LayoutDashboard,
  PlusSquare,
  FolderOpen,
  Settings,
  Play,
  Save,
  Sparkles,
  Sun,
  Moon,
  Download,
  LogIn,
  LogOut,
  CornerDownLeft,
  X,
} from 'lucide-react';
import { useWorkspace } from './workspace-provider';
import { buildLibraryExportPayload } from '@/lib/library-transfer';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  modKeyLabel: string;
  activeSaveLabel?: string;
  activeTriggerLabel?: string;
  onRunActiveSave?: () => void;
  onRunActiveTrigger?: () => void;
  onShowToast: (message: string) => void;
}

interface PaletteItem {
  id: string;
  group: 'Current Screen' | 'Navigation' | 'Mini-Models' | 'Workspace';
  title: string;
  subtitle: string;
  keywords: string;
  shortcut?: string;
  isCurrent?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  modKeyLabel,
  activeSaveLabel,
  activeTriggerLabel,
  onRunActiveSave,
  onRunActiveTrigger,
  onShowToast,
}: CommandPaletteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { models, theme, setTheme, user, signInWithGoogle, signOutUser } =
    useWorkspace();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setQuery('');
      setSelectedIndex(0);
      inputRef.current?.focus();
    });
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];

    if (user && onRunActiveTrigger) {
      items.push({
        id: 'action-trigger',
        group: 'Current Screen',
        title: activeTriggerLabel || 'Generate / Execute Model',
        subtitle: 'Trigger the primary model action on this screen',
        keywords: 'run generate execute trigger submit prompt',
        shortcut: `${modKeyLabel}↵`,
        icon: Sparkles,
        onSelect: () => {
          onClose();
          onRunActiveTrigger();
        },
      });
    }

    if (user && onRunActiveSave) {
      items.push({
        id: 'action-save',
        group: 'Current Screen',
        title: activeSaveLabel || 'Save Current Model',
        subtitle: 'Persist the active model schema to your library',
        keywords: 'save store persist model schema',
        shortcut: `${modKeyLabel}S`,
        icon: Save,
        onSelect: () => {
          onClose();
          onRunActiveSave();
        },
      });
    }

    const navRoutes = user
      ? [
          {
            id: 'nav-dashboard',
            href: '/dashboard',
            title: 'Dashboard',
            subtitle: 'Workspace overview, metrics, and quick model generator',
            keywords: 'dashboard home overview metrics workspace',
            icon: LayoutDashboard,
          },
          {
            id: 'nav-create',
            href: '/create',
            title: 'Create Mini-Model',
            subtitle: 'Describe a tool in plain English with Meta-AI Architect',
            keywords: 'create new build architect prompt generator',
            icon: PlusSquare,
          },
          {
            id: 'nav-library',
            href: '/library',
            title: 'My Models (Library)',
            subtitle: 'Search, filter, configure, export, and restore saved models',
            keywords: 'library models saved collection export import backup',
            icon: FolderOpen,
          },
          {
            id: 'nav-settings',
            href: '/settings',
            title: 'Settings',
            subtitle: 'Theme, Google account sync, and workspace data',
            keywords: 'settings preferences theme dark light account profile',
            icon: Settings,
          },
          {
            id: 'nav-home',
            href: '/',
            title: 'Landing Page',
            subtitle: 'QuiMo overview and example generated mini-models',
            keywords: 'landing start intro welcome',
            icon: Home,
          },
        ]
      : [
          {
            id: 'nav-home',
            href: '/',
            title: 'Landing Page',
            subtitle: 'QuiMo overview and account access',
            keywords: 'landing start intro welcome',
            icon: Home,
          },
        ];

    for (const route of navRoutes) {
      items.push({
        id: route.id,
        group: 'Navigation',
        title: route.title,
        subtitle: route.subtitle,
        keywords: route.keywords,
        isCurrent: pathname === route.href,
        icon: route.icon,
        onSelect: () => {
          onClose();
          router.push(route.href);
        },
      });
    }

    if (user) {
      const sortedModels = [...models].sort((a, b) => {
        const ta = new Date(a.lastUsedAt || a.createdAt).getTime();
        const tb = new Date(b.lastUsedAt || b.createdAt).getTime();
        return tb - ta;
      });

      for (const model of sortedModels) {
        const outputLabel =
          model.outputType === 'structured'
            ? 'Structured'
            : model.outputType === 'image'
              ? 'Image'
              : 'Text';
        const tagsText = (model.tags || []).map((t) => `#${t}`).join(' ');
        items.push({
          id: `model-${model.id}`,
          group: 'Mini-Models',
          title: model.name,
          subtitle: `${model.category} · ${outputLabel} · ${model.runCount} runs${
            tagsText ? ` · ${tagsText}` : ''
          }`,
          keywords: `${model.name} ${model.category} ${model.capability} ${model.description} ${tagsText}`,
          isCurrent: pathname === `/model/${model.id}/run`,
          icon: Play,
          onSelect: () => {
            onClose();
            router.push(`/model/${model.id}/run`);
          },
        });
      }
    }

    items.push({
      id: 'workspace-theme',
      group: 'Workspace',
      title: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      subtitle: `Current theme: ${theme === 'dark' ? 'Dark' : 'Light'}`,
      keywords: 'theme appearance dark light mode toggle',
      icon: theme === 'dark' ? Sun : Moon,
      onSelect: () => {
        const next = theme === 'dark' ? 'light' : 'dark';
        setTheme(next);
        onClose();
        onShowToast(`Switched to ${next} mode.`);
      },
    });

    if (user && models.length > 0) {
      items.push({
        id: 'workspace-export',
        group: 'Workspace',
        title: 'Export Model Library JSON',
        subtitle: `Download all ${models.length} saved models as a backup file`,
        keywords: 'export backup download json library models',
        icon: Download,
        onSelect: () => {
          const envelope = buildLibraryExportPayload(models);
          const json = JSON.stringify(envelope, null, 2);
          const fileName = `quimo-library-${new Date().toISOString().slice(0, 10)}.json`;
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName;
          link.click();
          URL.revokeObjectURL(url);
          onClose();
          onShowToast(`Exported ${models.length} models to ${fileName}.`);
        },
      });
    }

    items.push({
      id: 'workspace-auth',
      group: 'Workspace',
      title: user ? 'Sign out of Google Account' : 'Sign in / Register with Google',
      subtitle: user
        ? `Signed in as ${user.email || user.displayName || 'Workspace User'}`
        : 'Authenticate with Google to unlock QuiMo workspace',
      keywords: 'auth login signin signout register google account firebase',
      icon: user ? LogOut : LogIn,
      onSelect: () => {
        onClose();
        if (user) {
          void signOutUser();
        } else {
          void signInWithGoogle();
        }
      },
    });

    return items;
  }, [
    onRunActiveTrigger,
    onRunActiveSave,
    activeTriggerLabel,
    activeSaveLabel,
    modKeyLabel,
    pathname,
    models,
    theme,
    user,
    onClose,
    router,
    setTheme,
    onShowToast,
    signInWithGoogle,
    signOutUser,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      let modelCount = 0;
      return allItems.filter((item) => {
        if (item.group === 'Mini-Models') {
          modelCount += 1;
          return modelCount <= 6;
        }
        return true;
      });
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    return allItems
      .filter((item) => {
        const haystack = `${item.title} ${item.subtitle} ${item.keywords}`.toLowerCase();
        return tokens.every((t) => haystack.includes(t));
      })
      .sort((a, b) => {
        const aTitle = a.title.toLowerCase();
        const bTitle = b.title.toLowerCase();
        const aStarts = aTitle.startsWith(q) ? 0 : aTitle.includes(q) ? 1 : 2;
        const bStarts = bTitle.startsWith(q) ? 0 : bTitle.includes(q) ? 1 : 2;
        return aStarts - bStarts;
      });
  }, [allItems, query]);

  const activeIndex = Math.min(
    selectedIndex,
    Math.max(0, filteredItems.length - 1)
  );

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-palette-idx="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if (filteredItems.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev + 1 >= filteredItems.length ? 0 : prev + 1
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev - 1 < 0 ? filteredItems.length - 1 : prev - 1
      );
    } else if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      filteredItems[activeIndex]?.onSelect();
    }
  };

  let lastGroup: string | null = null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 pb-6 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="w-full max-w-2xl bg-surface-lowest border border-outline-variant rounded-md shadow-2xl overflow-hidden flex flex-col">
        {/* Search Input Header */}
        <div className="px-4 py-3 border-b border-outline-variant flex items-center gap-3">
          <Search className="w-4 h-4 text-outline shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Jump to a page, launch a mini-model, or run an action..."
            aria-label="Search commands and mini-models"
            className="flex-1 bg-transparent text-sm text-on-surface placeholder:text-outline focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="w-7 h-7 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-low"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-0.5 rounded border border-outline-variant bg-surface-low font-mono text-[11px] text-outline hover:text-on-surface"
          >
            Esc
          </button>
        </div>

        {/* Results List */}
        <div
          ref={listRef}
          role="listbox"
          aria-label="Command results"
          className="max-h-[56vh] overflow-y-auto p-2 flex flex-col gap-0.5"
        >
          {filteredItems.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-on-surface-variant">
              No matching commands or mini-models for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const Icon = item.icon;
              const showGroupHeader = item.group !== lastGroup;
              lastGroup = item.group;
              const isSelected = idx === activeIndex;

              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div className="px-2.5 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-outline">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-palette-idx={idx}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => item.onSelect()}
                    className={`w-full text-left px-3 py-2.5 rounded flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-surface-container text-on-surface'
                        : 'text-on-surface hover:bg-surface-low'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isSelected ? 'text-primary' : 'text-on-surface-variant'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold truncate">
                            {item.title}
                          </span>
                          {item.isCurrent && (
                            <span className="text-[11px] font-mono text-primary">
                              · Current
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-on-surface-variant truncate">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.shortcut && (
                        <kbd className="px-1.5 py-0.5 rounded border border-outline-variant bg-surface-lowest font-mono text-[11px] text-on-surface-variant">
                          {item.shortcut}
                        </kbd>
                      )}
                      {isSelected && (
                        <CornerDownLeft
                          className="w-3.5 h-3.5 text-primary shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Shortcut Legend Footer */}
        <footer className="px-4 py-2.5 border-t border-outline-variant bg-surface-low flex flex-wrap items-center justify-between gap-3 text-[11px] text-outline">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded border border-outline-variant bg-surface-lowest font-mono text-on-surface-variant">
                ↑↓
              </kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded border border-outline-variant bg-surface-lowest font-mono text-on-surface-variant">
                ↵
              </kbd>
              <span>Select</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded border border-outline-variant bg-surface-lowest font-mono text-on-surface-variant">
                {modKeyLabel}S
              </kbd>
              <span>Save model</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded border border-outline-variant bg-surface-lowest font-mono text-on-surface-variant">
                {modKeyLabel}↵
              </kbd>
              <span>Generate / Run</span>
            </span>
          </div>
          <span className="font-mono tabular-nums">
            {filteredItems.length} {filteredItems.length === 1 ? 'result' : 'results'}
          </span>
        </footer>
      </div>
    </div>
  );
}
