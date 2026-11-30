const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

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
  maxTokens: number
): Promise<{ ok: boolean; status: number; text: string; errorMessage: string }> {
  const referer = process.env.APP_URL || 'http://localhost:3000';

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

  const res = await fetch(OPENROUTER_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': referer,
      'X-Title': 'QuiMo',
    },
    body: JSON.stringify(body),
  });

  const rawBody = await res.text();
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
      errorMessage: errMsg,
    };
  }

  const content = parsed?.choices?.[0]?.message?.content?.trim() || '';
  if (!content) {
    return {
      ok: false,
      status: 502,
      text: '',
      errorMessage: 'OpenRouter returned an empty response.',
    };
  }

  return {
    ok: true,
    status: 200,
    text: content,
    errorMessage: '',
  };
}

export async function generateWithGemma(
  options: GenerateOptions
): Promise<{ text: string; modelUsed: string }> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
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
      maxTokens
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
        maxTokens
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
        maxTokens
      );
    }

    if (result.ok) {
      return { text: result.text, modelUsed: model };
    }

    lastError = result.errorMessage;
    lastStatus = result.status;

    // Unauthorized/invalid key should fail immediately instead of retrying
    if (result.status === 401 || result.status === 403) {
      throw new Error(`OPENROUTER_AUTH_ERROR: ${lastError}`);
    }
  }

  if (lastStatus === 429) {
    throw new Error(`OPENROUTER_RATE_LIMIT: ${lastError}`);
  }

  throw new Error(lastError);
}
