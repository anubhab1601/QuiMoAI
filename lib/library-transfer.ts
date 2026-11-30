import type { FieldType, MiniModel, ModelField, OutputType } from './types';

export interface LibraryExportEnvelope {
  app: 'QuiMo';
  version: 1;
  exportedAt: string;
  modelCount: number;
  models: MiniModel[];
}

export type LibraryImportParseResult =
  | {
      ok: true;
      models: MiniModel[];
      skippedCount: number;
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
    };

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

export function sanitizeModelId(raw: string, fallbackPrefix = 'model'): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (
    cleaned || `${fallbackPrefix}-${Date.now().toString(36)}`
  ).slice(0, 128);
}

export function buildLibraryExportPayload(
  models: MiniModel[]
): LibraryExportEnvelope {
  return {
    app: 'QuiMo',
    version: 1,
    exportedAt: new Date().toISOString(),
    modelCount: models.length,
    models,
  };
}

function normalizeImportedField(raw: unknown, idx: number): ModelField | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const f = raw as Record<string, unknown>;

  const rawLabel = typeof f.label === 'string' ? f.label.trim() : '';
  const rawName = typeof f.name === 'string' ? f.name.trim() : '';
  if (!rawLabel && !rawName) return null;

  const cleanName =
    (rawName || rawLabel)
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || `field_${idx + 1}`;

  const rawType = typeof f.type === 'string' ? f.type.trim() : 'text';
  const type: FieldType = VALID_FIELD_TYPES.has(rawType as FieldType)
    ? (rawType as FieldType)
    : 'text';

  const normalized: ModelField = {
    name: cleanName,
    label: (rawLabel || cleanName).slice(0, 80),
    type,
    required: Boolean(f.required),
  };

  if (typeof f.placeholder === 'string' && f.placeholder.trim()) {
    normalized.placeholder = f.placeholder.slice(0, 200);
  }

  if (f.defaultValue !== undefined && f.defaultValue !== null) {
    if (Array.isArray(f.defaultValue)) {
      normalized.defaultValue = f.defaultValue.map((v) => String(v ?? ''));
    } else if (typeof f.defaultValue === 'number') {
      if (Number.isFinite(f.defaultValue)) {
        normalized.defaultValue = f.defaultValue;
      }
    } else if (
      typeof f.defaultValue === 'boolean' ||
      typeof f.defaultValue === 'string'
    ) {
      normalized.defaultValue = f.defaultValue;
    }
  }

  if (type === 'select' || type === 'multiselect') {
    const cleanOptions = Array.isArray(f.options)
      ? f.options.map((o) => String(o ?? '').trim()).filter(Boolean)
      : [];
    normalized.options =
      cleanOptions.length > 0
        ? cleanOptions
        : ['Option A', 'Option B', 'Option C'];
  }

  if (typeof f.min === 'number' && Number.isFinite(f.min)) {
    normalized.min = f.min;
  }
  if (typeof f.max === 'number' && Number.isFinite(f.max)) {
    normalized.max = f.max;
  }

  return normalized;
}

