'use client';

import React, { useState } from 'react';
import Markdown from 'react-markdown';
import {
  Copy,
  Check,
  Download,
  AlertCircle,
  RefreshCw,
  Play,
} from 'lucide-react';
import type { ModelRun, OutputType } from '@/lib/types';
import { PosterRenderer } from './poster-renderer';

interface OutputRendererProps {
  outputType: OutputType;
  run: ModelRun | null;
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
}

export function OutputRenderer({
  outputType,
  run,
  loading,
  error,
  onRetry,
}: OutputRendererProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!run) return;
    let payload = '';
    if (run.outputType === 'structured' && run.structuredData) {
      payload = JSON.stringify(run.structuredData, null, 2);
    } else if (run.outputType === 'text' && run.textData) {
      payload = run.textData;
    } else if (run.outputType === 'image' && run.posterData) {
      payload = JSON.stringify(run.posterData, null, 2);
    }
    if (!payload) return;
    await navigator.clipboard.writeText(payload);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleExportCsv = () => {
    if (!run?.structuredData) return;
    const { columns, rows, title } = run.structuredData;
    const escapeCell = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csvLines = [
      columns.map(escapeCell).join(','),
      ...rows.map((r) => r.map(escapeCell).join(',')),
    ];
    const blob = new Blob([csvLines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'output'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-5 animate-pulse">
        <div className="flex items-center justify-between pb-4 border-b border-outline-variant">
          <div className="flex flex-col gap-2">
            <div className="h-5 w-52 bg-surface-container rounded" />
            <div className="h-3.5 w-40 bg-surface-low rounded" />
          </div>
          <div className="h-8 w-24 bg-surface-low rounded" />
        </div>
        <div className="space-y-3">
          <div className="h-10 bg-surface-low rounded" />
          <div className="h-12 bg-surface-container/40 rounded" />
          <div className="h-12 bg-surface-low rounded" />
          <div className="h-12 bg-surface-container/40 rounded" />
          <div className="h-12 bg-surface-low rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="p-6 rounded-md border border-error/40 bg-error-container/30 flex flex-col gap-4"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-error shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <h3 className="font-headline text-base font-semibold text-on-surface">
              Execution Error
            </h3>
            <p className="text-sm text-on-surface-variant">{error}</p>
          </div>
        </div>
        {onRetry && (
          <div>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-primary-container transition-colors duration-150"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry Execution</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  if (!run) {
    return (
      <div className="py-16 px-6 text-center flex flex-col items-center gap-3 border border-dashed border-outline-variant rounded-md bg-surface-low/50">
        <div className="w-11 h-11 rounded-full bg-surface-container flex items-center justify-center text-primary">
          <Play className="w-5 h-5" />
        </div>
        <h3 className="font-headline text-lg font-semibold text-on-surface">
          Ready to Execute
        </h3>
        <p className="text-sm text-on-surface-variant max-w-md">
          Fill out the inputs on the left and run this mini-model to see its
          adaptive {outputType} output rendered here.
        </p>
      </div>
    );
  }

  const formattedDate = new Date(run.executedAt).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const heading =
    run.outputType === 'structured'
      ? run.structuredData?.title || 'Structured Output'
      : run.outputType === 'image'
        ? run.posterData?.title || 'Generated Visual'
        : 'Generated Output';

  const copyLabel =
    run.outputType === 'text' ? 'Copy Markdown' : 'Copy JSON';

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-outline-variant">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-headline text-lg font-semibold text-on-surface">
              {heading}
            </h2>
            <span
              role="status"
              className="inline-flex items-center px-2.5 py-0.5 rounded bg-success text-on-success text-xs font-semibold whitespace-nowrap"
            >
              Run Saved
            </span>
          </div>
          <p className="font-mono text-xs text-outline tabular-nums">
            Executed {formattedDate}
            {run.structuredData?.subtitle
              ? ` · ${run.structuredData.subtitle}`
              : ` · ${(run.durationMs / 1000).toFixed(2)}s`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {run.outputType === 'structured' && run.structuredData && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-lowest hover:bg-surface-low text-xs font-semibold text-on-surface transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-lowest hover:bg-surface-low text-xs font-semibold text-on-surface transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied' : copyLabel}</span>
          </button>
        </div>
      </header>

      {/* Structured Output Renderer */}
      {run.outputType === 'structured' && run.structuredData && (
        <div className="flex flex-col gap-3">
          <div className="overflow-x-auto rounded border border-outline-variant">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-low border-b border-outline-variant text-xs font-semibold text-on-surface-variant">
                  {run.structuredData.columns.map((col, idx) => (
                    <th key={idx} className="py-2.5 px-4 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-sm text-on-surface">
                {run.structuredData.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="hover:bg-surface-low/60 transition-colors"
                  >
                    {run.structuredData!.columns.map((_, cIdx) => {
                      const cell = row[cIdx] ?? '';
                      const isNumericOrTime =
                        cIdx === 0 || /^[\d:.\-/%]+$/.test(cell.trim());
                      return (
                        <td
                          key={cIdx}
                          className={`py-3.5 px-4 ${
                            cIdx === 0
                              ? 'font-mono text-xs text-outline tabular-nums whitespace-nowrap'
                              : isNumericOrTime
                                ? 'font-mono text-sm tabular-nums'
                                : 'font-medium'
                          }`}
                        >
                          {cell}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {run.structuredData.notes && (
            <p className="text-xs text-on-surface-variant">
              {run.structuredData.notes}
            </p>
          )}
        </div>
      )}

      {/* Markdown Text Output Renderer */}
      {run.outputType === 'text' && run.textData && (
        <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed text-on-surface [&_h3]:font-headline [&_h3]:text-xl [&_h3]:font-bold [&_h3]:mb-2 [&_h4]:font-headline [&_h4]:text-base [&_h4]:font-semibold [&_h4]:mt-5 [&_h4]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-2 [&_p]:mb-3">
          <Markdown>{run.textData}</Markdown>
        </div>
      )}

      {/* Visual Poster Output Renderer */}
      {run.outputType === 'image' && run.posterData && (
        <PosterRenderer poster={run.posterData} />
      )}
    </div>
  );
}
