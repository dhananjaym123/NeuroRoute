import 'dotenv/config';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export const MODEL_IDS = {
  small: 'gemini-3.5-flash-lite',
  medium: 'gemini-3.5-flash',
  heavy: 'gemini-3.5-flash',
  embedding: 'gemini-embedding-001',
} as const;

export const MODEL_PRICING_PER_1M: Record<
  string,
  { input: number; output: number; thinking: number; label: string }
> = {
  'gemini-3.5-flash-lite': {
    input: 0.075,
    output: 0.30,
    thinking: 0.30,
    label: 'Gemini 3.5 Flash-Lite (Small)',
  },
  'gemini-3.1-flash-lite': {
    input: 0.075,
    output: 0.30,
    thinking: 0.30,
    label: 'Gemini 3.1 Flash-Lite (Fallback)',
  },
  'gemini-3.5-flash': {
    input: 0.15,
    output: 0.60,
    thinking: 3.50,
    label: 'Gemini 3.5 Flash (Balanced)',
  },
  'gemini-3.5-flash:thinking': {
    input: 0.15,
    output: 0.60,
    thinking: 3.50,
    label: 'Gemini 3.5 Flash Thinking (Deep)',
  },
  'gemini-3-flash-preview': {
    input: 0.15,
    output: 0.60,
    thinking: 3.50,
    label: 'Gemini 3 Flash Preview',
  },
  'gemini-3-flash-preview:thinking': {
    input: 0.15,
    output: 0.60,
    thinking: 3.50,
    label: 'Gemini 3 Flash Preview Thinking',
  },
  'gemini-embedding-001': {
    input: 0.02,
    output: 0.0,
    thinking: 0.0,
    label: 'Gemini Embedding 001',
  },
};

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GenerateOptions {
  model: string;
  parts: GeminiPart[];
  systemInstruction?: string;
  thinkingBudget?: number;
  includeThoughts?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: 'text/plain' | 'application/json';
}

export interface GenerateResult {
  text: string;
  thoughts?: string;
  latencyMs: number;
  promptTokens: number;
  candidatesTokens: number;
  thinkingTokens: number;
  costUsd: number;
  model: string;
}

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('GEMINI_API_KEY is missing in environment variables.');
  }
  return key;
}

export function computeCostUsd(
  pricingKey: string,
  promptTokens: number,
  candidatesTokens: number,
  thinkingTokens = 0
): number {
  const rates =
    MODEL_PRICING_PER_1M[pricingKey] ?? MODEL_PRICING_PER_1M['gemini-3.5-flash'];
  const inCost = (promptTokens / 1_000_000) * rates.input;
  const outCost = (candidatesTokens / 1_000_000) * rates.output;
  const thinkCost = (thinkingTokens / 1_000_000) * rates.thinking;
  return Number((inCost + outCost + thinkCost).toFixed(7));
}

const THINKING_MODELS = new Set(['gemini-3.5-flash', 'gemini-3-flash-preview']);

const MODEL_FALLBACKS: Record<string, string[]> = {
  'gemini-3.5-flash': [
    'gemini-3.5-flash',
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ],
  'gemini-3-flash-preview': [
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ],
  'gemini-3.5-flash-lite': [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
  ],
};

const modelCooldownUntil = new Map<string, number>();

class NonRetryableGeminiError extends Error {}

function parseRetryDelaySeconds(errText: string): number | null {
  const match = errText.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (!match) return null;
  const secs = Math.ceil(Number(match[1]));
  return Number.isFinite(secs) && secs > 0 ? secs : null;
}

function isDailyOrZeroQuota(errText: string): boolean {
  if (/PerDay|limit:\s*0\b/i.test(errText)) return true;
  const delaySec = parseRetryDelaySeconds(errText);
  return delaySec !== null && delaySec > 30;
}

function buildModelCandidates(requested: string): string[] {
  const chain = MODEL_FALLBACKS[requested] ?? [requested];
  const now = Date.now();
  const ready = chain.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  return ready.length > 0 ? ready : chain;
}

