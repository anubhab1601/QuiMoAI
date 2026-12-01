'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Check,
  Copy,
  CopyPlus,
  Download,
  Globe,
  Link2,
  AlertCircle,
} from 'lucide-react';
import { doc, getDoc, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { STITCH_ASSETS, SEED_MODELS } from '@/lib/seed-models';
import { SafeImage } from '@/components/safe-image';
import { AuthGate } from '@/components/auth-gate';
import { useWorkspace } from '@/components/workspace-provider';
import { useShortcuts } from '@/components/shortcut-provider';
import { decodeSharedSchema, type SharedSchemaView } from '@/lib/share-codec';
import { buildLibraryExportPayload } from '@/lib/library-transfer';
import type { MiniModel } from '@/lib/types';

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function SharedSchemaContent() {
  const params = useParams<{ shareId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, authReady, saveModel, models } = useWorkspace();
  const { showShortcutToast } = useShortcuts();

  const shareId = params?.shareId || '';
  const encodedPayload = searchParams.get('d') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sharedView, setSharedView] = useState<SharedSchemaView | null>(null);
  const [viewMode, setViewMode] = useState<'fields' | 'json'>('fields');
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;

    async function loadSharedSchema() {
      setLoading(true);
      setError(null);

      if (encodedPayload) {
        const decoded = decodeSharedSchema(encodedPayload);
        if (!cancelled) {
          if (decoded) {
            setSharedView(decoded);
          } else {
            setError('This shared schema link is invalid or corrupted.');
          }
          setLoading(false);
        }
        return;
      }

      const cleanId = shareId.replace(/[^a-zA-Z0-9_-]+/g, '');
      if (!cleanId || cleanId === 'schema') {
        if (!cancelled) {
          setError('No shared schema identifier was provided.');
          setLoading(false);
        }
        return;
      }

      try {
        const snap = await getDoc(doc(db, 'sharedModels', cleanId));
        if (cancelled) return;

        if (snap.exists()) {
          const data = snap.data();
          const model: MiniModel = {
            id: String(data.sourceModelId || cleanId),
            name: String(data.name || 'Shared Mini-Model'),
            description: String(data.description || ''),
            category: String(data.category || 'Productivity'),
            capability: String(data.capability || 'custom_capability'),
            ctaLabel: String(data.ctaLabel || 'Run Model'),
            outputType: data.outputType as MiniModel['outputType'],
            tags: Array.isArray(data.tags)
              ? data.tags.map((t) => String(t))
              : [],
            systemPrompt: String(data.systemPrompt || ''),
            inputSchema: data.inputSchema as MiniModel['inputSchema'],
            createdAt: toIso(data.createdAt),
            lastUsedAt: null,
            runCount: 0,
            isPreset: false,
          };

          setSharedView({
            shareId: cleanId,
            authorName: String(data.authorName || 'QuiMo Builder'),
            sourceModelId: String(data.sourceModelId || cleanId),
            sharedAt: toIso(data.updatedAt || data.createdAt),
            model,
            isCloud: true,
          });
          setLoading(false);
          return;
        }

        // Fallback for built-in starter preset slugs
        const presetMatch = SEED_MODELS.find((m) => m.id === cleanId);
        if (presetMatch) {
          setSharedView({
            shareId: cleanId,
            authorName: 'QuiMo Starter Library',
            sourceModelId: presetMatch.id,
            sharedAt: presetMatch.createdAt,
            model: presetMatch,
            isCloud: false,
          });
          setLoading(false);
          return;
        }

        setError('This shared model link was not found or has been revoked.');
      } catch {
        if (!cancelled) {
          setError('Unable to load shared model schema right now.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadSharedSchema();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, shareId, encodedPayload]);

  const jsonPreview = useMemo(() => {
    if (!sharedView) return '';
    const m = sharedView.model;
    return JSON.stringify(
      {
        name: m.name,
        description: m.description,
        category: m.category,
        capability: m.capability,
        ctaLabel: m.ctaLabel,
        tags: m.tags || [],
        outputType: m.outputType,
        inputSchema: m.inputSchema,
        systemPrompt: m.systemPrompt,
      },
      null,
      2
    );
  }, [sharedView]);

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyJson = async () => {
    if (!jsonPreview) return;
    await navigator.clipboard.writeText(jsonPreview);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleDownloadJson = () => {
    if (!sharedView) return;
    const payload = buildLibraryExportPayload([sharedView.model]);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sharedView.model.id}-schema.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCloneToLibrary = () => {
    if (!sharedView) return;
    const base = sharedView.model;
    const exists = models.some((m) => m.id === base.id);
    const clonedId = exists
      ? `${base.id}-shared-${Date.now().toString(36).slice(-4)}`
      : base.id;

    const saved = saveModel({
      ...base,
      id: clonedId,
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
      runCount: 0,
      isPreset: false,
    });
    showShortcutToast(`Cloned "${saved.name}" to your library.`);
    router.push(`/model/${saved.id}/run`);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-surface p-8 max-w-5xl mx-auto">
        <div className="h-64 rounded-md bg-surface-lowest border border-outline-variant animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        title="Sign in or Register to View Shared Model"
        subtitle="Sign in or create an account with Google to inspect, clone, and run shared QuiMo schemas."
      />
    );
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body antialiased flex flex-col">
      {/* Public Header — 3-Zone Contract */}
      <header className="sticky top-0 z-30 bg-surface-lowest/95 backdrop-blur border-b border-outline-variant">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-[72px] flex items-center justify-between gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            <SafeImage
              src={STITCH_ASSETS.logo}
              alt="QuiMo"
              width={176}
              height={96}
              priority
              className="h-12 w-auto object-contain rounded-sm dark:bg-white dark:px-1.5 dark:py-0.5"
              fallbackLabel="QuiMo"
              fallbackClassName="h-12 px-3 rounded-sm text-lg"
            />
          </Link>

          <nav
            aria-label="Public schema navigation"
            className="hidden sm:flex items-center gap-6 text-sm font-semibold text-on-surface-variant"
          >
            <Link href="/" className="hover:text-on-surface whitespace-nowrap">
              Overview
            </Link>
            <Link
              href="/library"
              className="hover:text-on-surface whitespace-nowrap"
            >
              My Models
            </Link>
            <Link
              href="/create"
              className="hover:text-on-surface whitespace-nowrap"
            >
              Create Model
            </Link>
          </nav>

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[38px] rounded bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <span>Open Workspace</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-10">
        {loading ? (
          <div className="bg-surface-lowest border border-outline-variant rounded-md p-8 flex flex-col gap-4 animate-pulse">
            <div className="h-4 w-48 rounded bg-surface-container" />
            <div className="h-8 w-80 rounded bg-surface-container" />
            <div className="h-4 w-full max-w-lg rounded bg-surface-low" />
            <div className="h-40 w-full rounded bg-surface-low mt-4" />
          </div>
        ) : error || !sharedView ? (
          <div className="bg-surface-lowest border border-outline-variant rounded-md p-10 text-center flex flex-col items-center gap-4">
            <AlertCircle className="w-8 h-8 text-error" aria-hidden="true" />
            <h1 className="font-headline text-xl font-semibold text-on-surface">
              Shared Schema Unavailable
            </h1>
            <p className="text-sm text-on-surface-variant max-w-md">
              {error || 'Could not locate this shared mini-model schema.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
              <Link
                href="/dashboard"
                className="px-4 py-2 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-primary-container"
              >
                Open Workspace
              </Link>
              <Link
                href="/create"
                className="px-4 py-2 rounded border border-outline-variant bg-surface-low text-sm font-semibold text-on-surface hover:bg-surface-container"
              >
                Create New Model
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Shared Model Overview Card */}
            <section className="bg-surface-lowest border border-outline-variant rounded-md p-6 sm:p-8 flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-secondary font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-primary">
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Public Model Schema</span>
                  </span>
                  <span aria-hidden="true" className="text-outline">
                    ·
                  </span>
                  <span>{sharedView.model.category}</span>
                  <span aria-hidden="true" className="text-outline">
                    ·
                  </span>
                  <span>
                    {sharedView.model.outputType === 'structured'
                      ? 'Structured Output'
                      : sharedView.model.outputType === 'image'
                        ? 'Visual Poster Output'
                        : 'Text Output'}
                  </span>
                </div>
                <span className="font-mono text-outline">
                  Shared by {sharedView.authorName}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                  {sharedView.model.name}
                </h1>
                <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed max-w-3xl">
                  {sharedView.model.description}
                </p>
                {sharedView.model.tags && sharedView.model.tags.length > 0 && (
                  <p className="font-mono text-xs text-outline pt-1">
                    {sharedView.model.tags.map((t) => `#${t}`).join('  ')}
                  </p>
                )}
              </div>

              <div className="pt-4 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCloneToLibrary}
                    className="inline-flex items-center gap-2 px-5 py-2 min-h-[40px] rounded bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold whitespace-nowrap"
                  >
                    <CopyPlus className="w-4 h-4" aria-hidden="true" />
                    <span>Clone &amp; Run in Workspace</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-sm font-semibold text-on-surface whitespace-nowrap"
                  >
                    {copiedLink ? (
                      <Check
                        className="w-4 h-4 text-success"
                        aria-hidden="true"
                      />
                    ) : (
                      <Link2 className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-sm font-semibold text-on-surface whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Download JSON</span>
                  </button>
                </div>

                <div className="flex items-center gap-1 bg-surface-low p-1 rounded border border-outline-variant">
                  <button
                    type="button"
                    onClick={() => setViewMode('fields')}
                    className={`px-3 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                      viewMode === 'fields'
                        ? 'bg-surface-lowest text-on-surface shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    Schema Fields
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('json')}
                    className={`px-3 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                      viewMode === 'json'
                        ? 'bg-surface-lowest text-on-surface shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    Raw JSON
                  </button>
                </div>
              </div>
            </section>

            {/* Schema Definition Viewer */}
            {viewMode === 'fields' ? (
              <section className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-headline text-lg font-semibold text-on-surface tabular-nums">
                    Input Schema ({sharedView.model.inputSchema.fields.length}{' '}
                    {sharedView.model.inputSchema.fields.length === 1
                      ? 'Field'
                      : 'Fields'}
                    )
                  </h2>
                  <span className="font-mono text-xs text-outline">
                    capability: {sharedView.model.capability}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {sharedView.model.inputSchema.fields.map((field) => (
                    <div
                      key={field.name}
                      className="p-4 rounded bg-surface-low border border-outline-variant flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-on-surface">
                          {field.label}
                        </span>
                        <span className="text-xs font-mono text-outline">
                          {field.required ? 'Required' : 'Optional'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-secondary">
                        <span>key: {field.name}</span>
                        <span aria-hidden="true" className="text-outline">
                          ·
                        </span>
                        <span>type: {field.type}</span>
                      </div>
                      {field.placeholder && (
                        <p className="text-xs text-on-surface-variant">
                          Placeholder: {field.placeholder}
                        </p>
                      )}
                      {field.options && field.options.length > 0 && (
                        <p className="text-xs font-mono text-on-surface-variant">
                          Options: {field.options.join(', ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-outline-variant flex flex-col gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-outline">
                    System Execution Instructions
                  </h3>
                  <p className="p-4 rounded bg-surface-low border border-outline-variant text-sm text-on-surface-variant leading-relaxed whitespace-pre-wrap">
                    {sharedView.model.systemPrompt}
                  </p>
                </div>
              </section>
            ) : (
              <section className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-headline text-lg font-semibold text-on-surface">
                    Raw Schema JSON
                  </h2>
                  <button
                    type="button"
                    onClick={() => void handleCopyJson()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-xs font-semibold text-on-surface"
                  >
                    {copiedJson ? (
                      <Check
                        className="w-3.5 h-3.5 text-success"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                </div>
                <pre className="p-4 rounded bg-surface-low border border-outline-variant font-mono text-xs text-on-surface overflow-x-auto leading-relaxed">
                  {jsonPreview}
                </pre>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function SharedModelPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface p-8 max-w-5xl mx-auto">
          <div className="h-64 rounded-md bg-surface-lowest border border-outline-variant animate-pulse" />
        </div>
      }
    >
      <SharedSchemaContent />
    </Suspense>
  );
}
