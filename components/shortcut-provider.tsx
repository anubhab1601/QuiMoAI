'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { CheckCircle2 } from 'lucide-react';
import { CommandPalette } from './command-palette';

export interface ShortcutHandlers {
  onSave?: () => void;
  onTrigger?: () => void;
  onEscape?: () => void;
  saveLabel?: string;
  triggerLabel?: string;
  priority?: number;
  blocksBackground?: boolean;
  enabled?: boolean;
}

interface RegisteredScope {
  id: string;
  order: number;
  priority: number;
  blocksBackground: boolean;
  saveLabel?: string;
  triggerLabel?: string;
  handlersRef: React.MutableRefObject<ShortcutHandlers>;
}

interface ActiveCapabilities {
  saveLabel?: string;
  triggerLabel?: string;
  hasSave: boolean;
  hasTrigger: boolean;
}

interface ShortcutContextValue {
  paletteOpen: boolean;
  openPalette: () => void;
  closePalette: () => void;
  togglePalette: () => void;
  modKeyLabel: string;
  showShortcutToast: (message: string) => void;
  registerScope: (scope: Omit<RegisteredScope, 'order'>) => () => void;
  notifyScopeChanged: () => void;
}

const ShortcutContext = createContext<ShortcutContextValue | null>(null);

const emptySubscribe = () => () => {};

function getActiveScopes(scopesMap: Map<string, RegisteredScope>): RegisteredScope[] {
  const active = Array.from(scopesMap.values()).filter(
    (s) => s.handlersRef.current.enabled !== false
  );
  active.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.order - a.order;
  });

  if (active.length === 0) return [];
  const top = active[0];
  if (top.blocksBackground) {
    return active.filter((s) => s.priority === top.priority);
  }
  return active;
}

