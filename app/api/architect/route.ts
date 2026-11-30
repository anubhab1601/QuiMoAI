import { NextRequest, NextResponse } from 'next/server';
import { extractJsonObject, generateWithGemma } from '@/lib/ai';
import { requireVerifiedFirebaseUser } from '@/lib/server-auth';
import type { FieldType, MiniModel, ModelField, OutputType } from '@/lib/types';

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function normalizeError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('OPENROUTER_API_KEY')) {
    return {
      status: 500,
      message: 'OpenRouter API key is not configured on the server.',
    };
  }
  if (msg.includes('OPENROUTER_AUTH_ERROR')) {
    return {
      status: 403,
      message: 'OpenRouter API key appears invalid or lacks permission.',
    };
  }
  if (msg.includes('OPENROUTER_RATE_LIMIT') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Free-tier model rate limit reached. Please wait a few seconds and try again.',
    };
  }
  if (msg.includes('OPENROUTER_EMPTY_RESPONSE') || msg.includes('empty response')) {
    return {
      status: 502,
      message: 'OpenRouter returned an empty response. Please try generating again.',
    };
  }
  if (msg.includes('malformed JSON')) {
    return {
      status: 502,
      message: 'Model returned malformed JSON schema. Please try generating again.',
    };
  }
  return {
    status: 500,
    message: msg || 'Failed to generate mini-model schema.',
  };
}

interface ArchitectFieldError {
  field: string;
  label: string;
  message: string;
}

interface ArchitectSchemaPayload {
  name?: string;
  description?: string;
  category?: string;
  capability?: string;
  ctaLabel?: string;
  outputType?: string;
  tags?: string[];
  systemPrompt?: string;
  inputFields?: Array<{
    name?: string;
    label?: string;
    type?: string;
    required?: boolean;
    placeholder?: string;
    defaultValue?: string | number | boolean | string[];
    options?: string[];
  }>;
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireVerifiedFirebaseUser(req);
    if (!authResult.ok) {
      return authResult.response;
    }

    const body = (await req.json()) as { prompt?: string };
    const prompt = body?.prompt?.trim();

    if (!prompt || prompt.length < 5) {
      return NextResponse.json(
        {
          error: 'Please describe the mini-model you want to build (at least 5 characters).',
          fieldErrors: [
            {
              field: 'prompt',
              label: 'Natural-Language Request',
              message:
                'Describe your mini-model in at least 5 characters, including expected inputs and output format.',
            },
          ],
        },
        { status: 400 }
      );
    }

    if (prompt.length > 2000) {
      return NextResponse.json(
        {
          error: 'Prompt is too long (maximum 2,000 characters).',
          fieldErrors: [
            {
              field: 'prompt',
              label: 'Natural-Language Request',
              message: 'Shorten your request to 2,000 characters or fewer.',
            },
          ],
        },
        { status: 400 }
      );
    }

    const systemInstruction = `You are QuiMo's Meta-AI Architect. Convert a plain-English request into a clean JSON schema that renders a dynamic input form and an adaptive output view.

Rules:
1. Choose "outputType" carefully:
   - "structured" when best displayed as a table, schedule, matrix, task list, quiz items, or comparison grid.
   - "text" when best read as rich Markdown prose, recipes, resumes, briefs, emails, or step-by-step guides.
   - "image" when asking for a poster, flyer, card, banner, or visual graphic composition.
2. Pick a snake_case "capability" like "structured_schedule", "structured_table", "structured_quiz", "markdown_recipe", "markdown_document", or "visual_poster".
3. Define 2 to 5 crisp input fields in "inputFields":
   - "name": snake_case key (e.g. "working_days")
   - "label": human-readable label
   - "type": strictly one of "text", "textarea", "number", "select", "multiselect", "boolean"
   - "required": boolean
   - "options": array of 3 to 7 choices (required when type is "select" or "multiselect")
   - "defaultValue": realistic default string (comma-separated for multiselect, numeric string like "5" for number, "true"/"false" for boolean)
   - "placeholder": helpful example hint
4. Write a concise "ctaLabel" (2-3 words, e.g. "Generate Timetable").
5. Write a thorough "systemPrompt" guiding runtime execution.
6. Provide 3 to 5 short lowercase hyphenated "tags" (e.g. ["schedule", "weekly", "table"]).

Return ONLY a JSON object with this exact shape:
{
  "name": "string",
  "description": "string",
  "category": "string",
  "capability": "string",
  "ctaLabel": "string",
  "outputType": "structured | text | image",
  "tags": ["string"],
  "systemPrompt": "string",
  "inputFields": [
    {
      "name": "string",
      "label": "string",
      "type": "text | textarea | number | select | multiselect | boolean",
      "required": true,
      "placeholder": "string",
      "defaultValue": "string",
      "options": ["string"]
    }
  ]
}`;

