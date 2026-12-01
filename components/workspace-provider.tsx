'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '@/lib/firebase';
import { SEED_MODELS, SEED_RUNS } from '@/lib/seed-models';
import type {
  MiniModel,
  ModelField,
  ModelRun,
  PosterOutputData,
  StructuredOutputData,
} from '@/lib/types';

const STORAGE_THEME_KEY = 'quimo.theme.v1';

export interface ImportModelsResult {
  added: number;
  updated: number;
  removed: number;
  total: number;
}

export interface ShareModelResult {
  shareId: string;
  path: string;
  isCloud: boolean;
}

interface WorkspaceContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  models: MiniModel[];
  runs: ModelRun[];
  theme: 'light' | 'dark';
  hydrated: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signInWithGoogleRedirect: () => Promise<void>;
  clearAuthError: () => void;
  signOutUser: () => Promise<void>;
  setTheme: (theme: 'light' | 'dark') => void;
  getModelById: (id: string) => MiniModel | undefined;
  getRunsForModel: (modelId: string) => ModelRun[];
  saveModel: (model: MiniModel) => MiniModel;
  updateModel: (id: string, updater: (prev: MiniModel) => MiniModel) => void;
  deleteModel: (id: string) => void;
  duplicateModel: (id: string) => MiniModel | null;
  importModels: (
    incomingModels: MiniModel[],
    mode: 'replace' | 'merge'
  ) => Promise<ImportModelsResult>;
  shareModel: (model: MiniModel) => Promise<ShareModelResult>;
  unshareModel: (shareId: string) => Promise<void>;
  recordRun: (run: ModelRun) => void;
  resetWorkspace: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return (cleaned || `item-${Date.now().toString(36)}`).slice(0, 128);
}

function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const host =
    typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Sign-in is blocked because "${host}" is not authorized in Firebase Authentication. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/popup-closed-by-user':
      return `Google sign-in popup closed before completing. If it vanished immediately, verify "${host}" is added to Firebase Authorized Domains and popups/cookies are allowed.`;
    case 'auth/popup-blocked':
      return `Your browser blocked the Google sign-in popup. Allow popups for "${host}" or try redirect sign-in.`;
    case 'auth/cancelled-popup-request':
      return 'Another sign-in window is already open. Please close it and try again.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is disabled for this Firebase project. Enable the Google provider in Firebase Console → Authentication → Sign-in method.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Google Sign-In. Check your connection and try again.';
    case 'auth/invalid-api-key':
    case 'auth/configuration-not-found':
      return 'Firebase Authentication configuration is invalid or missing for this project.';
    default:
      return err instanceof Error ? err.message : 'Google sign-in failed.';
  }
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function sanitizeInputsForFirestore(
  inputs: ModelRun['inputs']
): Record<string, string | number | boolean | string[]> {
  const clean: Record<string, string | number | boolean | string[]> = {};
  for (const [key, val] of Object.entries(inputs || {})) {
    if (val === undefined || val === null) continue;
    if (Array.isArray(val)) {
      clean[key] = val.map((item) =>
        Array.isArray(item) ? item.map(String).join(', ') : String(item ?? '')
      );
    } else if (typeof val === 'number') {
      clean[key] = Number.isFinite(val) ? val : 0;
    } else if (typeof val === 'boolean' || typeof val === 'string') {
      clean[key] = val;
    } else {
      clean[key] = String(val);
    }
  }
  return clean;
}

function serializeStructuredDataForFirestore(sd: StructuredOutputData) {
  const payload: Record<string, unknown> = {
    title: String(sd.title || 'Structured Output'),
    columns: (sd.columns || []).map((c) => String(c ?? '')),
    // Firestore forbids nested arrays (string[][]); encode each row as { cells: string[] }
    rows: (sd.rows || []).map((row) => ({
      cells: Array.isArray(row)
        ? row.map((cell) => String(cell ?? ''))
        : [String(row ?? '')],
    })),
  };
  if (sd.subtitle) payload.subtitle = String(sd.subtitle);
  if (sd.notes) payload.notes = String(sd.notes);
  return payload;
}

