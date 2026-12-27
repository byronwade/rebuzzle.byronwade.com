/**
 * AI Client — Cloudflare Workers AI
 *
 * All model calls use the Worker `AI` binding via `createAI`.
 * No Vercel AI Gateway keys or OIDC tokens are required.
 */

import { createAI, type CloudflareLanguageModelId } from "agents/models/ai-sdk";
import { generateText, type LanguageModel, Output, streamText } from "ai";
import type { z } from "zod";
import { getWorkersAiBinding } from "./binding";
import { AI_CONFIG, resolveWorkersAiModelId, validateApiKeys } from "./config";
import { AIProviderError, isHardAIBudgetError, parseAIError, QuotaExceededError } from "./errors";
import { enforceQuota } from "./quota-manager";
import {
  assertWorkersAIConfigured,
  formatWorkersAIError,
  getWorkersAIDiagnostics,
  isWorkersAIError,
  probeWorkersAI,
  WORKERS_AI_MISSING_MESSAGE,
} from "./workers-ai";

export type ModelTier = "fast" | "smart" | "creative";

export {
  assertWorkersAIConfigured,
  formatWorkersAIError,
  getWorkersAIDiagnostics,
  isWorkersAIError,
  probeWorkersAI,
  WORKERS_AI_MISSING_MESSAGE,
};

/** @deprecated Use assertWorkersAIConfigured. */
export const ensureGatewayKey = assertWorkersAIConfigured;
/** @deprecated Use assertWorkersAIConfigured. */
export const assertGatewayAuthConfigured = assertWorkersAIConfigured;
/** @deprecated Use probeWorkersAI. */
export const probeGatewayAuth = probeWorkersAI;
/** @deprecated Use getWorkersAIDiagnostics. */
export const getGatewayAuthDiagnostics = getWorkersAIDiagnostics;
/** @deprecated Use formatWorkersAIError. */
export const formatGatewayAuthError = formatWorkersAIError;
/** @deprecated Use isWorkersAIError. */
export const isGatewayAuthError = isWorkersAIError;

export type WorkersAIProvider = ReturnType<typeof createAI>;

/** Shared Workers AI provider over `env.AI`. */
export function getWorkersAI(): WorkersAIProvider {
  const binding = getWorkersAiBinding();
  if (!binding) {
    throw new Error(WORKERS_AI_MISSING_MESSAGE);
  }
  return createAI({ binding: binding as never });
}

/** @deprecated Use getWorkersAI. */
export const getAiGateway = getWorkersAI;

function asLanguageModelId(modelId: string): CloudflareLanguageModelId {
  return resolveWorkersAiModelId(modelId) as CloudflareLanguageModelId;
}

function languageModel(modelId: string): LanguageModel {
  return getWorkersAI()(asLanguageModelId(modelId));
}

/** Workers AI language model for an explicit catalog or leftover gateway id. */
export function workersAiLanguageModel(modelId: string): LanguageModel {
  return languageModel(modelId);
}

/** Resolve a Workers AI language model for a tier (primary only). */
export function getWorkersAIModel(tier: ModelTier = "smart"): LanguageModel {
  assertWorkersAIConfigured();
  const validation = validateApiKeys();
  if (!validation.valid) {
    throw new Error(`Missing API keys: ${validation.missing.join(", ")}`);
  }
  return languageModel(AI_CONFIG.models.workersAi[tier]);
}

/** @deprecated Use getWorkersAIModel. */
export const getGatewayModel = getWorkersAIModel;

/** Primary + fallback Workers AI model ids for a tier. */
export function getWorkersAIModelChain(tier: ModelTier = "smart"): string[] {
  const primary = AI_CONFIG.models.workersAi[tier];
  const fallbacks = AI_CONFIG.models.fallbacks.workersAi[tier] ?? [];
  return Array.from(new Set([primary, ...fallbacks]));
}

/** @deprecated Use getWorkersAIModelChain. */
export const getGatewayModelChain = getWorkersAIModelChain;

