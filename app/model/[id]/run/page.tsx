'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  SlidersHorizontal,
  Play,
  Loader2,
  History,
  Share2,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/workspace-shell';
import {
  useWorkspace,
  type ShareModelResult,
} from '@/components/workspace-provider';
import { useRegisterShortcuts, useShortcuts } from '@/components/shortcut-provider';
import { OutputRenderer } from '@/components/output-renderer';
import { ConfigureModelModal } from '@/components/configure-model-modal';
import { ShareModelModal } from '@/components/share-model-modal';
import { auth } from '@/lib/firebase';
import type { MiniModel, ModelField, ModelRun } from '@/lib/types';

function buildInitialInputs(
  fields: ModelField[]
): Record<string, string | number | boolean | string[]> {
  const out: Record<string, string | number | boolean | string[]> = {};
  for (const field of fields) {
    if (field.defaultValue !== undefined) {
      out[field.name] = field.defaultValue;
    } else if (field.type === 'multiselect') {
      out[field.name] = field.options ? field.options.slice(0, 2) : [];
    } else if (field.type === 'select') {
      out[field.name] = field.options?.[0] || '';
    } else if (field.type === 'number') {
      out[field.name] = field.min ?? 1;
    } else if (field.type === 'boolean') {
      out[field.name] = false;
    } else {
      out[field.name] = '';
    }
  }
  return out;
}

