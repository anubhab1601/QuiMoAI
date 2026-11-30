import { NextRequest, NextResponse } from 'next/server';
import { extractJsonObject, generateWithGemma } from '@/lib/ai';
import { requireVerifiedFirebaseUser } from '@/lib/server-auth';
import type {
  MiniModel,
  PosterOutputData,
  PosterShape,
  StructuredOutputData,
} from '@/lib/types';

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
  if (
    msg.includes('OPENROUTER_EMPTY_RESPONSE') ||
    msg.includes('empty response') ||
    msg.includes('empty output')
  ) {
    return {
      status: 502,
      message: 'OpenRouter returned an empty model response. Please retry execution.',
    };
  }
  if (msg.includes('malformed JSON')) {
    return {
      status: 502,
      message: 'Model returned malformed JSON output. Please retry execution.',
    };
  }
  return {
    status: 500,
    message: msg || 'Failed to execute mini-model.',
  };
}

function assertNonEmptyModelContent(
  content: string | null | undefined,
  outputType: string
): string {
  if (typeof content !== 'string' || content.trim().length === 0) {
    throw new Error(
      `OPENROUTER_EMPTY_RESPONSE: Model returned null or empty content for ${outputType} output.`
    );
  }
  return content.trim();
}

function normalizeStructuredData(
  raw: Partial<StructuredOutputData>,
  modelName: string
): StructuredOutputData {
  const columns =
    Array.isArray(raw.columns) && raw.columns.length > 0
      ? raw.columns.map((c) => String(c ?? '').trim() || 'Column')
      : ['Item', 'Details'];

  const rawRows = Array.isArray(raw.rows) ? raw.rows : [];
  const rows: string[][] = rawRows.map((row) => {
    const arr = Array.isArray(row) ? row : [row];
    return Array.from({ length: columns.length }, (_, idx) =>
      String(arr[idx] ?? '').trim()
    );
  });

  if (rows.length === 0) {
    rows.push(
      Array.from({ length: columns.length }, (_, idx) =>
        idx === 0 ? 'Result' : 'No items returned'
      )
    );
  }

  return {
    title: String(raw.title || `${modelName} Output`).trim(),
    ...(raw.subtitle ? { subtitle: String(raw.subtitle).trim() } : {}),
    columns,
    rows,
    ...(raw.notes ? { notes: String(raw.notes).trim() } : {}),
  };
}