function workersAiProviderOptions(operation: string) {
  const safeOperation = operation
    .toLowerCase()
    .replace(/[^a-z0-9:_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return {
    cloudflare: {
      metadata: {
        app: "rebuzzle",
        operation: safeOperation || "unknown",
      },
    },
  };
}

function usageFromResult(usage: {
  inputTokens?: number;
  outputTokens?: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}): { promptTokens: number; completionTokens: number; totalTokens: number } {
  const promptTokens = usage.inputTokens ?? usage.promptTokens ?? 0;
  const completionTokens = usage.outputTokens ?? usage.completionTokens ?? 0;
  return {
    promptTokens,
    completionTokens,
    totalTokens: usage.totalTokens ?? promptTokens + completionTokens,
  };
}

function isRetryableModelError(error: unknown): boolean {
  if (isHardAIBudgetError(error)) return false;
  const parsed = parseAIError(error);
  if (parsed instanceof QuotaExceededError || parsed.code === "QUOTA_EXCEEDED") return true;
  if (parsed.code === "RATE_LIMIT" || parsed.code === "MODEL_NOT_FOUND") return true;
  if (parsed instanceof AIProviderError && parsed.statusCode === 503) return true;
  const msg = parsed.message.toLowerCase();
  return (
    msg.includes("not found") ||
    msg.includes("not supported") ||
    (msg.includes("workers ai") && msg.includes("failed"))
  );
}

/**
 * Generate text via Workers AI with tier fallbacks.
 */
export async function generateAIText(params: {
  prompt: string;
  system?: string;
  temperature?: number;
  maxTokens?: number;
  modelType?: ModelTier;
  operation?: string;
}): Promise<{
  text: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  finishReason: string;
  modelUsed?: string;
}> {
  await enforceQuota();
  assertWorkersAIConfigured();

  const tier = params.modelType ?? "smart";
  const modelsToTry = getWorkersAIModelChain(tier);
  let lastError: Error | null = null;

  for (let i = 0; i < modelsToTry.length; i++) {
    const modelId = modelsToTry[i];
    if (!modelId) continue;

    try {
      const result = await generateText({
        model: languageModel(modelId),
        prompt: params.prompt,
        system: params.system,
        temperature: params.temperature ?? AI_CONFIG.generation.temperature.balanced,
        maxOutputTokens: params.maxTokens,
        maxRetries: 0,
        providerOptions: workersAiProviderOptions(params.operation ?? "text"),
        abortSignal: AbortSignal.timeout(AI_CONFIG.timeouts.default),
      });

      return {
        text: result.text,
        usage: usageFromResult(result.usage ?? {}),
        finishReason: result.finishReason,
        modelUsed: resolveWorkersAiModelId(modelId),
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      const isLast = i === modelsToTry.length - 1;
      if (!isRetryableModelError(error) || isLast) {
        throw parseAIError(error);
      }
    }
  }

  throw lastError ?? new Error("All Workers AI models failed");
}

/**
 * Generate a structured object via Workers AI (`Output.object`).
 */
export async function generateAIObject<T>(params: {
  prompt: string;
  system?: string;
  schema: z.ZodType<T>;
  temperature?: number;
  modelType?: ModelTier;
  /** Explicit model makes exactly one provider attempt, with no tier fallbacks. */
  modelId?: string;
  operation?: string;
}): Promise<T> {
  await enforceQuota();
  assertWorkersAIConfigured();

  const tier = params.modelType ?? "smart";
  const modelsToTry = params.modelId ? [params.modelId] : getWorkersAIModelChain(tier);
  let lastError: Error | null = null;

  for (let i = 0; i < modelsToTry.length; i++) {
    const modelId = modelsToTry[i];
    if (!modelId) continue;

    try {
      const result = await generateText({
        model: languageModel(modelId),
        prompt: params.prompt,
        system: params.system,
        temperature: params.temperature ?? AI_CONFIG.generation.temperature.balanced,
        output: Output.object({ schema: params.schema }),
        maxRetries: 0,
        providerOptions: workersAiProviderOptions(params.operation ?? "structured"),
        abortSignal: AbortSignal.timeout(AI_CONFIG.timeouts.default),
      });

      if (result.output == null) {
        throw new Error("Model returned no structured output");
      }
      return result.output;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      const isLast = i === modelsToTry.length - 1;
      if (!isRetryableModelError(error) || isLast) {
        throw parseAIError(error);
      }
    }
  }

  throw lastError ?? new Error("All Workers AI models failed");
}

/**
 * Generate a structured result from rendered pixels.
 *
 * Callers provide an explicit vision model so independent judges can be used
 * without accidentally collapsing an ensemble onto one fallback model.
 */
export async function generateAIObjectFromImage<T>(params: {
  prompt: string;
  system?: string;
  schema: z.ZodType<T>;
  image: Uint8Array;
  mediaType: string;
  modelId: string;
  temperature?: number;
  operation?: string;
}): Promise<T> {
  await enforceQuota();
  assertWorkersAIConfigured();

  const result = await generateText({
    model: languageModel(params.modelId),
    system: params.system,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: params.prompt },
          { type: "file", data: params.image, mediaType: params.mediaType },
        ],
      },
    ],
    temperature: params.temperature ?? AI_CONFIG.generation.temperature.factual,
    output: Output.object({ schema: params.schema }),
    maxRetries: 0,
    providerOptions: workersAiProviderOptions(params.operation ?? "vision"),
    abortSignal: AbortSignal.timeout(AI_CONFIG.timeouts.default),
  });

  if (result.output == null) {
    throw new Error(`Vision model ${params.modelId} returned no structured output`);
  }

  return result.output;
}