export async function generateContent(opts: GenerateOptions): Promise<GenerateResult> {
  const key = getApiKey();
  const candidates = buildModelCandidates(opts.model);
  let lastError: Error | null = null;

  for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
    const candidateModel = candidates[cIdx];

    const generationConfig: Record<string, unknown> = {
      temperature: opts.temperature ?? 0.3,
      maxOutputTokens: opts.maxOutputTokens ?? 2048,
    };

    if (opts.responseMimeType) {
      generationConfig.responseMimeType = opts.responseMimeType;
    }

    const useThinking =
      typeof opts.thinkingBudget === 'number' && THINKING_MODELS.has(candidateModel);
    if (useThinking) {
      generationConfig.thinkingConfig = {
        thinkingBudget: opts.thinkingBudget,
        includeThoughts: Boolean(opts.includeThoughts),
      };
    }

    const body: Record<string, unknown> = {
      contents: [{ role: 'user', parts: opts.parts }],
      generationConfig,
    };

    if (opts.systemInstruction) {
      body.systemInstruction = { parts: [{ text: opts.systemInstruction }] };
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      const attemptStart = performance.now();
      try {
        const res = await fetch(
          `${GEMINI_API_BASE}/${candidateModel}:generateContent?key=${key}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        );

        if (!res.ok) {
          const errText = await res.text();
          if (res.status === 404) {
            modelCooldownUntil.set(candidateModel, Date.now() + 60 * 60_000);
            lastError = new Error(`Gemini API 404 (${candidateModel}): ${errText.slice(0, 260)}`);
            break;
          }
          if (res.status === 429) {
            const delaySec = parseRetryDelaySeconds(errText);
            if (isDailyOrZeroQuota(errText)) {
              const cooldownMs = Math.min(60 * 60_000, Math.max(60_000, (delaySec ?? 600) * 1000));
              modelCooldownUntil.set(candidateModel, Date.now() + cooldownMs);
              lastError = new Error(`Gemini API 429 (${candidateModel}): ${errText.slice(0, 260)}`);
              break;
            }
            const hasMoreFallbacks = cIdx < candidates.length - 1;
            if (!hasMoreFallbacks && attempt === 0) {
              const waitMs = Math.min(18_000, (delaySec ?? 4) * 1000 + 400);
              await new Promise((r) => setTimeout(r, waitMs));
              continue;
            }
            modelCooldownUntil.set(candidateModel, Date.now() + ((delaySec ?? 15) * 1000));
            lastError = new Error(`Gemini API 429 (${candidateModel}): ${errText.slice(0, 260)}`);
            break;
          }
          if (res.status >= 500 && attempt === 0) {
            await new Promise((r) => setTimeout(r, 400));
            continue;
          }
          throw new NonRetryableGeminiError(
            `Gemini API ${res.status} (${candidateModel}): ${errText.slice(0, 280)}`
          );
        }

        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string; thought?: boolean }> };
          }>;
          usageMetadata?: {
            promptTokenCount?: number;
            candidatesTokenCount?: number;
            thoughtsTokenCount?: number;
          };
        };

        const latencyMs = Math.round(performance.now() - attemptStart);
        const rawParts = data.candidates?.[0]?.content?.parts ?? [];
        const thoughts = rawParts
          .filter((p) => p.thought && p.text)
          .map((p) => p.text)
          .join('\n')
          .trim();
        const text = rawParts
          .filter((p) => !p.thought && p.text)
          .map((p) => p.text)
          .join('\n')
          .trim();

        const usage = data.usageMetadata ?? {};
        const promptTokens = usage.promptTokenCount ?? 0;
        const candidatesTokens = usage.candidatesTokenCount ?? 0;
        const thinkingTokens = usage.thoughtsTokenCount ?? 0;
        const pricingKey =
          (thinkingTokens > 0 || ((opts.thinkingBudget ?? 0) > 0 && useThinking)) &&
          MODEL_PRICING_PER_1M[`${candidateModel}:thinking`]
            ? `${candidateModel}:thinking`
            : candidateModel;

        const costUsd = computeCostUsd(
          pricingKey,
          promptTokens,
          candidatesTokens,
          thinkingTokens
        );

        return {
          text,
          thoughts: thoughts || undefined,
          latencyMs,
          promptTokens,
          candidatesTokens,
          thinkingTokens,
          costUsd,
          model: candidateModel,
        };
      } catch (err) {
        if (err instanceof NonRetryableGeminiError) {
          throw err;
        }
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 350));
        }
      }
    }
  }

  throw lastError ?? new Error('Gemini generateContent failed across all fallback models');
}

const embeddingCache = new Map<string, number[]>();

export async function embedText(text: string): Promise<{
  embedding: number[];
  latencyMs: number;
  tokens: number;
  costUsd: number;
  cached: boolean;
}> {
  const normalized = text.trim();
  const cachedVec = embeddingCache.get(normalized);
  if (cachedVec) {
    return {
      embedding: cachedVec,
      latencyMs: 1,
      tokens: 0,
      costUsd: 0,
      cached: true,
    };
  }

  const key = getApiKey();
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const t0 = performance.now();
    const res = await fetch(
      `${GEMINI_API_BASE}/${MODEL_IDS.embedding}:embedContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: { parts: [{ text: normalized }] },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      if (res.status === 429 && !isDailyOrZeroQuota(errText) && attempt < 2) {
        const delaySec = parseRetryDelaySeconds(errText);
        const waitMs = Math.min(20_000, (delaySec ?? (attempt === 0 ? 4 : 10)) * 1000 + 400);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      if (res.status >= 500 && attempt < 2) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
      lastError = new Error(`Embedding API ${res.status}: ${errText.slice(0, 250)}`);
      throw lastError;
    }

    const data = (await res.json()) as {
      embedding?: { values?: number[] };
    };
    const values = data.embedding?.values ?? [];
    embeddingCache.set(normalized, values);

    const latencyMs = Math.round(performance.now() - t0);
    const approxTokens = Math.max(1, Math.ceil(normalized.length / 4));
    const costUsd = computeCostUsd(MODEL_IDS.embedding, approxTokens, 0, 0);

    return {
      embedding: values,
      latencyMs,
      tokens: approxTokens,
      costUsd,
      cached: false,
    };
  }

  throw lastError ?? new Error('Embedding API failed');
}

export function extractJson<T>(raw: string): T {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  const jsonSlice = start >= 0 && end > start ? candidate.slice(start, end + 1) : candidate;
  return JSON.parse(jsonSlice) as T;
}