function deserializeStructuredDataFromFirestore(
  raw: unknown
): StructuredOutputData | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const sd = raw as Record<string, unknown>;
  const columns = Array.isArray(sd.columns)
    ? sd.columns.map((c) => String(c ?? ''))
    : [];
  const rawRows = Array.isArray(sd.rows) ? sd.rows : [];
  const rows: string[][] = rawRows.map((row) => {
    if (Array.isArray(row)) {
      return row.map((cell) => String(cell ?? ''));
    }
    if (row && typeof row === 'object') {
      const cells = (row as { cells?: unknown }).cells;
      if (Array.isArray(cells)) {
        return cells.map((cell) => String(cell ?? ''));
      }
    }
    return [];
  });

  return {
    title: String(sd.title || 'Structured Output'),
    ...(typeof sd.subtitle === 'string' && sd.subtitle
      ? { subtitle: sd.subtitle }
      : {}),
    columns,
    rows,
    ...(typeof sd.notes === 'string' && sd.notes ? { notes: sd.notes } : {}),
  };
}

function sanitizePosterDataForFirestore(pd: PosterOutputData) {
  return {
    title: String(pd.title || ''),
    subtitle: String(pd.subtitle || ''),
    dateOrMeta: String(pd.dateOrMeta || ''),
    tagline: String(pd.tagline || ''),
    layout: pd.layout,
    palette: {
      background: String(pd.palette?.background || '#FAF8FF'),
      surface: String(pd.palette?.surface || '#EAEDFF'),
      primary: String(pd.palette?.primary || '#004AC6'),
      accent: String(pd.palette?.accent || '#006780'),
      text: String(pd.palette?.text || '#131B2E'),
      mutedText: String(pd.palette?.mutedText || '#434655'),
    },
    shapes: (pd.shapes || []).map((s) => ({
      type: s.type,
      x: Number.isFinite(s.x) ? s.x : 50,
      y: Number.isFinite(s.y) ? s.y : 50,
      size: Number.isFinite(s.size) ? s.size : 30,
      color: String(s.color || '#004AC6'),
      opacity: Number.isFinite(s.opacity) ? s.opacity : 0.7,
      ...(typeof s.rotation === 'number' && Number.isFinite(s.rotation)
        ? { rotation: s.rotation }
        : {}),
    })),
  };
}

function sanitizeTags(tags?: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const cleaned = String(raw)
      .trim()
      .toLowerCase()
      .replace(/^#+/, '')
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9_-]+/g, '')
      .slice(0, 32);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
      if (result.length >= 8) break;
    }
  }
  return result;
}

function sanitizeModelField(field: ModelField, idx: number): ModelField {
  const cleanName =
    String(field.name || `field_${idx + 1}`)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '') || `field_${idx + 1}`;

  const clean: ModelField = {
    name: cleanName.slice(0, 64),
    label: String(field.label || cleanName).slice(0, 80),
    type: field.type || 'text',
    required: Boolean(field.required),
  };

  if (typeof field.placeholder === 'string') {
    clean.placeholder = field.placeholder.slice(0, 200);
  }

  if (field.defaultValue !== undefined && field.defaultValue !== null) {
    if (Array.isArray(field.defaultValue)) {
      clean.defaultValue = field.defaultValue.map((v) => String(v ?? ''));
    } else if (typeof field.defaultValue === 'number') {
      if (Number.isFinite(field.defaultValue)) {
        clean.defaultValue = field.defaultValue;
      }
    } else if (
      typeof field.defaultValue === 'boolean' ||
      typeof field.defaultValue === 'string'
    ) {
      clean.defaultValue = field.defaultValue;
    }
  }

  if (
    (clean.type === 'select' || clean.type === 'multiselect') &&
    Array.isArray(field.options)
  ) {
    const cleanOptions = field.options
      .map((o) => String(o ?? '').trim())
      .filter(Boolean);
    clean.options =
      cleanOptions.length > 0 ? cleanOptions : ['Option A', 'Option B', 'Option C'];
  }

  if (typeof field.min === 'number' && Number.isFinite(field.min)) {
    clean.min = field.min;
  }
  if (typeof field.max === 'number' && Number.isFinite(field.max)) {
    clean.max = field.max;
  }

  return clean;
}