/**
 * Stream text via Workers AI.
 */
export async function streamAIText(params: {
  prompt: string;
  system?: string;
  temperature?: number;
  maxTokens?: number;
  modelType?: ModelTier;
  operation?: string;
}): Promise<ReturnType<typeof streamText>> {
  await enforceQuota();
  assertWorkersAIConfigured();

  try {
    return streamText({
      model: getWorkersAIModel(params.modelType ?? "smart"),
      prompt: params.prompt,
      system: params.system,
      temperature: params.temperature ?? AI_CONFIG.generation.temperature.balanced,
      maxOutputTokens: params.maxTokens,
      maxRetries: 0,
      providerOptions: workersAiProviderOptions(params.operation ?? "stream"),
      abortSignal: AbortSignal.timeout(AI_CONFIG.timeouts.streaming),
    });
  } catch (error) {
    throw parseAIError(error);
  }
}

/** @deprecated Prefer getWorkersAIModel / Workers AI model ids. Kept for call-site compatibility. */
export function getAIProvider(): {
  getName: () => "workers-ai";
  getProvider: () => WorkersAIProvider;
  getModel: (tier?: ModelTier) => string;
  getFallbackModels: (tier?: ModelTier) => readonly string[];
  getAllModels: (tier?: ModelTier) => string[];
  getModelInstance: (tier?: ModelTier) => LanguageModel;
} {
  const provider = getWorkersAI();
  return {
    getName: () => "workers-ai" as const,
    getProvider: () => provider,
    getModel: (tier: ModelTier = "smart") => AI_CONFIG.models.workersAi[tier],
    getFallbackModels: (tier: ModelTier = "smart") =>
      AI_CONFIG.models.fallbacks.workersAi[tier] ?? [],
    getAllModels: (tier: ModelTier = "smart") => getWorkersAIModelChain(tier),
    getModelInstance: (tier: ModelTier = "smart") =>
      languageModel(AI_CONFIG.models.workersAi[tier]),
  };
}

export { AIError } from "./errors";

export async function withRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = AI_CONFIG.retry.maxAttempts
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const parsed = parseAIError(error);
      lastError = parsed;
      if (parsed.code === "QUOTA_EXCEEDED" || parsed.code === "AI_BUDGET_EXCEEDED") {
        throw parsed;
      }
      if (attempt < maxAttempts) {
        const delay = Math.min(
          AI_CONFIG.retry.initialDelay * AI_CONFIG.retry.backoffMultiplier ** (attempt - 1),
          AI_CONFIG.retry.maxDelay
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError ?? new Error("Operation failed after retries");
}