export function ShortcutProvider({ children }: { children: React.ReactNode }) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<ActiveCapabilities>({
    hasSave: false,
    hasTrigger: false,
  });

  const scopesRef = useRef<Map<string, RegisteredScope>>(new Map());
  const orderCounterRef = useRef(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const modKeyLabel = useSyncExternalStore(
    emptySubscribe,
    () =>
      /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)
        ? '⌘'
        : 'Ctrl+',
    () => '⌘'
  );

  const syncCapabilities = useCallback(() => {
    const allowed = getActiveScopes(scopesRef.current);
    const saveScope = allowed.find((s) => Boolean(s.handlersRef.current.onSave));
    const triggerScope = allowed.find((s) =>
      Boolean(s.handlersRef.current.onTrigger)
    );

    const next: ActiveCapabilities = {
      hasSave: Boolean(saveScope),
      saveLabel: saveScope?.handlersRef.current.saveLabel || saveScope?.saveLabel,
      hasTrigger: Boolean(triggerScope),
      triggerLabel:
        triggerScope?.handlersRef.current.triggerLabel ||
        triggerScope?.triggerLabel,
    };

    setCapabilities((prev) =>
      prev.hasSave === next.hasSave &&
      prev.hasTrigger === next.hasTrigger &&
      prev.saveLabel === next.saveLabel &&
      prev.triggerLabel === next.triggerLabel
        ? prev
        : next
    );
  }, []);

  const showShortcutToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  const openPalette = useCallback(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setPaletteOpen(true);
  }, []);

  const closePalette = useCallback(() => {
    setPaletteOpen(false);
    queueMicrotask(() => {
      previousFocusRef.current?.focus();
    });
  }, []);

  const togglePalette = useCallback(() => {
    setPaletteOpen((prev) => {
      if (!prev) {
        previousFocusRef.current = document.activeElement as HTMLElement | null;
        return true;
      }
      queueMicrotask(() => {
        previousFocusRef.current?.focus();
      });
      return false;
    });
  }, []);

  const registerScope = useCallback(
    (scope: Omit<RegisteredScope, 'order'>) => {
      orderCounterRef.current += 1;
      scopesRef.current.set(scope.id, {
        ...scope,
        order: orderCounterRef.current,
      });
      queueMicrotask(syncCapabilities);
      return () => {
        scopesRef.current.delete(scope.id);
        queueMicrotask(syncCapabilities);
      };
    },
    [syncCapabilities]
  );

  const notifyScopeChanged = useCallback(() => {
    queueMicrotask(syncCapabilities);
  }, [syncCapabilities]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const isMod = (e.metaKey || e.ctrlKey) && !e.altKey;
      const keyLower = e.key.toLowerCase();

      // 1. Cmd/Ctrl + K -> Command Palette toggle
      if (isMod && !e.shiftKey && keyLower === 'k') {
        e.preventDefault();
        togglePalette();
        return;
      }

      // When palette is open, palette owns Escape and blocks page shortcuts
      if (paletteOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closePalette();
        }
        return;
      }

      const allowed = getActiveScopes(scopesRef.current);

      // 2. Escape -> top active modal/dialog escape handler
      if (e.key === 'Escape' && !isMod && !e.shiftKey) {
        const escapeScope = allowed.find((s) =>
          Boolean(s.handlersRef.current.onEscape)
        );
        if (escapeScope?.handlersRef.current.onEscape) {
          e.preventDefault();
          escapeScope.handlersRef.current.onEscape();
        }
        return;
      }

      // 3. Cmd/Ctrl + S -> Save active model
      if (isMod && !e.shiftKey && keyLower === 's') {
        e.preventDefault();
        const saveScope = allowed.find((s) =>
          Boolean(s.handlersRef.current.onSave)
        );
        if (saveScope?.handlersRef.current.onSave) {
          saveScope.handlersRef.current.onSave();
        } else {
          showShortcutToast(
            'Nothing to save on this view. Open Create Model or Configure Schema.'
          );
        }
        return;
      }

      // 4. Cmd/Ctrl + Enter -> Trigger model generation or execution
      if (isMod && e.key === 'Enter') {
        const triggerScope = allowed.find((s) =>
          Boolean(s.handlersRef.current.onTrigger)
        );
        if (triggerScope?.handlersRef.current.onTrigger) {
          e.preventDefault();
          triggerScope.handlersRef.current.onTrigger();
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [paletteOpen, togglePalette, closePalette, showShortcutToast]);

  const handleRunActiveSave = useCallback(() => {
    const allowed = getActiveScopes(scopesRef.current);
    const saveScope = allowed.find((s) => Boolean(s.handlersRef.current.onSave));
    saveScope?.handlersRef.current.onSave?.();
  }, []);

  const handleRunActiveTrigger = useCallback(() => {
    const allowed = getActiveScopes(scopesRef.current);
    const triggerScope = allowed.find((s) =>
      Boolean(s.handlersRef.current.onTrigger)
    );
    triggerScope?.handlersRef.current.onTrigger?.();
  }, []);

  const value = useMemo<ShortcutContextValue>(
    () => ({
      paletteOpen,
      openPalette,
      closePalette,
      togglePalette,
      modKeyLabel,
      showShortcutToast,
      registerScope,
      notifyScopeChanged,
    }),
    [
      paletteOpen,
      openPalette,
      closePalette,
      togglePalette,
      modKeyLabel,
      showShortcutToast,
      registerScope,
      notifyScopeChanged,
    ]
  );

  return (
    <ShortcutContext.Provider value={value}>
      {children}

      <CommandPalette
        open={paletteOpen}
        onClose={closePalette}
        modKeyLabel={modKeyLabel}
        activeSaveLabel={capabilities.saveLabel}
        activeTriggerLabel={capabilities.triggerLabel}
        onRunActiveSave={capabilities.hasSave ? handleRunActiveSave : undefined}
        onRunActiveTrigger={
          capabilities.hasTrigger ? handleRunActiveTrigger : undefined
        }
        onShowToast={showShortcutToast}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-surface-lowest border border-outline-variant rounded-md shadow-lg px-4 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-on-surface"
        >
          <CheckCircle2
            className="w-4 h-4 text-success shrink-0"
            aria-hidden="true"
          />
          <span>{toastMessage}</span>
        </div>
      )}
    </ShortcutContext.Provider>
  );
}

export function useShortcuts() {
  const ctx = useContext(ShortcutContext);
  if (!ctx) {
    throw new Error('useShortcuts must be used inside ShortcutProvider');
  }
  return ctx;
}

export function useRegisterShortcuts(handlers: ShortcutHandlers) {
  const ctx = useContext(ShortcutContext);
  const scopeId = useId();
  const handlersRef = useRef<ShortcutHandlers>(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  });

  const enabled = handlers.enabled !== false;
  const priority = handlers.priority ?? 0;
  const blocksBackground = Boolean(handlers.blocksBackground);
  const saveLabel = handlers.saveLabel;
  const triggerLabel = handlers.triggerLabel;

  useEffect(() => {
    if (!ctx || !enabled) return;
    return ctx.registerScope({
      id: scopeId,
      priority,
      blocksBackground,
      saveLabel,
      triggerLabel,
      handlersRef,
    });
  }, [ctx, scopeId, enabled, priority, blocksBackground, saveLabel, triggerLabel]);
}
