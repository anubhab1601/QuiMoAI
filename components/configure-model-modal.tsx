'use client';

import React, { useRef, useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { useRegisterShortcuts, useShortcuts } from './shortcut-provider';
import type { FieldType, MiniModel, ModelField, OutputType } from '@/lib/types';

interface ConfigureModelModalProps {
  model: MiniModel;
  onClose: () => void;
  onSave: (updated: MiniModel) => void;
}

export function ConfigureModelModal({
  model,
  onClose,
  onSave,
}: ConfigureModelModalProps) {
  const [name, setName] = useState(model.name);
  const [description, setDescription] = useState(model.description);
  const [category, setCategory] = useState(model.category);
  const [tagsInput, setTagsInput] = useState((model.tags || []).join(', '));
  const [outputType, setOutputType] = useState<OutputType>(model.outputType);
  const [ctaLabel, setCtaLabel] = useState(model.ctaLabel);
  const [systemPrompt, setSystemPrompt] = useState(model.systemPrompt);
  const [fields, setFields] = useState<ModelField[]>(model.inputSchema.fields);
  const formRef = useRef<HTMLFormElement | null>(null);
  const { modKeyLabel, showShortcutToast } = useShortcuts();

  useRegisterShortcuts({
    priority: 20,
    blocksBackground: true,
    saveLabel: 'Save Model Configuration',
    onSave: () => {
      if (formRef.current) {
        formRef.current.requestSubmit();
      }
    },
    onEscape: onClose,
  });

  const handleFieldChange = (
    idx: number,
    patch: Partial<ModelField>
  ) => {
    setFields((prev) =>
      prev.map((f, i) => (i === idx ? { ...f, ...patch } : f))
    );
  };

  const handleAddField = () => {
    const nextIdx = fields.length + 1;
    setFields((prev) => [
      ...prev,
      {
        name: `custom_field_${nextIdx}`,
        label: `Custom Field ${nextIdx}`,
        type: 'text',
        required: false,
        placeholder: 'Enter value...',
        defaultValue: '',
      },
    ]);
  };

  const handleRemoveField = (idx: number) => {
    if (fields.length <= 1) return;
    setFields((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTags = Array.from(
      new Set(
        tagsInput
          .split(',')
          .map((t) =>
            t
              .trim()
              .toLowerCase()
              .replace(/^#+/, '')
              .replace(/\s+/g, '-')
              .replace(/[^a-z0-9_-]+/g, '')
              .slice(0, 32)
          )
          .filter(Boolean)
      )
    ).slice(0, 8);

    const cleanedFields: ModelField[] = fields.map((f, idx) => {
      const base: ModelField = {
        name: f.name || `field_${idx + 1}`,
        label: f.label.trim() || `Field ${idx + 1}`,
        type: f.type,
        required: Boolean(f.required),
      };
      if (typeof f.placeholder === 'string') base.placeholder = f.placeholder;
      if (f.defaultValue !== undefined && f.defaultValue !== null) {
        base.defaultValue = f.defaultValue;
      }
      if (f.type === 'select' || f.type === 'multiselect') {
        base.options =
          f.options && f.options.length > 0
            ? f.options
            : ['Option A', 'Option B', 'Option C'];
      }
      if (typeof f.min === 'number' && Number.isFinite(f.min)) base.min = f.min;
      if (typeof f.max === 'number' && Number.isFinite(f.max)) base.max = f.max;
      return base;
    });

    const savedName = name.trim() || model.name;
    onSave({
      ...model,
      name: savedName,
      description: description.trim() || model.description,
      category: category.trim() || model.category,
      tags: parsedTags,
      outputType,
      ctaLabel: ctaLabel.trim() || 'Run Model',
      systemPrompt: systemPrompt.trim() || model.systemPrompt,
      inputSchema: { fields: cleanedFields },
    });
    showShortcutToast(`Saved "${savedName}" configuration.`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="configure-modal-title"
    >
      <div className="bg-surface-lowest border border-outline-variant rounded-md w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl">
        <header className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
          <h2
            id="configure-modal-title"
            className="font-headline text-lg font-semibold text-on-surface"
          >
            Configure Mini-Model
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-low"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="p-6 overflow-y-auto flex-1 flex flex-col gap-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                Model Name
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="px-3 py-2 rounded bg-surface-low border border-outline-variant text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                Category
              </span>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
                className="px-3 py-2 rounded bg-surface-low border border-outline-variant text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              Description
            </span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="px-3 py-2 rounded bg-surface-low border border-outline-variant text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              Tags (comma-separated, up to 8)
            </span>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="e.g. schedule, weekly, academic, table"
              className="px-3 py-2 rounded bg-surface-low border border-outline-variant text-sm font-mono text-on-surface focus:border-primary focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                Output Renderer
              </span>
              <select
                value={outputType}
                onChange={(e) => setOutputType(e.target.value as OutputType)}
                className="px-3 py-2 rounded bg-surface-low border border-outline-variant text-sm text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="structured">Structured Table</option>
                <option value="text">Text / Markdown</option>
                <option value="image">Visual Poster</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                Run Button Label
              </span>
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                className="px-3 py-2 rounded bg-surface-low border border-outline-variant text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              Execution Instructions
            </span>
            <textarea
              rows={3}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className="px-3 py-2 rounded bg-surface-low border border-outline-variant text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </label>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-on-surface">
                Input Schema Fields ({fields.length})
              </span>
              <button
                type="button"
                onClick={handleAddField}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant bg-surface-low hover:bg-surface-container text-xs font-semibold text-on-surface"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Field</span>
              </button>
            </div>

            <div className="flex flex-col gap-2.5">
              {fields.map((field, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded bg-surface-low border border-outline-variant flex flex-col gap-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={field.label}
                      onChange={(e) =>
                        handleFieldChange(idx, {
                          label: e.target.value,
                          name:
                            e.target.value
                              .toLowerCase()
                              .replace(/[^a-z0-9]+/g, '_')
                              .replace(/^_+|_+$/g, '') || field.name,
                        })
                      }
                      aria-label="Field label"
                      placeholder="Label"
                      className="sm:col-span-5 px-2.5 py-1.5 rounded bg-surface-lowest border border-outline-variant text-xs font-medium text-on-surface"
                    />
                    <select
                      value={field.type}
                      onChange={(e) => {
                        const nextType = e.target.value as FieldType;
                        setFields((prev) =>
                          prev.map((f, i) => {
                            if (i !== idx) return f;
                            if (nextType === 'select' || nextType === 'multiselect') {
                              return {
                                ...f,
                                type: nextType,
                                options: f.options?.length
                                  ? f.options
                                  : ['Option A', 'Option B', 'Option C'],
                              };
                            }
                            const rest = { ...f, type: nextType };
                            delete rest.options;
                            return rest;
                          })
                        );
                      }}
                      aria-label="Field type"
                      className="sm:col-span-4 px-2.5 py-1.5 rounded bg-surface-lowest border border-outline-variant text-xs font-mono text-on-surface"
                    >
                      <option value="text">text</option>
                      <option value="textarea">textarea</option>
                      <option value="number">number</option>
                      <option value="select">select</option>
                      <option value="multiselect">multiselect</option>
                      <option value="boolean">boolean</option>
                    </select>
                    <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-xs text-on-surface-variant cursor-pointer">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) =>
                          handleFieldChange(idx, {
                            required: e.target.checked,
                          })
                        }
                        className="rounded border-outline-variant"
                      />
                      <span>Required</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveField(idx)}
                      disabled={fields.length <= 1}
                      aria-label={`Remove ${field.label}`}
                      className="sm:col-span-1 inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-error disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {(field.type === 'select' || field.type === 'multiselect') && (
                    <input
                      type="text"
                      value={(field.options || []).join(', ')}
                      onChange={(e) =>
                        handleFieldChange(idx, {
                          options: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="Comma-separated options, e.g. Mon, Tue, Wed"
                      className="px-2.5 py-1.5 rounded bg-surface-lowest border border-outline-variant text-xs font-mono text-on-surface-variant"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          <footer className="pt-4 border-t border-outline-variant flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded border border-outline-variant bg-surface-lowest hover:bg-surface-low text-sm font-semibold text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              aria-keyshortcuts="Meta+S Control+S"
              className="inline-flex items-center gap-2 px-5 py-2 rounded bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold whitespace-nowrap"
            >
              <span>Save Changes</span>
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-[11px] font-medium">
                {modKeyLabel}S
              </kbd>
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
