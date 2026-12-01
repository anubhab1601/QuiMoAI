import { GoogleGenAI } from '@google/genai';

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

const GEMINI_FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

const DEFAULT_GEMMA_MODELS = [
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'baidu/ernie-5.5-flash-preview:free',
  'openrouter/free',
];

export function getGemmaModelCandidates(): string[] {
  const configured = process.env.OPENROUTER_MODEL?.trim();
  const list = configured
    ? [configured, ...DEFAULT_GEMMA_MODELS]
    : DEFAULT_GEMMA_MODELS;
  return Array.from(new Set(list));
}

export function extractJsonObject<T>(rawText: string): T {
  let cleaned = rawText.trim();

  // Strip markdown code fences if present
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      const slice = cleaned.slice(start, end + 1);
      return JSON.parse(slice) as T;
    }
    throw new Error('Model returned malformed JSON output.');
  }
}

interface GenerateOptions {
  systemInstruction: string;
  prompt: string;
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
  traceContext?: string;
}

interface OpenRouterResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      reasoning?: string | null;
    };
  }>;
  error?: {
    message?: string;
    code?: number | string;
  };
}

async function callOpenRouter(
  apiKey: string,
  model: string,
  combinedPrompt: string,
  useJsonFormat: boolean,
  disableReasoning: boolean,
  temperature: number,
  maxTokens: number,
  traceContext: string
): Promise<{
  ok: boolean;
  status: number;
  text: string;
  rawBody: string;
  errorMessage: string;
}> {
  const referer =
    process.env.APP_URL ||
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : 'http://localhost:3000');

  const body: Record<string, unknown> = {
    model,
    messages: [
      {
        role: 'user',
        content: combinedPrompt,
      },
    ],
    temperature,
    max_tokens: maxTokens,
  };

  if (disableReasoning) {
    // Prevent reasoning-enabled free models from exhausting max_tokens before writing content
    body.reasoning = { effort: 'none' };
  }

  if (useJsonFormat) {
    body.response_format = { type: 'json_object' };
  }

  let res: Response;
  let rawBody = '';
  try {
    res = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': referer,
        'X-Title': 'QuiMo',
      },
      body: JSON.stringify(body),
    });
    rawBody = await res.text();
  } catch (networkErr) {
    return {
      ok: false,
      status: 503,
      text: '',
      rawBody: '',
      errorMessage:
        networkErr instanceof Error
          ? networkErr.message
          : 'Network error reaching OpenRouter.',
    };
  }

  const contentType = res.headers.get('content-type') || 'unknown';

  let parsed: OpenRouterResponse | null = null;
  try {
    parsed = JSON.parse(rawBody) as OpenRouterResponse;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const errMsg =
      parsed?.error?.message ||
      rawBody ||
      `OpenRouter request failed with status ${res.status}`;
    return {
      ok: false,
      status: res.status,
      text: '',
      rawBody,
      errorMessage: errMsg,
    };
  }

  if (!parsed) {
    return {
      ok: false,
      status: 502,
      text: '',
      rawBody,
      errorMessage: `OpenRouter returned non-JSON response (${contentType}) despite HTTP ${res.status}.`,
    };
  }

  const rawContent = parsed?.choices?.[0]?.message?.content;
  const content = typeof rawContent === 'string' ? rawContent.trim() : '';
  if (!content) {
    return {
      ok: false,
      status: 502,
      text: '',
      rawBody,
      errorMessage: 'OpenRouter returned an empty response.',
    };
  }

  return {
    ok: true,
    status: 200,
    text: content,
    rawBody,
    errorMessage: '',
  };
}