export default function ModelRuntimePage() {
  const params = useParams<{ id: string }>();
  const modelId = params?.id || '';

  const {
    getModelById,
    getRunsForModel,
    saveModel,
    updateModel,
    shareModel,
    unshareModel,
    recordRun,
    hydrated,
  } = useWorkspace();
  const { modKeyLabel, showShortcutToast } = useShortcuts();
  const formRef = useRef<HTMLFormElement | null>(null);

  const model = getModelById(modelId);
  const modelRuns = useMemo(
    () => (model ? getRunsForModel(model.id) : []),
    [model, getRunsForModel]
  );

  const [userInputs, setUserInputs] = useState<
    Record<string, string | number | boolean | string[]>
  >({});
  const [activeRun, setActiveRun] = useState<ModelRun | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfigure, setShowConfigure] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareDialog, setShareDialog] = useState<{
    result: ShareModelResult;
    url: string;
    copied: boolean;
  } | null>(null);

  const defaultInputs = useMemo(
    () => (model ? buildInitialInputs(model.inputSchema.fields) : {}),
    [model]
  );

  const inputs = useMemo(
    () => ({ ...defaultInputs, ...userInputs }),
    [defaultInputs, userInputs]
  );

  const displayedRun = activeRun ?? modelRuns[0] ?? null;

  const handleFieldValue = (
    name: string,
    val: string | number | boolean | string[]
  ) => {
    setUserInputs((prev) => ({ ...prev, [name]: val }));
  };

  const handleToggleMultiselect = (fieldName: string, option: string) => {
    setUserInputs((prev) => {
      const currentRaw = prev[fieldName] ?? defaultInputs[fieldName];
      const current = Array.isArray(currentRaw) ? (currentRaw as string[]) : [];
      const exists = current.includes(option);
      const next = exists
        ? current.filter((item) => item !== option)
        : [...current, option];
      return { ...prev, [fieldName]: next };
    });
  };

  const handleExecute = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!model) return;

    const currentUser = auth.currentUser;
    if (!currentUser) {
      setError('Please sign in or register to execute models.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ model, inputs }),
      });

      const rawText = await res.text();
      let data: {
        runId?: string;
        executedAt?: string;
        durationMs?: number;
        outputType?: MiniModel['outputType'];
        structuredData?: ModelRun['structuredData'];
        textData?: string;
        posterData?: ModelRun['posterData'];
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error('Server returned an invalid response. Please try again.');
      }

      if (!res.ok || !data.runId) {
        throw new Error(data.error || 'Model execution failed.');
      }

      const resolvedOutputType = data.outputType || model.outputType;
      const hasValidPayload =
        (resolvedOutputType === 'structured' &&
          Boolean(data.structuredData?.columns?.length) &&
          Boolean(data.structuredData?.rows?.length)) ||
        (resolvedOutputType === 'text' &&
          typeof data.textData === 'string' &&
          data.textData.trim().length > 0) ||
        (resolvedOutputType === 'image' && Boolean(data.posterData?.title));

      if (!hasValidPayload) {
        throw new Error('Model returned an empty output payload. Please retry.');
      }

      const newRun: ModelRun = {
        id: data.runId,
        modelId: model.id,
        inputs: { ...inputs },
        outputType: resolvedOutputType,
        structuredData: data.structuredData,
        textData: data.textData,
        posterData: data.posterData,
        executedAt: data.executedAt || new Date().toISOString(),
        durationMs: data.durationMs || 500,
      };

      recordRun(newRun);
      setActiveRun(newRun);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to execute mini-model.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleShareModel = async () => {
    if (!model || sharing) return;
    setSharing(true);
    try {
      const result = await shareModel(model);
      const url = `${window.location.origin}${result.path}`;
      let copied = false;
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
        showShortcutToast('Public schema link copied to clipboard.');
      } catch {
        // Clipboard access may require explicit click inside Share modal
      }
      setShareDialog({ result, url, copied });
    } catch (err) {
      let message = 'Unable to generate public share link.';
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          message = parsed.error || err.message;
        } catch {
          message = err.message;
        }
      }
      setError(message);
    } finally {
      setSharing(false);
    }
  };

  useRegisterShortcuts({
    enabled: Boolean(model) && !showConfigure && !shareDialog,
    saveLabel: model ? `Save "${model.name}"` : 'Save Model',
    triggerLabel: model?.ctaLabel || 'Run Model',
    onSave: () => {
      if (!model) return;
      saveModel(model);
      showShortcutToast(`Saved "${model.name}" to your library.`);
    },
    onTrigger: () => {
      if (!model || loading) return;
      if (formRef.current) {
        formRef.current.requestSubmit();
      } else {
        void handleExecute();
      }
    },
  });

  if (hydrated && !model) {
    return (
      <WorkspaceShell title="Model Not Found" activeNav="library">
        <div className="bg-surface-lowest border border-outline-variant rounded-md p-8 text-center flex flex-col items-center gap-4">
          <h2 className="font-headline text-xl font-semibold text-on-surface">
            Mini-Model Not Found
          </h2>
          <p className="text-sm text-on-surface-variant max-w-md">
            This model may have been deleted or the URL is invalid. Return to
            your model library or create a new one.
          </p>
          <div className="flex items-center gap-3">
            <Link
              href="/library"
              className="px-4 py-2 rounded border border-outline-variant bg-surface-lowest text-sm font-semibold text-on-surface hover:bg-surface-low"
            >
              Back to My Models
            </Link>
            <Link
              href="/create"
              className="px-4 py-2 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-primary-container"
            >
              Create Model
            </Link>
          </div>
        </div>
      </WorkspaceShell>
    );
  }

  const outputLabel =
    model?.outputType === 'structured'
      ? 'Structured'
      : model?.outputType === 'image'
        ? 'Image'
        : 'Text';

  return (
    <WorkspaceShell
      title={model?.name || 'Model Runtime'}
      activeNav="library"
      headerLeft={
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/library"
            aria-label="Back to My Models"
            className="inline-flex items-center justify-center w-9 h-9 rounded text-on-surface-variant hover:bg-surface-low hover:text-on-surface shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="font-headline text-lg font-semibold text-on-surface truncate">
              {model?.name || 'Loading...'}
            </h1>
            {model && (
              <span className="text-xs font-semibold text-secondary whitespace-nowrap shrink-0">
                · {outputLabel}
              </span>
            )}
          </div>
        </div>
      }
      headerRight={
        model ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleShareModel()}
              disabled={sharing}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded bg-surface-lowest text-on-surface border border-outline-variant hover:bg-surface-low transition-colors duration-150 text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {sharing ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{sharing ? 'Sharing...' : 'Share'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowConfigure(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded bg-surface-lowest text-on-surface border border-outline-variant hover:bg-surface-low transition-colors duration-150 text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Configure Model</span>
            </button>
          </div>
        ) : null
      }
    >
      {model && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Dynamic Input Form */}
          <section className="lg:col-span-4 bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-lg font-semibold text-on-surface">
                Model Inputs
              </h2>
              <p className="text-sm text-on-surface-variant">
                Rendered dynamically from saved JSON schema.
              </p>
            </div>

            <form
              ref={formRef}
              onSubmit={handleExecute}
              className="flex flex-col gap-4"
            >
              {model.inputSchema.fields.map((field) => {
                const value = inputs[field.name];

                if (field.type === 'textarea') {
                  return (
                    <label
                      key={field.name}
                      className="flex flex-col gap-1.5"
                    >
                      <span className="text-xs font-semibold text-on-surface">
                        {field.label}{' '}
                        {field.required && (
                          <span className="text-primary">*</span>
                        )}
                      </span>
                      <textarea
                        rows={4}
                        required={field.required}
                        placeholder={field.placeholder}
                        value={String(value ?? '')}
                        onChange={(e) =>
                          handleFieldValue(field.name, e.target.value)
                        }
                        className="w-full px-3.5 py-2.5 rounded bg-surface-low border border-outline-variant text-sm text-on-surface focus:border-primary focus:outline-none"
                      />
                    </label>
                  );
                }

                if (field.type === 'multiselect') {
                  const selected = Array.isArray(value) ? value : [];
                  return (
                    <div key={field.name} className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-on-surface">
                        {field.label}{' '}
                        {field.required && (
                          <span className="text-primary">*</span>
                        )}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(field.options || []).map((option) => {
                          const active = selected.includes(option);
                          return (
                            <button
                              key={option}
                              type="button"
                              onClick={() =>
                                handleToggleMultiselect(field.name, option)
                              }
                              aria-pressed={active}
                              className={`px-3 py-1 rounded text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                                active
                                  ? 'bg-primary text-on-primary'
                                  : 'bg-surface-low border border-outline-variant text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {option}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                if (field.type === 'select') {
                  return (
                    <label
                      key={field.name}
                      className="flex flex-col gap-1.5"
                    >
                      <span className="text-xs font-semibold text-on-surface">
                        {field.label}{' '}
                        {field.required && (
                          <span className="text-primary">*</span>
                        )}
                      </span>
                      <select
                        required={field.required}
                        value={String(value ?? '')}
                        onChange={(e) =>
                          handleFieldValue(field.name, e.target.value)
                        }
                        className="w-full px-3.5 py-2 min-h-[40px] rounded bg-surface-low border border-outline-variant text-sm text-on-surface focus:border-primary focus:outline-none"
                      >
                        {(field.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                }

                if (field.type === 'number') {
                  return (
                    <label
                      key={field.name}
                      className="flex flex-col gap-1.5"
                    >
                      <span className="text-xs font-semibold text-on-surface">
                        {field.label}{' '}
                        {field.required && (
                          <span className="text-primary">*</span>
                        )}
                      </span>
                      <input
                        type="number"
                        required={field.required}
                        min={field.min ?? 1}
                        max={field.max ?? 100}
                        value={Number(value ?? field.min ?? 1)}
                        onChange={(e) =>
                          handleFieldValue(field.name, Number(e.target.value))
                        }
                        className="w-full px-3.5 py-2 min-h-[40px] rounded bg-surface-low border border-outline-variant text-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                      />
                    </label>
                  );
                }

                if (field.type === 'boolean') {
                  return (
                    <label
                      key={field.name}
                      className="flex items-center gap-2.5 py-1 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(value)}
                        onChange={(e) =>
                          handleFieldValue(field.name, e.target.checked)
                        }
                        className="rounded border-outline-variant"
                      />
                      <span className="text-xs font-semibold text-on-surface">
                        {field.label}
                      </span>
                    </label>
                  );
                }

                return (
                  <label key={field.name} className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-on-surface">
                      {field.label}{' '}
                      {field.required && (
                        <span className="text-primary">*</span>
                      )}
                    </span>
                    <input
                      type="text"
                      required={field.required}
                      placeholder={field.placeholder}
                      value={String(value ?? '')}
                      onChange={(e) =>
                        handleFieldValue(field.name, e.target.value)
                      }
                      className="w-full px-3.5 py-2 min-h-[40px] rounded bg-surface-low border border-outline-variant text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  </label>
                );
              })}

              <button
                type="submit"
                disabled={loading}
                aria-keyshortcuts="Meta+Enter Control+Enter"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded bg-primary text-on-primary hover:bg-primary-container disabled:opacity-70 transition-colors duration-150 text-sm font-semibold whitespace-nowrap"
              >
                {loading ? (
                  <>
                    <Loader2
                      className="w-4 h-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Running Model...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>{model.ctaLabel || 'Run Model'}</span>
                    <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-[11px] font-medium">
                      {modKeyLabel}↵
                    </kbd>
                  </>
                )}
              </button>
            </form>
          </section>

          {/* Right Column: Adaptive Output Renderer */}
          <section className="lg:col-span-8 flex flex-col gap-6">
            <div className="bg-surface-lowest border border-outline-variant rounded-md p-6">
              <OutputRenderer
                outputType={model.outputType}
                run={displayedRun}
                loading={loading}
                error={error}
                onRetry={() => handleExecute()}
              />
            </div>

            {/* Saved Run History */}
            {modelRuns.length > 1 && (
              <div className="bg-surface-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
                  <History className="w-4 h-4" aria-hidden="true" />
                  <span>Previous Runs ({modelRuns.length})</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {modelRuns.slice(0, 6).map((r) => {
                    const isSelected = displayedRun?.id === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setActiveRun(r);
                          setUserInputs(r.inputs);
                        }}
                        className={`px-3 py-1.5 rounded text-xs font-mono tabular-nums transition-colors duration-150 ${
                          isSelected
                            ? 'bg-surface-container text-primary border border-primary/40 font-semibold'
                            : 'bg-surface-low text-on-surface-variant border border-outline-variant hover:text-on-surface'
                        }`}
                      >
                        {new Date(r.executedAt).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {showConfigure && model && (
        <ConfigureModelModal
          model={model}
          onClose={() => setShowConfigure(false)}
          onSave={(updated) => {
            updateModel(updated.id, () => updated);
            setUserInputs(buildInitialInputs(updated.inputSchema.fields));
          }}
        />
      )}

      {shareDialog && model && (
        <ShareModelModal
          modelName={model.name}
          shareResult={shareDialog.result}
          shareUrl={shareDialog.url}
          initialCopied={shareDialog.copied}
          onClose={() => setShareDialog(null)}
          onRevoke={
            shareDialog.result.isCloud
              ? async (sid) => {
                  await unshareModel(sid);
                  showShortcutToast('Public share link revoked.');
                }
              : undefined
          }
        />
      )}
    </WorkspaceShell>
  );
}