    const { text, modelUsed, rawOpenRouterBody } = await generateWithGemma({
      systemInstruction,
      prompt: `Design a complete, reusable QuiMo mini-model definition for the following user request:\n\n"${prompt}"`,
      jsonMode: true,
      temperature: 0.25,
      traceContext: '/api/architect',
    });

    console.log('[/api/architect] Raw OpenRouter response before parsing:', {
      modelUsed,
      rawOpenRouterBody: rawOpenRouterBody.slice(0, 4000),
      rawTextPreview: typeof text === 'string' ? text.slice(0, 2000) : text,
    });

    if (typeof text !== 'string' || text.trim().length === 0) {
      return NextResponse.json(
        { error: 'OpenRouter returned an empty response. Please try generating again.' },
        { status: 502 }
      );
    }

    const parsed = extractJsonObject<ArchitectSchemaPayload>(text.trim());

    const validOutputTypes: OutputType[] = ['structured', 'text', 'image'];
    const validFieldTypes: FieldType[] = [
      'text',
      'textarea',
      'number',
      'select',
      'multiselect',
      'boolean',
    ];

    const schemaErrors: ArchitectFieldError[] = [];

    if (!parsed || typeof parsed !== 'object' || Object.keys(parsed).length === 0) {
      schemaErrors.push({
        field: 'schema',
        label: 'Generated Schema',
        message: 'Meta-AI Architect returned an empty JSON object. Try specifying the inputs and output format clearly.',
      });
    } else {
      if (!parsed.name || !String(parsed.name).trim()) {
        schemaErrors.push({
          field: 'name',
          label: 'Model Name',
          message: 'Could not infer a model name from your request.',
        });
      }
      if (!parsed.description || !String(parsed.description).trim()) {
        schemaErrors.push({
          field: 'description',
          label: 'Description',
          message: 'Could not determine the model purpose or output description.',
        });
      }
      if (
        !parsed.outputType ||
        !validOutputTypes.includes(parsed.outputType as OutputType)
      ) {
        schemaErrors.push({
          field: 'outputType',
          label: 'Output Format',
          message: 'Specify whether you want a table/schedule (structured), document/guide (text), or visual poster (image).',
        });
      }
      if (!Array.isArray(parsed.inputFields) || parsed.inputFields.length === 0) {
        schemaErrors.push({
          field: 'inputFields',
          label: 'Input Fields',
          message: 'No input fields were detected. Mention what inputs the user should provide (e.g., topic, audience, ingredients).',
        });
      } else {
        parsed.inputFields.slice(0, 7).forEach((f, idx) => {
          const hasIdentity = Boolean(f?.label?.trim() || f?.name?.trim());
          if (!hasIdentity) {
            schemaErrors.push({
              field: `inputFields[${idx}].label`,
              label: `Input Field ${idx + 1}`,
              message: 'Generated input field is missing both a name and label.',
            });
          }
          if (f?.type && !validFieldTypes.includes(f.type as FieldType)) {
            schemaErrors.push({
              field: `inputFields[${idx}].type`,
              label: f.label?.trim() || `Input Field ${idx + 1}`,
              message: `Unsupported field type "${f.type}".`,
            });
          }
        });
      }
    }