async function generateWithGeminiFallback(
  options: GenerateOptions
): Promise<{ text: string; modelUsed: string; rawOpenRouterBody: string }> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }

  const ai = new GoogleGenAI({
    apiKey: geminiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const traceContext = options.traceContext || 'gemini-fallback';
  let lastErr = 'Failed to generate content with Gemini.';

  for (const model of GEMINI_FALLBACK_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: options.prompt.trim(),
          config: {
            systemInstruction: options.systemInstruction.trim(),
            ...(options.jsonMode ? { responseMimeType: 'application/json' } : {}),
          },
        });

        const text = typeof response.text === 'string' ? response.text.trim() : '';
        if (text.length > 0) {
          return {
            text,
            modelUsed: model,
            rawOpenRouterBody: JSON.stringify({ provider: 'gemini', model, textLength: text.length }),
          };
        }

        lastErr = `Gemini model (${model}) returned an empty response.`;
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err);
        if (lastErr.includes('API_KEY_INVALID') || lastErr.includes('PERMISSION_DENIED')) {
          throw new Error(`GEMINI_AUTH_ERROR: ${lastErr}`);
        }
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
      }
    }
  }

  throw new Error(lastErr);
}

export async function generateWithGemma(
  options: GenerateOptions
): Promise<{ text: string; modelUsed: string; rawOpenRouterBody: string }> {
  const traceContext = options.traceContext || 'openrouter';
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());

  if (!apiKey) {
    if (hasGeminiKey) {
      return generateWithGeminiFallback(options);
    }
    throw new Error(
      'OPENROUTER_API_KEY is not configured in the server environment.'
    );
  }

  const jsonNotice = options.jsonMode
    ? '\n\nIMPORTANT: Return ONLY a single valid JSON object. Do not include markdown fences, comments, or extra prose.'
    : '';

  // Combine instructions into the user turn for maximum compatibility across Gemma free-tier backends
  const combinedPrompt = `${options.systemInstruction.trim()}${jsonNotice}\n\n---\n\n${options.prompt.trim()}`;
  const temperature = options.temperature ?? (options.jsonMode ? 0.3 : 0.6);
  const maxTokens = options.maxTokens ?? 8192;

  const candidates = getGemmaModelCandidates();
  let lastError = 'Failed to reach OpenRouter free tier.';
  let lastStatus = 500;

  for (const model of candidates) {
    let result = await callOpenRouter(
      apiKey,
      model,
      combinedPrompt,
      Boolean(options.jsonMode),
      true,
      temperature,
      maxTokens,
      traceContext
    );

    // Retry without strict response_format or reasoning flag if an upstream free model rejects either parameter
    if (!result.ok && result.status === 400) {
      result = await callOpenRouter(
        apiKey,
        model,
        combinedPrompt,
        false,
        false,
        temperature,
        maxTokens,
        traceContext
      );
    }

    // If response_format caused an empty content response, retry once without response_format
    if (!result.ok && result.status === 502 && options.jsonMode) {
      result = await callOpenRouter(
        apiKey,
        model,
        combinedPrompt,
        false,
        true,
        temperature,
        maxTokens,
        traceContext
      );
    }

    if (result.ok && typeof result.text === 'string' && result.text.trim().length > 0) {
      return {
        text: result.text.trim(),
        modelUsed: model,
        rawOpenRouterBody: result.rawBody,
      };
    }

    lastError = result.ok
      ? 'OpenRouter returned an empty response.'
      : result.errorMessage;
    lastStatus = result.ok ? 502 : result.status;

    // Unauthorized/invalid key should stop OpenRouter retries immediately
    if (result.status === 401 || result.status === 403) {
      break;
    }
  }

  if (hasGeminiKey) {
    try {
      return await generateWithGeminiFallback(options);
    } catch (geminiErr) {
      console.error(`[${traceContext}] AI execution failed across OpenRouter and Gemini:`, geminiErr);
      throw geminiErr;
    }
  }

  if (lastStatus === 401 || lastStatus === 403) {
    throw new Error(`OPENROUTER_AUTH_ERROR: ${lastError}`);
  }
  if (lastStatus === 429) {
    throw new Error(`OPENROUTER_RATE_LIMIT: ${lastError}`);
  }
  if (lastStatus === 502) {
    throw new Error(`OPENROUTER_EMPTY_RESPONSE: ${lastError}`);
  }

  throw new Error(lastError);
}