function safeHex(val: unknown, fallback: string): string {
  const s = String(val ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function normalizePosterData(
  raw: Partial<PosterOutputData>,
  modelName: string
): PosterOutputData {
  const validLayouts: PosterOutputData['layout'][] = [
    'geometric',
    'editorial',
    'minimal',
    'bold',
  ];
  const layout = validLayouts.includes(raw.layout as PosterOutputData['layout'])
    ? (raw.layout as PosterOutputData['layout'])
    : 'geometric';

  const p = (raw.palette || {}) as Partial<PosterOutputData['palette']>;
  const palette: PosterOutputData['palette'] = {
    background: safeHex(p.background, '#FAF8FF'),
    surface: safeHex(p.surface, '#EAEDFF'),
    primary: safeHex(p.primary, '#004AC6'),
    accent: safeHex(p.accent, '#006780'),
    text: safeHex(p.text, '#131B2E'),
    mutedText: safeHex(p.mutedText, '#434655'),
  };

  const validShapeTypes: PosterShape['type'][] = [
    'circle',
    'rect',
    'ring',
    'line',
    'triangle',
  ];

  const rawShapes = Array.isArray(raw.shapes) ? raw.shapes.slice(0, 6) : [];
  const shapes: PosterShape[] =
    rawShapes.length > 0
      ? rawShapes.map((s, idx) => ({
          type: validShapeTypes.includes(s?.type as PosterShape['type'])
            ? (s.type as PosterShape['type'])
            : 'circle',
          x: clampNum(s?.x, 0, 100, 20 + idx * 18),
          y: clampNum(s?.y, 0, 100, 28 + (idx % 2) * 14),
          size: clampNum(s?.size, 10, 80, 30),
          color: safeHex(s?.color, idx % 2 === 0 ? palette.primary : palette.accent),
          opacity: clampNum(s?.opacity, 0.15, 0.95, 0.65),
          ...(typeof s?.rotation === 'number' && Number.isFinite(s.rotation)
            ? { rotation: s.rotation }
            : {}),
        }))
      : [
          { type: 'circle', x: 72, y: 26, size: 34, color: palette.primary, opacity: 0.9 },
          { type: 'ring', x: 52, y: 38, size: 42, color: palette.accent, opacity: 0.55 },
          { type: 'line', x: 10, y: 58, size: 80, color: palette.text, opacity: 0.25 },
        ];

  return {
    title: String(raw.title || modelName).trim(),
    subtitle: String(raw.subtitle || 'Visual Composition').trim(),
    dateOrMeta: String(raw.dateOrMeta || 'Curated Edition').trim(),
    tagline: String(raw.tagline || 'Designed with QuiMo').trim(),
    layout,
    palette,
    shapes,
  };
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const authResult = await requireVerifiedFirebaseUser(req);
    if (!authResult.ok) {
      return authResult.response;
    }

    const body = (await req.json()) as {
      model?: MiniModel;
      inputs?: Record<string, string | number | boolean | string[]>;
    };

    const model = body?.model;
    const inputs = body?.inputs ?? {};

    if (!model || !model.inputSchema?.fields) {
      return NextResponse.json({ error: 'Invalid model definition.' }, { status: 400 });
    }

    // Validate required fields
    for (const field of model.inputSchema.fields) {
      if (field.required) {
        const val = inputs[field.name];
        const emptyArray = Array.isArray(val) && val.length === 0;
        const emptyString = typeof val === 'string' && val.trim().length === 0;
        if (val === undefined || val === null || emptyArray || emptyString) {
          return NextResponse.json(
            { error: `Please provide a value for "${field.label}".` },
            { status: 400 }
          );
        }
      }
    }

    const formattedInputs = model.inputSchema.fields
      .map((f) => {
        const val = inputs[f.name];
        const formattedVal = Array.isArray(val) ? val.join(', ') : String(val ?? '');
        return `- ${f.label} (${f.name}): ${formattedVal}`;
      })
      .join('\n');

    const executedAt = new Date().toISOString();
    const runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    if (model.outputType === 'structured') {
      const { text, modelUsed, rawOpenRouterBody } = await generateWithGemma({
        systemInstruction: `${model.systemPrompt}

Return clean, aligned tabular data as a single JSON object matching this exact schema:
{
  "title": "Result heading (string)",
  "subtitle": "Short one-line summary (string)",
  "columns": ["Column 1", "Column 2"],
  "rows": [
    ["Cell 1", "Cell 2"]
  ],
  "notes": "Optional brief summary note (string)"
}
Every row inside "rows" MUST be an array of strings with the exact same length as "columns".`,
        prompt: `Mini-Model: ${model.name}\nCapability: ${model.capability}\n\nUser Inputs:\n${formattedInputs}\n\nGenerate the structured tabular output JSON now.`,
        jsonMode: true,
        temperature: 0.3,
        traceContext: '/api/execute:structured',
      });

      console.log('[/api/execute] Raw OpenRouter response before parsing (structured):', {
        modelId: model.id,
        modelUsed,
        rawOpenRouterBody: rawOpenRouterBody.slice(0, 4000),
        rawTextPreview: typeof text === 'string' ? text.slice(0, 2000) : text,
      });

      if (text === null || text === undefined || typeof text !== 'string' || text.trim() === '') {
        return NextResponse.json(
          {
            error: `OpenRouter model (${modelUsed}) returned empty or null content for structured output. Please retry execution.`,
          },
          { status: 502 }
        );
      }

      const rawContent = assertNonEmptyModelContent(text, 'structured');
      const parsed = extractJsonObject<Partial<StructuredOutputData>>(rawContent);

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Object.keys(parsed).length === 0 ||
        ((!Array.isArray(parsed.columns) || parsed.columns.length === 0) &&
          (!Array.isArray(parsed.rows) || parsed.rows.length === 0))
      ) {
        return NextResponse.json(
          {
            error: `OpenRouter model (${modelUsed}) returned an empty structured response. Please retry execution.`,
          },
          { status: 502 }
        );
      }

      const structuredData = normalizeStructuredData(parsed, model.name);

      if (!structuredData.columns.length || !structuredData.rows.length) {
        return NextResponse.json(
          { error: 'Model returned empty tabular data. Please retry execution.' },
          { status: 502 }
        );
      }

      return NextResponse.json({
        runId,
        executedAt,
        durationMs: Date.now() - startedAt,
        outputType: 'structured',
        structuredData,
      });
    }

    if (model.outputType === 'image') {
      const { text, modelUsed, rawOpenRouterBody } = await generateWithGemma({
        systemInstruction: `${model.systemPrompt}

Output a JSON poster composition using valid 6-digit hex colors with high contrast (at least 4.5:1 between palette.background and palette.text). Provide 4 to 6 geometric shapes positioned cleanly inside a 0-100 coordinate grid so text remains crisp and unobstructed.

Return ONLY a single JSON object matching this exact schema:
{
  "title": "Main poster headline",
  "subtitle": "Short kicker or edition subtitle",
  "dateOrMeta": "Date, venue, or detail line",
  "tagline": "Short punchy tagline",
  "layout": "geometric | editorial | minimal | bold",
  "palette": {
    "background": "#FAF8FF",
    "surface": "#EAEDFF",
    "primary": "#004AC6",
    "accent": "#006780",
    "text": "#131B2E",
    "mutedText": "#434655"
  },
  "shapes": [
    {
      "type": "circle | rect | ring | line | triangle",
      "x": 70,
      "y": 28,
      "size": 34,
      "color": "#004AC6",
      "opacity": 0.85,
      "rotation": 0
    }
  ]
}`,
        prompt: `Mini-Model: ${model.name}\n\nPoster Request Inputs:\n${formattedInputs}\n\nDesign the cohesive, high-contrast Swiss-modernist poster JSON specification now.`,
        jsonMode: true,
        temperature: 0.4,
        traceContext: '/api/execute:image',
      });

      console.log('[/api/execute] Raw OpenRouter response before parsing (image):', {
        modelId: model.id,
        modelUsed,
        rawOpenRouterBody: rawOpenRouterBody.slice(0, 4000),
        rawTextPreview: typeof text === 'string' ? text.slice(0, 2000) : text,
      });

      if (text === null || text === undefined || typeof text !== 'string' || text.trim() === '') {
        return NextResponse.json(
          {
            error: `OpenRouter model (${modelUsed}) returned empty or null content for poster output. Please retry execution.`,
          },
          { status: 502 }
        );
      }

      const rawContent = assertNonEmptyModelContent(text, 'image');
      const parsed = extractJsonObject<Partial<PosterOutputData>>(rawContent);

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Object.keys(parsed).length === 0 ||
        (!parsed.title && (!Array.isArray(parsed.shapes) || parsed.shapes.length === 0))
      ) {
        return NextResponse.json(
          {
            error: `OpenRouter model (${modelUsed}) returned an empty poster specification. Please retry execution.`,
          },
          { status: 502 }
        );
      }

      const posterData = normalizePosterData(parsed, model.name);

      if (!posterData.title || !posterData.shapes.length) {
        return NextResponse.json(
          { error: 'Model returned an incomplete poster specification. Please retry execution.' },
          { status: 502 }
        );
      }

      return NextResponse.json({
        runId,
        executedAt,
        durationMs: Date.now() - startedAt,
        outputType: 'image',
        posterData,
      });
    }

    // Default: 'text' output rendered with Markdown
    const { text, modelUsed, rawOpenRouterBody } = await generateWithGemma({
      systemInstruction: `${model.systemPrompt}\n\nFormat your output in clean, scannable Markdown with clear headings (###, ####), bullet points, or numbered steps. Avoid filler preamble.`,
      prompt: `Mini-Model: ${model.name}\n\nUser Inputs:\n${formattedInputs}\n\nProduce the complete formatted output.`,
      jsonMode: false,
      temperature: 0.6,
      traceContext: '/api/execute:text',
    });

    console.log('[/api/execute] Raw OpenRouter response before parsing (text):', {
      modelId: model.id,
      modelUsed,
      rawOpenRouterBody: rawOpenRouterBody.slice(0, 4000),
      rawTextPreview: typeof text === 'string' ? text.slice(0, 2000) : text,
    });

    if (text === null || text === undefined || typeof text !== 'string' || text.trim() === '') {
      return NextResponse.json(
        {
          error: `OpenRouter model (${modelUsed}) returned empty or null content. Please retry execution.`,
        },
        { status: 502 }
      );
    }

    const rawContent = assertNonEmptyModelContent(text, 'text');
    const cleanedText = rawContent
      .replace(/^```(?:markdown|md)?\s*/i, '')
      .replace(/```\s*$/, '')
      .trim();

    if (!cleanedText) {
      return NextResponse.json(
        { error: 'Model execution returned empty output. Please try again.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      runId,
      executedAt,
      durationMs: Date.now() - startedAt,
      outputType: 'text',
      textData: cleanedText,
    });
  } catch (err) {
    console.error('[/api/execute] Execution failed:', err);
    const { status, message } = normalizeError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
