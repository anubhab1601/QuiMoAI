'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Sparkles,
  Play,
  SlidersHorizontal,
  Copy,
  Check,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/workspace-shell';
import { useWorkspace } from '@/components/workspace-provider';
import { SEED_MODELS } from '@/lib/seed-models';
import { ConfigureModelModal } from '@/components/configure-model-modal';
import type { MiniModel } from '@/lib/types';

const EXAMPLE_REQUESTS = [
  {
    label: 'Personal Chef',
    prompt:
      'I want a Personal Chef that turns my available ingredients, dietary preference, and meal type into a step-by-step recipe.',
  },
  {
    label: 'Poster Generator',
    prompt:
      'I want a Poster Generator that creates visual event posters from an event title, theme, color palette, and event details.',
  },
  {
    label: 'Action Item Extractor',
    prompt:
      'I want an Action Item Extractor that turns meeting transcripts and sprint window into a structured task table with owner, priority, and due date.',
  },
];

function CreateModelContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { saveModel } = useWorkspace();

  const initialPromptParam = searchParams.get('prompt');
  const shouldAutoRun = searchParams.get('autorun') === '1';

  const [requestText, setRequestText] = useState(
    initialPromptParam ||
      'I want a Class Timetable Planner that takes a list of subjects, working days, and periods per day, and outputs a balanced weekly class schedule.'
  );
  const [draftModel, setDraftModel] = useState<MiniModel>(SEED_MODELS[0]);
  const [viewMode, setViewMode] = useState<'fields' | 'json'>('fields');
  const [status, setStatus] = useState<'validated' | 'generating' | 'error'>(
    'validated'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [showConfigure, setShowConfigure] = useState(false);

  const autoRanRef = useRef(false);

  const handleGenerate = useCallback(async (promptToRun: string) => {
    const trimmed = promptToRun.trim();
    if (trimmed.length < 5) {
      setStatus('error');
      setErrorMessage(
        'Please describe the mini-model you want to build (at least 5 characters).'
      );
      return;
    }

    setStatus('generating');
    setErrorMessage(null);
    setSavedNotice(false);

    try {
      const res = await fetch('/api/architect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed }),
      });

      const data = (await res.json()) as {
        model?: MiniModel;
        error?: string;
      };

      if (!res.ok || !data.model) {
        throw new Error(
          data.error || 'Failed to generate mini-model schema.'
        );
      }

      setDraftModel(data.model);
      setStatus('validated');
    } catch (err) {
      setStatus('error');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to reach Meta-AI Architect.'
      );
    }
  }, []);

  useEffect(() => {
    if (shouldAutoRun && initialPromptParam && !autoRanRef.current) {
      autoRanRef.current = true;
      handleGenerate(initialPromptParam);
    }
  }, [shouldAutoRun, initialPromptParam, handleGenerate]);

  const handleSaveAndConfigure = () => {
    const saved = saveModel(draftModel);
    setDraftModel(saved);
    setSavedNotice(true);
    setShowConfigure(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleLaunchModel = () => {
    const saved = saveModel(draftModel);
    router.push(`/model/${saved.id}/run`);
  };

  const handleCopyJson = async () => {
    const formatted = JSON.stringify(
      {
        name: draftModel.name,
        category: draftModel.category,
        capability: draftModel.capability,
        tags: draftModel.tags || [],
        input_schema: draftModel.inputSchema,
        output: { type: draftModel.outputType },
      },
      null,
      2
    );
    await navigator.clipboard.writeText(formatted);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  };

  const jsonPreview = JSON.stringify(
    {
      name: draftModel.name,
      category: draftModel.category,
      capability: draftModel.capability,
      tags: draftModel.tags || [],
      input_schema: {
        fields: draftModel.inputSchema.fields.map((f) => ({
          name: f.name,
          label: f.label,
          type: f.type,
          required: f.required,
          ...(f.options ? { options: f.options } : {}),
        })),
      },
      output: { type: draftModel.outputType },
    },
    null,
    2
  );

  return (
    <WorkspaceShell title="Model Creation" activeNav="create">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Natural-Language Request & Meta-AI Architect */}
        <section className="lg:col-span-5 flex flex-col gap-6">
          <div className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-2xl font-semibold text-on-surface">
                Describe Your Mini-Model
              </h2>
              <p className="text-sm text-on-surface-variant">
                Meta-AI Architect converts your request into a validated JSON
                schema and execution capability.
              </p>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                Natural-Language Request
              </span>
              <textarea
                rows={5}
                value={requestText}
                onChange={(e) => setRequestText(e.target.value)}
                placeholder="Describe inputs, purpose, and expected output format..."
                className="w-full px-4 py-2.5 rounded bg-surface-low border border-outline-variant text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-outline mr-1">
                Examples:
              </span>
              {EXAMPLE_REQUESTS.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => setRequestText(ex.prompt)}
                  className="px-2.5 py-1 rounded bg-surface-low hover:bg-surface-container text-xs font-semibold text-on-surface transition-colors duration-150 whitespace-nowrap shrink-0"
                >
                  {ex.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={status === 'generating'}
              onClick={() => handleGenerate(requestText)}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded bg-primary text-on-primary hover:bg-primary-container disabled:opacity-70 transition-colors duration-150 text-sm font-semibold whitespace-nowrap"
            >
              {status === 'generating' ? (
                <>
                  <Loader2
                    className="w-4 h-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Architecting Schema...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>Generate Mini-Model</span>
                </>
              )}
            </button>
          </div>

          {/* Architect Validation Pipeline Status */}
          <div className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-on-surface">
                Meta-AI Architect
              </span>
              {status === 'validated' && (
                <span
                  role="status"
                  className="inline-flex items-center px-2.5 py-0.5 rounded bg-success text-on-success text-xs font-semibold whitespace-nowrap"
                >
                  Schema Validated
                </span>
              )}
              {status === 'generating' && (
                <span
                  role="status"
                  className="inline-flex items-center px-2.5 py-0.5 rounded bg-surface-container text-primary text-xs font-semibold whitespace-nowrap"
                >
                  Generating...
                </span>
              )}
              {status === 'error' && (
                <span
                  role="status"
                  className="inline-flex items-center px-2.5 py-0.5 rounded bg-error text-on-error text-xs font-semibold whitespace-nowrap"
                >
                  Validation Error
                </span>
              )}
            </div>

            {status === 'error' && errorMessage ? (
              <div className="flex items-start gap-2 text-sm text-error">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>{errorMessage}</p>
              </div>
            ) : (
              <p className="text-sm text-on-surface-variant">
                Mapped to approved capability{' '}
                <span className="font-mono text-xs text-on-surface">
                  {draftModel.capability}
                </span>{' '}
                via Gemma Free Tier (OpenRouter).
              </p>
            )}
          </div>
        </section>

        {/* Right Column: Generated Mini-Model Definition Preview */}
        <section className="lg:col-span-7 bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-6">
          <header className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-outline-variant">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-secondary">
                  {draftModel.category}
                </span>
                <span aria-hidden="true" className="text-outline">
                  ·
                </span>
                <span className="font-mono text-outline">
                  Output: {draftModel.outputType}
                </span>
              </div>
              <h2 className="font-headline text-2xl font-semibold text-on-surface">
                {draftModel.name}
              </h2>
              <p className="text-sm text-on-surface-variant">
                {draftModel.description}
              </p>
              {draftModel.tags && draftModel.tags.length > 0 && (
                <p className="font-mono text-xs text-outline pt-0.5">
                  {draftModel.tags.map((t) => `#${t}`).join('  ')}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1 bg-surface-low p-1 rounded border border-outline-variant shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('fields')}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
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
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                  viewMode === 'json'
                    ? 'bg-surface-lowest text-on-surface shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Raw JSON
              </button>
            </div>
          </header>

          {viewMode === 'fields' ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-on-surface-variant tabular-nums">
                  Generated Input Schema ({draftModel.inputSchema.fields.length}{' '}
                  Fields)
                </span>
                <span className="font-mono text-xs text-outline">
                  Dynamic Form Engine
                </span>
              </div>

              <div className="flex flex-col gap-2.5">
                {draftModel.inputSchema.fields.map((field) => (
                  <div
                    key={field.name}
                    className="p-4 rounded bg-surface-low border border-outline-variant flex items-center justify-between gap-4"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="text-sm font-semibold text-on-surface">
                          {field.label}
                        </span>
                        <span className="font-mono text-xs text-secondary">
                          {field.type}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-on-surface-variant truncate">
                        key: {field.name}
                        {field.options?.length
                          ? ` · options: ${field.options.join(', ')}`
                          : ''}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded bg-surface-lowest border border-outline-variant text-xs font-semibold text-on-surface whitespace-nowrap shrink-0">
                      {field.required ? 'Required' : 'Optional'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-on-surface-variant">
                  Validated Model Definition
                </span>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-outline-variant bg-surface-lowest hover:bg-surface-low text-xs font-semibold text-on-surface"
                >
                  {copiedJson ? (
                    <Check className="w-3.5 h-3.5 text-success" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="p-4 rounded bg-surface-low border border-outline-variant font-mono text-xs text-on-surface overflow-x-auto leading-relaxed">
                {jsonPreview}
              </pre>
            </div>
          )}

          <footer className="pt-4 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-success font-semibold">
              {savedNotice ? 'Model saved to your library.' : ''}
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSaveAndConfigure}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded bg-surface-lowest text-on-surface border border-outline-variant hover:bg-surface-low transition-colors duration-150 text-sm font-semibold whitespace-nowrap"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                <span>Save &amp; Configure</span>
              </button>
              <button
                type="button"
                onClick={handleLaunchModel}
                className="inline-flex items-center justify-center gap-2 px-5 py-2 min-h-[40px] rounded bg-primary text-on-primary hover:bg-primary-container transition-colors duration-150 text-sm font-semibold whitespace-nowrap"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Launch Model</span>
              </button>
            </div>
          </footer>
        </section>
      </div>

      {showConfigure && (
        <ConfigureModelModal
          model={draftModel}
          onClose={() => setShowConfigure(false)}
          onSave={(updated) => {
            saveModel(updated);
            setDraftModel(updated);
            setSavedNotice(true);
          }}
        />
      )}
    </WorkspaceShell>
  );
}

export default function CreateModelPage() {
  return (
    <Suspense
      fallback={
        <WorkspaceShell title="Model Creation" activeNav="create">
          <div className="h-64 rounded-md bg-surface-lowest border border-outline-variant animate-pulse" />
        </WorkspaceShell>
      }
    >
      <CreateModelContent />
    </Suspense>
  );
}