    if (schemaErrors.length > 0) {
      return NextResponse.json(
        {
          error: 'Meta-AI Architect could not validate the generated schema. Review the details below and refine your prompt.',
          fieldErrors: schemaErrors,
        },
        { status: 422 }
      );
    }

    const outputType: OutputType = validOutputTypes.includes(parsed.outputType as OutputType)
      ? (parsed.outputType as OutputType)
      : 'text';

    const rawFields = Array.isArray(parsed.inputFields) ? parsed.inputFields : [];
    const fields: ModelField[] = rawFields.slice(0, 7).map((f, idx) => {
      const type: FieldType = validFieldTypes.includes(f.type as FieldType)
        ? (f.type as FieldType)
        : 'text';

      const cleanName =
        (f.name || `field_${idx + 1}`)
          .toLowerCase()
          .replace(/[^a-z0-9_]+/g, '_')
          .replace(/^_+|_+$/g, '') || `field_${idx + 1}`;

      const options =
        type === 'select' || type === 'multiselect'
          ? Array.isArray(f.options) && f.options.length > 0
            ? f.options.map((o) => String(o).trim()).filter(Boolean)
            : ['Option A', 'Option B', 'Option C']
          : undefined;

      let defaultValue: ModelField['defaultValue'] =
        f.defaultValue !== undefined && f.defaultValue !== null ? String(f.defaultValue) : '';
      if (type === 'number') {
        const num = Number(f.defaultValue);
        defaultValue = Number.isFinite(num) && num > 0 ? num : 5;
      } else if (type === 'boolean') {
        defaultValue = f.defaultValue === true || f.defaultValue === 'true';
      } else if (type === 'multiselect') {
        const parts = Array.isArray(f.defaultValue)
          ? f.defaultValue.map((s) => String(s).trim()).filter(Boolean)
          : String(f.defaultValue || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
        defaultValue =
          parts.length > 0 ? parts : options ? options.slice(0, Math.min(2, options.length)) : [];
      } else if (type === 'select' && options) {
        defaultValue = options.includes(String(f.defaultValue)) ? String(f.defaultValue) : options[0];
      }

      return {
        name: cleanName,
        label: (f.label || cleanName).slice(0, 80),
        type,
        required: Boolean(f.required),
        placeholder: f.placeholder ? String(f.placeholder).slice(0, 140) : '',
        defaultValue,
        ...(options ? { options } : {}),
        ...(type === 'number' ? { min: 1, max: 100 } : {}),
      };
    });

    if (fields.length === 0) {
      return NextResponse.json(
        {
          error: 'Architect generated a schema without input fields. Please refine your prompt.',
          fieldErrors: [
            {
              field: 'inputFields',
              label: 'Input Fields',
              message: 'Include at least one input field in your description.',
            },
          ],
        },
        { status: 422 }
      );
    }

    const cleanTags = Array.from(
      new Set(
        (parsed.tags || [])
          .map((t) =>
            String(t)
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

    const baseId = slugify(parsed.name || 'custom-model') || 'custom-model';
    const model: MiniModel = {
      id: `${baseId}-${Date.now().toString(36).slice(-4)}`,
      name: (parsed.name || 'Custom Mini-Model').slice(0, 120),
      description: (parsed.description || 'Custom generated AI mini-model.').slice(0, 500),
      category: (parsed.category || 'Productivity').slice(0, 60),
      capability:
        parsed.capability ||
        (outputType === 'structured'
          ? 'structured_table'
          : outputType === 'image'
            ? 'visual_poster'
            : 'markdown_document'),
      ctaLabel: (parsed.ctaLabel || 'Run Model').slice(0, 50),
      outputType,
      tags:
        cleanTags.length > 0
          ? cleanTags
          : [outputType === 'structured' ? 'table' : outputType === 'image' ? 'visual' : 'markdown'],
      systemPrompt: (
        parsed.systemPrompt || 'Execute the user request accurately and concisely.'
      ).slice(0, 4000),
      inputSchema: { fields },
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
      runCount: 0,
      isPreset: false,
    };

    return NextResponse.json({ model });
  } catch (err) {
    console.error('[/api/architect] Schema generation failed:', err);
    const { status, message } = normalizeError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