function clampModelFields(model: MiniModel, ownerId: string) {
  const safeId = sanitizeId(model.id);
  const safeFields = (model.inputSchema?.fields || [])
    .slice(0, 12)
    .map((f, idx) => sanitizeModelField(f, idx));
  const safeOutputType: MiniModel['outputType'] =
    model.outputType === 'structured' ||
    model.outputType === 'image' ||
    model.outputType === 'text'
      ? model.outputType
      : 'text';
  return {
    id: safeId,
    ownerId,
    name: String(model.name || '').trim().slice(0, 120) || 'Untitled Model',
    description:
      String(model.description || '').trim().slice(0, 500) ||
      'Custom AI mini-model.',
    category:
      String(model.category || '').trim().slice(0, 60) || 'Productivity',
    capability:
      String(model.capability || '').trim().slice(0, 80) ||
      'custom_capability',
    ctaLabel:
      String(model.ctaLabel || '').trim().slice(0, 50) || 'Run Model',
    outputType: safeOutputType,
    tags: sanitizeTags(model.tags),
    systemPrompt:
      String(model.systemPrompt || '').trim().slice(0, 4000) ||
      'Follow user inputs accurately.',
    inputSchema: { fields: safeFields },
    isPreset: Boolean(model.isPreset),
  };
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [models, setModels] = useState<MiniModel[]>([]);
  const [runs, setRuns] = useState<ModelRun[]>([]);
  const [theme, setThemeState] = useState<'light' | 'dark'>('light');
  const [hydrated, setHydrated] = useState(false);

  const seededUidRef = useRef<string | null>(null);
  const signInInFlightRef = useRef(false);

  // Startup connection validation, redirect result completion & theme preference restoration
  useEffect(() => {
    void testConnection();
    void getRedirectResult(auth).catch((err) => {
      setAuthError(formatFirebaseAuthError(err));
    });
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const savedTheme = window.localStorage.getItem(STORAGE_THEME_KEY);
        if (savedTheme === 'dark' || savedTheme === 'light') {
          setThemeState(savedTheme);
          document.documentElement.classList.toggle('dark', savedTheme === 'dark');
        }
      } catch {
        // Ignore storage errors
      } finally {
        setHydrated(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const seedFirestoreForUser = useCallback(async (uid: string) => {
    const modelsColPath = `users/${uid}/models`;
    const modelsRef = collection(db, 'users', uid, 'models');
    let existingSnap;
    try {
      existingSnap = await getDocs(
        query(modelsRef, where('ownerId', '==', uid))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, modelsColPath);
    }

    if (!existingSnap.empty) return;

    const batch = writeBatch(db);
    for (const seed of SEED_MODELS) {
      const safe = clampModelFields(seed, uid);
      const docRef = doc(db, 'users', uid, 'models', safe.id);
      batch.set(docRef, {
        ...safe,
        runCount: 0,
        lastUsedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, modelsColPath);
    }

    // Seed starter sample runs atomically using writeBatch + getAfter invariant
    for (const seedRun of SEED_RUNS) {
      const safeRunId = sanitizeId(seedRun.id);
      const safeModelId = sanitizeId(seedRun.modelId);
      const runRef = doc(db, 'users', uid, 'runs', safeRunId);
      const parentRef = doc(db, 'users', uid, 'models', safeModelId);
      const runBatch = writeBatch(db);

      const payload: Record<string, unknown> = {
        id: safeRunId,
        ownerId: uid,
        modelId: safeModelId,
        inputs: sanitizeInputsForFirestore(seedRun.inputs),
        outputType: seedRun.outputType,
        durationMs: seedRun.durationMs,
        executedAt: serverTimestamp(),
      };
      if (seedRun.structuredData) {
        payload.structuredData = serializeStructuredDataForFirestore(
          seedRun.structuredData
        );
      }
      if (seedRun.textData) payload.textData = seedRun.textData.slice(0, 20000);
      if (seedRun.posterData) {
        payload.posterData = sanitizePosterDataForFirestore(seedRun.posterData);
      }

      runBatch.set(runRef, payload);
      runBatch.update(parentRef, {
        runCount: increment(1),
        lastUsedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await runBatch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.WRITE,
          `users/${uid}/runs/${safeRunId}`
        );
      }
    }
  }, []);

  const ensureUserProfile = useCallback(async (firebaseUser: User) => {
    const uid = sanitizeId(firebaseUser.uid);
    const userPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);

    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid,
          displayName: (firebaseUser.displayName || 'QuiMo Builder').slice(0, 100),
          email: (firebaseUser.email || 'user@quimo.ai').slice(0, 254),
          photoURL: (firebaseUser.photoURL || '').slice(0, 512),
          theme: document.documentElement.classList.contains('dark')
            ? 'dark'
            : 'light',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, userPath);
    }
  }, []);

  // Firebase Auth listener + Firestore realtime subscriptions
  useEffect(() => {
    let unsubUser: (() => void) | null = null;
    let unsubModels: (() => void) | null = null;
    let unsubRuns: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      if (unsubUser) {
        unsubUser();
        unsubUser = null;
      }
      if (unsubModels) {
        unsubModels();
        unsubModels = null;
      }
      if (unsubRuns) {
        unsubRuns();
        unsubRuns = null;
      }

      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        seededUidRef.current = null;
        setModels([]);
        setRuns([]);
        return;
      }

      const uid = sanitizeId(nextUser.uid);

      try {
        await ensureUserProfile(nextUser);
        if (seededUidRef.current !== uid) {
          seededUidRef.current = uid;
          await seedFirestoreForUser(uid);
        }
      } catch (err) {
        console.error('Failed to initialize user workspace:', err);
      }

      // 1. User profile & theme listener
      unsubUser = onSnapshot(
        doc(db, 'users', uid),
        (snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.data();
            if (data.theme === 'dark' || data.theme === 'light') {
              setThemeState(data.theme);
              document.documentElement.classList.toggle(
                'dark',
                data.theme === 'dark'
              );
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
      );

      // 2. User models listener (explicit ownerId query filter)
      unsubModels = onSnapshot(
        query(
          collection(db, 'users', uid, 'models'),
          where('ownerId', '==', uid)
        ),
        (snapshot) => {
          const loaded: MiniModel[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              name: String(data.name || ''),
              description: String(data.description || ''),
              category: String(data.category || 'Productivity'),
              capability: String(data.capability || 'custom_capability'),
              ctaLabel: String(data.ctaLabel || 'Run Model'),
              outputType: data.outputType as MiniModel['outputType'],
              tags: sanitizeTags(data.tags),
              systemPrompt: String(data.systemPrompt || ''),
              inputSchema: data.inputSchema as MiniModel['inputSchema'],
              createdAt: toIsoString(data.createdAt),
              lastUsedAt: data.lastUsedAt ? toIsoString(data.lastUsedAt) : null,
              runCount: typeof data.runCount === 'number' ? data.runCount : 0,
              isPreset: Boolean(data.isPreset),
            };
          });
          setModels(loaded);
        },
        (err) =>
          handleFirestoreError(
            err,
            OperationType.LIST,
            `users/${uid}/models`
          )
      );

      // 3. User runs listener (explicit ownerId query filter)
      unsubRuns = onSnapshot(
        query(
          collection(db, 'users', uid, 'runs'),
          where('ownerId', '==', uid)
        ),
        (snapshot) => {
          const loadedRuns: ModelRun[] = snapshot.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id || d.id),
                modelId: String(data.modelId || ''),
                inputs: (data.inputs || {}) as ModelRun['inputs'],
                outputType: data.outputType as ModelRun['outputType'],
                structuredData: deserializeStructuredDataFromFirestore(
                  data.structuredData
                ),
                textData:
                  typeof data.textData === 'string' ? data.textData : undefined,
                posterData: data.posterData as ModelRun['posterData'],
                executedAt: toIsoString(data.executedAt),
                durationMs:
                  typeof data.durationMs === 'number' ? data.durationMs : 0,
              };
            })
            .sort(
              (a, b) =>
                new Date(b.executedAt).getTime() -
                new Date(a.executedAt).getTime()
            );
          setRuns(loadedRuns);
        },
        (err) =>
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/runs`)
      );
    });

    return () => {
      unsubAuth();
      if (unsubUser) unsubUser();
      if (unsubModels) unsubModels();
      if (unsubRuns) unsubRuns();
    };
  }, [ensureUserProfile, seedFirestoreForUser]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    if (signInInFlightRef.current) return null;
    signInInFlightRef.current = true;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
      return null;
    } finally {
      signInInFlightRef.current = false;
      setAuthBusy(false);
    }
  }, []);

  const signInWithGoogleRedirect = useCallback(async (): Promise<void> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setModels([]);
      setRuns([]);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const setTheme = useCallback(
    (nextTheme: 'light' | 'dark') => {
      setThemeState(nextTheme);
      document.documentElement.classList.toggle('dark', nextTheme === 'dark');
      try {
        window.localStorage.setItem(STORAGE_THEME_KEY, nextTheme);
      } catch {
        // Ignore
      }
      if (user) {
        const uid = sanitizeId(user.uid);
        void updateDoc(doc(db, 'users', uid), {
          theme: nextTheme,
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`)
        );
      }
    },
    [user]
  );

  const getModelById = useCallback(
    (id: string) => models.find((m) => m.id === id),
    [models]
  );

  const getRunsForModel = useCallback(
    (modelId: string) =>
      runs
        .filter((r) => r.modelId === modelId)
        .sort(
          (a, b) =>
            new Date(b.executedAt).getTime() - new Date(a.executedAt).getTime()
        ),
    [runs]
  );

  const saveModel = useCallback(
    (model: MiniModel) => {
      const safeId = sanitizeId(model.id);
      const normalized: MiniModel = {
        ...model,
        id: safeId,
        tags: sanitizeTags(model.tags),
      };

      if (!user) return normalized;

      const uid = sanitizeId(user.uid);
      const safe = clampModelFields(normalized, uid);
      const docRef = doc(db, 'users', uid, 'models', safe.id);
      const path = `users/${uid}/models/${safe.id}`;

      const exists = models.some((m) => m.id === safe.id);
      if (exists) {
        void updateDoc(docRef, {
          name: safe.name,
          description: safe.description,
          category: safe.category,
          capability: safe.capability,
          ctaLabel: safe.ctaLabel,
          outputType: safe.outputType,
          tags: safe.tags,
          systemPrompt: safe.systemPrompt,
          inputSchema: safe.inputSchema,
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, path)
        );
      } else {
        void setDoc(docRef, {
          ...safe,
          runCount: 0,
          lastUsedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, path)
        );
      }

      setModels((prev) => {
        const alreadyExists = prev.some((m) => m.id === normalized.id);
        return alreadyExists
          ? prev.map((m) => (m.id === normalized.id ? normalized : m))
          : [normalized, ...prev];
      });
      return normalized;
    },
    [user, models]
  );

  const updateModel = useCallback(
    (id: string, updater: (prev: MiniModel) => MiniModel) => {
      if (!user) return;
      const current = models.find((m) => m.id === id);
      if (!current) return;
      const rawUpdated = updater(current);
      const updated: MiniModel = {
        ...rawUpdated,
        tags: sanitizeTags(rawUpdated.tags),
      };

      const uid = sanitizeId(user.uid);
      const safe = clampModelFields(updated, uid);
      const path = `users/${uid}/models/${safe.id}`;
      void updateDoc(doc(db, 'users', uid, 'models', safe.id), {
        name: safe.name,
        description: safe.description,
        category: safe.category,
        capability: safe.capability,
        ctaLabel: safe.ctaLabel,
        outputType: safe.outputType,
        tags: safe.tags,
        systemPrompt: safe.systemPrompt,
        inputSchema: safe.inputSchema,
        updatedAt: serverTimestamp(),
      }).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, path)
      );

      setModels((prev) => prev.map((m) => (m.id === id ? updated : m)));
    },
    [user, models]
  );

  const deleteModel = useCallback(
    (id: string) => {
      if (!user) return;
      const uid = sanitizeId(user.uid);
      const safeId = sanitizeId(id);
      const modelPath = `users/${uid}/models/${safeId}`;
      void deleteDoc(doc(db, 'users', uid, 'models', safeId)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, modelPath)
      );

      const relatedRuns = runs.filter((r) => r.modelId === id);
      for (const r of relatedRuns) {
        const safeRunId = sanitizeId(r.id);
        void deleteDoc(doc(db, 'users', uid, 'runs', safeRunId)).catch(
          (err) =>
            handleFirestoreError(
              err,
              OperationType.DELETE,
              `users/${uid}/runs/${safeRunId}`
            )
        );
      }

      setModels((prev) => prev.filter((m) => m.id !== id));
      setRuns((prev) => prev.filter((r) => r.modelId !== id));
    },
    [user, runs]
  );

  const duplicateModel = useCallback(
    (id: string): MiniModel | null => {
      const source = models.find((m) => m.id === id);
      if (!source) return null;
      const copy: MiniModel = {
        ...source,
        id: sanitizeId(`${source.id}-copy-${Date.now().toString(36).slice(-4)}`),
        name: `${source.name} (Copy)`.slice(0, 120),
        createdAt: new Date().toISOString(),
        lastUsedAt: null,
        runCount: 0,
        isPreset: false,
      };
      return saveModel(copy);
    },
    [models, saveModel]
  );

  const recordRun = useCallback(
    (run: ModelRun) => {
      if (!user) return;
      const safeRunId = sanitizeId(run.id);
      const safeModelId = sanitizeId(run.modelId);

      const uid = sanitizeId(user.uid);
      const runRef = doc(db, 'users', uid, 'runs', safeRunId);
      const modelRef = doc(db, 'users', uid, 'models', safeModelId);
      const batch = writeBatch(db);

      const payload: Record<string, unknown> = {
        id: safeRunId,
        ownerId: uid,
        modelId: safeModelId,
        inputs: sanitizeInputsForFirestore(run.inputs),
        outputType: run.outputType,
        durationMs: Math.min(300000, Math.max(0, Math.round(run.durationMs))),
        executedAt: serverTimestamp(),
      };
      if (run.structuredData) {
        payload.structuredData = serializeStructuredDataForFirestore(
          run.structuredData
        );
      }
      if (run.textData) payload.textData = run.textData.slice(0, 20000);
      if (run.posterData) {
        payload.posterData = sanitizePosterDataForFirestore(run.posterData);
      }

      batch.set(runRef, payload);
      batch.update(modelRef, {
        runCount: increment(1),
        lastUsedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      void batch
        .commit()
        .catch((err) =>
          handleFirestoreError(
            err,
            OperationType.WRITE,
            `users/${uid}/runs/${safeRunId}`
          )
        );

      setRuns((prev) => [run, ...prev].slice(0, 60));
      setModels((prev) =>
        prev.map((m) =>
          m.id === run.modelId
            ? {
                ...m,
                lastUsedAt: run.executedAt,
                runCount: m.runCount + 1,
              }
            : m
        )
      );
    },
    [user]
  );

  const importModels = useCallback(
    async (
      incomingModels: MiniModel[],
      mode: 'replace' | 'merge'
    ): Promise<ImportModelsResult> => {
      if (!user) {
        throw new Error('Authentication required to import models.');
      }

      const deduped = new Map<string, MiniModel>();
      for (const raw of incomingModels) {
        const safeId = sanitizeId(raw.id || raw.name || 'model');
        const safeFields = (raw.inputSchema?.fields || [])
          .slice(0, 12)
          .map((f, idx) => sanitizeModelField(f, idx));
        if (safeFields.length === 0) continue;

        const safeOutputType: MiniModel['outputType'] =
          raw.outputType === 'structured' ||
          raw.outputType === 'image' ||
          raw.outputType === 'text'
            ? raw.outputType
            : 'text';

        deduped.set(safeId, {
          ...raw,
          id: safeId,
          name: String(raw.name || '').trim().slice(0, 120) || 'Untitled Model',
          description:
            String(raw.description || '').trim().slice(0, 500) ||
            'Custom AI mini-model.',
          category:
            String(raw.category || '').trim().slice(0, 60) || 'Productivity',
          capability:
            String(raw.capability || '').trim().slice(0, 80) ||
            'custom_capability',
          ctaLabel:
            String(raw.ctaLabel || '').trim().slice(0, 50) || 'Run Model',
          outputType: safeOutputType,
          tags: sanitizeTags(raw.tags),
          systemPrompt:
            String(raw.systemPrompt || '').trim().slice(0, 4000) ||
            'Follow user inputs accurately.',
          inputSchema: { fields: safeFields },
          createdAt: raw.createdAt || new Date().toISOString(),
          lastUsedAt: raw.lastUsedAt ?? null,
          runCount:
            typeof raw.runCount === 'number' && raw.runCount >= 0
              ? Math.floor(raw.runCount)
              : 0,
          isPreset: Boolean(raw.isPreset),
        });
      }

      const normalizedList = Array.from(deduped.values());
      const incomingIds = new Set(deduped.keys());

      const uid = sanitizeId(user.uid);
      const modelsPath = `users/${uid}/models`;
      const runsPath = `users/${uid}/runs`;

      let existingModelsSnap;
      try {
        existingModelsSnap = await getDocs(
          query(collection(db, 'users', uid, 'models'), where('ownerId', '==', uid))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, modelsPath);
      }

      const existingIds = new Set(existingModelsSnap.docs.map((d) => d.id));

      type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
      const ops: BatchOp[] = [];
      let added = 0;
      let updated = 0;
      let removed = 0;

      for (const item of normalizedList) {
        const safe = clampModelFields(item, uid);
        const docRef = doc(db, 'users', uid, 'models', safe.id);
        if (existingIds.has(safe.id)) {
          updated += 1;
          ops.push((batch) =>
            batch.update(docRef, {
              name: safe.name,
              description: safe.description,
              category: safe.category,
              capability: safe.capability,
              ctaLabel: safe.ctaLabel,
              outputType: safe.outputType,
              tags: safe.tags,
              systemPrompt: safe.systemPrompt,
              inputSchema: safe.inputSchema,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          added += 1;
          ops.push((batch) =>
            batch.set(docRef, {
              ...safe,
              runCount: 0,
              lastUsedAt: null,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }
      }

      if (mode === 'replace') {
        for (const existingDoc of existingModelsSnap.docs) {
          if (!incomingIds.has(existingDoc.id)) {
            removed += 1;
            const delRef = doc(db, 'users', uid, 'models', existingDoc.id);
            ops.push((batch) => batch.delete(delRef));
          }
        }

        let existingRunsSnap;
        try {
          existingRunsSnap = await getDocs(
            query(collection(db, 'users', uid, 'runs'), where('ownerId', '==', uid))
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, runsPath);
        }

        for (const runDoc of existingRunsSnap.docs) {
          const modelId = String(runDoc.data().modelId || '');
          if (!incomingIds.has(modelId)) {
            const delRunRef = doc(db, 'users', uid, 'runs', runDoc.id);
            ops.push((batch) => batch.delete(delRunRef));
          }
        }
      }

      const CHUNK_SIZE = 400;
      for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        const chunk = ops.slice(i, i + CHUNK_SIZE);
        for (const apply of chunk) {
          apply(batch);
        }
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, modelsPath);
        }
      }

      return {
        added,
        updated,
        removed,
        total:
          mode === 'replace'
            ? normalizedList.length
            : existingIds.size + added,
      };
    },
    [user]
  );

  const shareModel = useCallback(
    async (model: MiniModel): Promise<ShareModelResult> => {
      if (!user) {
        throw new Error('Authentication required to share models.');
      }

      const uid = sanitizeId(user.uid);
      const clamped = clampModelFields(model, uid);
      const authorName =
        (user.displayName || 'QuiMo Builder').trim().slice(0, 100) ||
        'QuiMo Builder';

      let shareId = sanitizeId(`${clamped.id}-${uid.slice(0, 8)}`);
      let sharePath = `sharedModels/${shareId}`;
      let shareRef = doc(db, 'sharedModels', shareId);

      let existingSnap;
      try {
        existingSnap = await getDoc(shareRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, sharePath);
      }

      if (existingSnap.exists() && existingSnap.data().ownerId === uid) {
        try {
          await updateDoc(shareRef, {
            authorName,
            name: clamped.name,
            description: clamped.description,
            category: clamped.category,
            capability: clamped.capability,
            ctaLabel: clamped.ctaLabel,
            outputType: clamped.outputType,
            tags: clamped.tags,
            systemPrompt: clamped.systemPrompt,
            inputSchema: clamped.inputSchema,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, sharePath);
        }
        return {
          shareId,
          path: `/share/${shareId}`,
          isCloud: true,
        };
      }

      if (existingSnap.exists()) {
        shareId = sanitizeId(
          `${clamped.id.slice(0, 100)}-${uid.slice(0, 8)}-${Date.now().toString(36)}`
        );
        sharePath = `sharedModels/${shareId}`;
        shareRef = doc(db, 'sharedModels', shareId);
      }

      try {
        await setDoc(shareRef, {
          id: shareId,
          ownerId: uid,
          sourceModelId: clamped.id,
          authorName,
          name: clamped.name,
          description: clamped.description,
          category: clamped.category,
          capability: clamped.capability,
          ctaLabel: clamped.ctaLabel,
          outputType: clamped.outputType,
          tags: clamped.tags,
          systemPrompt: clamped.systemPrompt,
          inputSchema: clamped.inputSchema,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, sharePath);
      }

      return {
        shareId,
        path: `/share/${shareId}`,
        isCloud: true,
      };
    },
    [user]
  );

  const unshareModel = useCallback(
    async (shareId: string): Promise<void> => {
      if (!user) return;
      const safeShareId = sanitizeId(shareId);
      const sharePath = `sharedModels/${safeShareId}`;
      try {
        await deleteDoc(doc(db, 'sharedModels', safeShareId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, sharePath);
      }
    },
    [user]
  );

  const resetWorkspace = useCallback(() => {
    if (!user) return;
    const uid = sanitizeId(user.uid);
    void (async () => {
      const batch = writeBatch(db);
      for (const seed of SEED_MODELS) {
        const safe = clampModelFields(seed, uid);
        const docRef = doc(db, 'users', uid, 'models', safe.id);
        batch.set(docRef, {
          ...safe,
          runCount: 0,
          lastUsedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/models`);
      }
    })();
  }, [user]);

  return (
    <WorkspaceContext.Provider
      value={{
        user,
        authReady,
        authBusy,
        authError,
        models,
        runs,
        theme,
        hydrated,
        signInWithGoogle,
        signInWithGoogleRedirect,
        clearAuthError,
        signOutUser,
        setTheme,
        getModelById,
        getRunsForModel,
        saveModel,
        updateModel,
        deleteModel,
        duplicateModel,
        importModels,
        shareModel,
        unshareModel,
        recordRun,
        resetWorkspace,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
