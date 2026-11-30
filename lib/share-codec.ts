import type { FieldType, MiniModel, ModelField, OutputType } from './types';

export interface SharedSchemaView {
  shareId: string;
  authorName: string;
  sourceModelId: string;
  sharedAt: string;
  model: MiniModel;
  isCloud: boolean;
}

const VALID_FIELD_TYPES: ReadonlySet<FieldType> = new Set([
  'text',
  'textarea',
  'number',
  'select',
  'multiselect',
  'boolean',
]);

const VALID_OUTPUT_TYPES: ReadonlySet<OutputType> = new Set([
  'structured',
  'text',
  'image',
]);

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64url: string): string {
  const normalized = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSharedSchema(
  model: MiniModel,
  authorName = 'QuiMo Builder'
): string {
  const compact = {
    v: 1,
    author: authorName.slice(0, 100),
    id: model.id,
    name: model.name,
    description: model.description,
    category: model.category,
    capability: model.capability,
    ctaLabel: model.ctaLabel,
    outputType: model.outputType,
    tags: model.tags || [],
    systemPrompt: model.systemPrompt,
    fields: model.inputSchema.fields,
    sharedAt: new Date().toISOString(),
  };
  return toBase64Url(JSON.stringify(compact));
}

function cleanField(raw: unknown, idx: number): ModelField | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const f = raw as Record<string, unknown>;
  const label = typeof f.label === 'string' ? f.label.trim() : '';
  const name = typeof f.name === 'string' ? f.name.trim() : '';
  if (!label && !name) return null;

  const cleanName =
    (name || label)
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || `field_${idx + 1}`;

  const rawType = typeof f.type === 'string' ? f.type.trim() : 'text';
  const type: FieldType = VALID_FIELD_TYPES.has(rawType as FieldType)
    ? (rawType as FieldType)
    : 'text';

  const out: ModelField = {
    name: cleanName,
    label: (label || cleanName).slice(0, 80),
    type,
    required: Boolean(f.required),
  };

  if (typeof f.placeholder === 'string' && f.placeholder.trim()) {
    out.placeholder = f.placeholder.slice(0, 200);
  }
  if (f.defaultValue !== undefined && f.defaultValue !== null) {
    if (Array.isArray(f.defaultValue)) {
      out.defaultValue = f.defaultValue.map((v) => String(v ?? ''));
    } else if (
      typeof f.defaultValue === 'string' ||
      typeof f.defaultValue === 'boolean' ||
      (typeof f.defaultValue === 'number' && Number.isFinite(f.defaultValue))
    ) {
      out.defaultValue = f.defaultValue;
    }
  }
  if (type === 'select' || type === 'multiselect') {
    const opts = Array.isArray(f.options)
      ? f.options.map((o) => String(o ?? '').trim()).filter(Boolean)
      : [];
    out.options = opts.length > 0 ? opts : ['Option A', 'Option B', 'Option C'];
  }
  if (typeof f.min === 'number' && Number.isFinite(f.min)) out.min = f.min;
  if (typeof f.max === 'number' && Number.isFinite(f.max)) out.max = f.max;

  return out;
}

export function decodeSharedSchema(encoded: string): SharedSchemaView | null {
  try {
    const json = fromBase64Url(encoded);
    const data = JSON.parse(json) as Record<string, unknown>;
    if (!data || typeof data !== 'object') return null;

    const name = typeof data.name === 'string' ? data.name.trim() : '';
    const rawFields = Array.isArray(data.fields) ? data.fields : [];
    const fields = rawFields
      .slice(0, 12)
      .map((f, idx) => cleanField(f, idx))
      .filter((f): f is ModelField => f !== null);

    if (!name || fields.length === 0) return null;

    const rawOutput =
      typeof data.outputType === 'string' ? data.outputType : 'text';
    const outputType: OutputType = VALID_OUTPUT_TYPES.has(
      rawOutput as OutputType
    )
      ? (rawOutput as OutputType)
      : 'text';

    const sourceId =
      typeof data.id === 'string' && data.id.trim()
        ? data.id.trim().slice(0, 128)
        : 'shared-model';

    const tags = Array.isArray(data.tags)
      ? data.tags
          .map((t) => String(t ?? '').trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 8)
      : [];

    const model: MiniModel = {
      id: sourceId,
      name: name.slice(0, 120),
      description:
        typeof data.description === 'string' && data.description.trim()
          ? data.description.trim().slice(0, 500)
          : 'Shared AI mini-model schema.',
      category:
        typeof data.category === 'string' && data.category.trim()
          ? data.category.trim().slice(0, 60)
          : 'Productivity',
      capability:
        typeof data.capability === 'string' && data.capability.trim()
          ? data.capability.trim().slice(0, 80)
          : 'custom_capability',
      ctaLabel:
        typeof data.ctaLabel === 'string' && data.ctaLabel.trim()
          ? data.ctaLabel.trim().slice(0, 50)
          : 'Run Model',
      outputType,
      tags,
      systemPrompt:
        typeof data.systemPrompt === 'string' && data.systemPrompt.trim()
          ? data.systemPrompt.trim().slice(0, 4000)
          : 'Follow user inputs accurately.',
      inputSchema: { fields },
      createdAt:
        typeof data.sharedAt === 'string'
          ? data.sharedAt
          : new Date().toISOString(),
      lastUsedAt: null,
      runCount: 0,
      isPreset: false,
    };

    return {
      shareId: 'schema',
      authorName:
        typeof data.author === 'string' && data.author.trim()
          ? data.author.trim().slice(0, 100)
          : 'Guest Builder',
      sourceModelId: sourceId,
      sharedAt: model.createdAt,
      model,
      isCloud: false,
    };
  } catch {
    return null;
  }
}