function normalizeImportedTags(rawTags: unknown): string[] {
  if (!Array.isArray(rawTags)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of rawTags) {
    const cleaned = String(tag ?? '')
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

export function parseLibraryImportJson(
  rawText: string
): LibraryImportParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'The selected file is not valid JSON. Please choose a QuiMo library export file.',
    };
  }

  let candidateList: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    candidateList = parsed;
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray((parsed as { models?: unknown }).models)
  ) {
    candidateList = (parsed as { models: unknown[] }).models;
  }

  if (!candidateList) {
    return {
      ok: false,
      error:
        'Unrecognized library format. Expected a JSON array of models or an export object containing a "models" array.',
    };
  }

  if (candidateList.length === 0) {
    return {
      ok: false,
      error: 'The selected JSON file contains 0 models.',
    };
  }

  const dedupedById = new Map<string, MiniModel>();
  const warnings: string[] = [];
  let skippedCount = 0;

  candidateList.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      skippedCount += 1;
      warnings.push(`Entry #${index + 1} is not a model object.`);
      return;
    }

    const m = entry as Record<string, unknown>;
    const name = typeof m.name === 'string' ? m.name.trim() : '';
    if (!name) {
      skippedCount += 1;
      warnings.push(`Entry #${index + 1} is missing a model name.`);
      return;
    }

    const rawSchema =
      m.inputSchema && typeof m.inputSchema === 'object'
        ? (m.inputSchema as Record<string, unknown>)
        : null;
    const rawFields =
      rawSchema && Array.isArray(rawSchema.fields) ? rawSchema.fields : null;

    if (!rawFields || rawFields.length === 0) {
      skippedCount += 1;
      warnings.push(`"${name}" was skipped because it has no input fields.`);
      return;
    }

    const normalizedFields = rawFields
      .slice(0, 12)
      .map((field, fIdx) => normalizeImportedField(field, fIdx))
      .filter((f): f is ModelField => f !== null);

    if (normalizedFields.length === 0) {
      skippedCount += 1;
      warnings.push(
        `"${name}" was skipped because none of its input fields were valid.`
      );
      return;
    }

    if (rawFields.length > 12) {
      warnings.push(
        `"${name}" had more than 12 input fields; truncated to 12.`
      );
    }

    const rawId =
      typeof m.id === 'string' && m.id.trim()
        ? m.id
        : name.toLowerCase();
    const safeId = sanitizeModelId(rawId, `model-${index + 1}`);

    const rawOutputType =
      typeof m.outputType === 'string' ? m.outputType.trim() : 'text';
    const outputType: OutputType = VALID_OUTPUT_TYPES.has(
      rawOutputType as OutputType
    )
      ? (rawOutputType as OutputType)
      : 'text';

    const description =
      typeof m.description === 'string' && m.description.trim()
        ? m.description.trim().slice(0, 500)
        : `Imported mini-model for ${name.slice(0, 80)}.`;

    const category =
      typeof m.category === 'string' && m.category.trim()
        ? m.category.trim().slice(0, 60)
        : 'Productivity';

    const capability =
      typeof m.capability === 'string' && m.capability.trim()
        ? m.capability.trim().slice(0, 80)
        : 'custom_capability';

    const ctaLabel =
      typeof m.ctaLabel === 'string' && m.ctaLabel.trim()
        ? m.ctaLabel.trim().slice(0, 50)
        : 'Run Model';

    const systemPrompt =
      typeof m.systemPrompt === 'string' && m.systemPrompt.trim()
        ? m.systemPrompt.trim().slice(0, 4000)
        : `Follow user inputs accurately for ${name.slice(0, 80)}.`;

    const createdAt =
      typeof m.createdAt === 'string' && m.createdAt.trim()
        ? m.createdAt
        : new Date().toISOString();

    const lastUsedAt =
      typeof m.lastUsedAt === 'string' && m.lastUsedAt.trim()
        ? m.lastUsedAt
        : null;

    const runCount =
      typeof m.runCount === 'number' &&
      Number.isFinite(m.runCount) &&
      m.runCount >= 0
        ? Math.floor(m.runCount)
        : 0;

    if (dedupedById.has(safeId)) {
      warnings.push(
        `Duplicate model ID "${safeId}" found; kept the latest entry.`
      );
    }

    dedupedById.set(safeId, {
      id: safeId,
      name: name.slice(0, 120),
      description,
      category,
      capability,
      ctaLabel,
      outputType,
      tags: normalizeImportedTags(m.tags),
      systemPrompt,
      inputSchema: { fields: normalizedFields },
      createdAt,
      lastUsedAt,
      runCount,
      isPreset: Boolean(m.isPreset),
    });
  });

  const validModels = Array.from(dedupedById.values());
  if (validModels.length === 0) {
    return {
      ok: false,
      error:
        warnings[0] ||
        'No valid mini-models were found in the selected JSON file.',
    };
  }

  return {
    ok: true,
    models: validModels,
    skippedCount,
    warnings,
  };
}
