/**
 * AI Configuration — Cloudflare Workers AI
 *
 * All model calls use the Worker `AI` binding (`env.AI`). No Vercel AI Gateway
 * keys or third-party provider API keys are required.
 */

import { BLIND_SOLVE_REQUIRED_VOTES } from "./puzzle-agent/quality-contract";

const FAST_MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
const SMART_MODEL = "@cf/zai-org/glm-4.7-flash";
const CREATIVE_MODEL = "@cf/openai/gpt-oss-120b";
const EMBEDDING_MODEL = "@cf/baai/bge-m3";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const VISION_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";
const VISION_MODEL_SECONDARY = "@cf/meta/llama-4-scout-17b-16e-instruct";
const VISION_MODEL_TERTIARY = "@cf/mistralai/mistral-small-3.1-24b-instruct";

const VISION_RECOGNITION_MODELS = Array.from(
  new Set([
    process.env.REBUZZLE_VISION_MODEL_PRIMARY || VISION_MODEL,
    process.env.REBUZZLE_VISION_MODEL_SECONDARY || VISION_MODEL_SECONDARY,
    process.env.REBUZZLE_VISION_MODEL_TERTIARY || VISION_MODEL_TERTIARY,
  ])
);

export const AI_CONFIG = {
  defaultProvider: "workers-ai" as const,

  models: {
    workersAi: {
      fast: FAST_MODEL,
      smart: SMART_MODEL,
      creative: CREATIVE_MODEL,
    },
    /** @deprecated Use `models.workersAi`. Kept so leftover callers keep compiling. */
    gateway: {
      fast: FAST_MODEL,
      smart: SMART_MODEL,
      creative: CREATIVE_MODEL,
    },
    fallbacks: {
      workersAi: {
        fast: [FAST_MODEL, SMART_MODEL, CREATIVE_MODEL],
        smart: [SMART_MODEL, CREATIVE_MODEL, FAST_MODEL],
        creative: [CREATIVE_MODEL, SMART_MODEL, FAST_MODEL],
      },
      gateway: {
        fast: [FAST_MODEL, SMART_MODEL, CREATIVE_MODEL],
        smart: [SMART_MODEL, CREATIVE_MODEL, FAST_MODEL],
        creative: [CREATIVE_MODEL, SMART_MODEL, FAST_MODEL],
      },
    },
  },

  embeddings: {
    workersAi: EMBEDDING_MODEL,
    gateway: EMBEDDING_MODEL,
    fallbackChain: [EMBEDDING_MODEL],
  },

  image: {
    workersAi: IMAGE_MODEL,
  },

  /** Eve / ToolLoopAgent puzzle generation */
  puzzleAgent: {
    // Prefer creative-tier models for wordplay; override with EVE_PUZZLE_MODEL
    model: process.env.EVE_PUZZLE_MODEL || CREATIVE_MODEL,
    // Research/compose/hints plus one repair pass; publication gates run host-side.
    maxSteps: 10,
    qualityThreshold: 74,
    minFunScore: 68,
    maxAttempts: 4,
    /**
     * Apex engine — multi-candidate tournament with critique + player sim.
     * Disable with EVE_APEX_ENGINE=0
     */
    apex: {
      enabled: process.env.EVE_APEX_ENGINE !== "0" && process.env.EVE_APEX_ENGINE !== "false",
      // Two candidates preserve a real tournament while bounding the expensive
      // screenshot consensus fan-out. Operators can explicitly raise this to 5.
      candidateCount: Math.max(2, Math.min(5, Number(process.env.EVE_APEX_CANDIDATES || 2) || 2)),
      minRubricOverall: Math.max(
        70,
        Math.min(95, Number(process.env.EVE_APEX_MIN_RUBRIC || 78) || 78)
      ),
      critiqueEnabled: process.env.EVE_APEX_CRITIQUE !== "0",
      playerSimEnabled: process.env.EVE_APEX_PLAYER_SIM !== "0",
    },
  },

  /**
   * Live web research (Cloudflare Web Search via the AI binding).
   * Disable with REBUZZLE_RESEARCH=0. Off under Jest unless explicitly set to 1.
   */
  research: {
    enabled:
      process.env.REBUZZLE_RESEARCH === "1" ||
      (process.env.NODE_ENV !== "test" &&
        process.env.REBUZZLE_RESEARCH !== "0" &&
        process.env.REBUZZLE_RESEARCH !== "false"),
    provider: (["ceramic", "exa", "linkup"].includes(process.env.REBUZZLE_RESEARCH_PROVIDER ?? "")
      ? process.env.REBUZZLE_RESEARCH_PROVIDER
      : "ceramic") as "ceramic" | "exa" | "linkup",
    // Plan → search → follow-up search → finish. Each step may batch queries.
    maxSearchSteps: Math.max(
      1,
      Math.min(6, Number(process.env.REBUZZLE_RESEARCH_MAX_STEPS || 3) || 3)
    ),
    maxResultsPerSearch: 6,
    maxSources: 14,
    timeoutMs: 60_000,
    cacheTtlMs: 7 * 24 * 60 * 60 * 1000,
    /** Research Apex answer seeds and swap out ones the evidence says to avoid. */
    seedGate: process.env.REBUZZLE_RESEARCH_SEED_GATE !== "0",
    maxSeedReplacements: 3,
    /** Seeds still unresearched after this are generated without a brief. */
    seedDeadlineMs: 35_000,
  },

  /** Pixel-level blind recognition gate for generated pictograms. */
  visualRecognition: {
    models: VISION_RECOGNITION_MODELS,
    minConfidence: Math.max(
      0.5,
      Math.min(0.95, Number(process.env.REBUZZLE_VISION_MIN_CONFIDENCE || 0.68) || 0.68)
    ),
    requiredVotes: BLIND_SOLVE_REQUIRED_VOTES,
    boardEnabled: process.env.REBUZZLE_BOARD_VISION_GATE !== "0",
  },

  generation: {
    temperature: {
      factual: 0.3,
      balanced: 0.7,
      // Slightly lower than 0.9 — more coherent wordplay, less random emoji salad
      creative: 0.82,
    },
    maxTokens: {
      short: 256,
      medium: 1024,
      long: 2048,
      blog: 4000,
    },
  },

  rateLimits: {
    requestsPerMinute: 60,
    requestsPerHour: 1000,
    requestsPerDay: 10_000,
  },

  cache: {
    enabled: true,
    ttl: {
      puzzleGeneration: 24 * 60 * 60,
      validation: 60 * 60,
      hints: 12 * 60 * 60,
    },
  },

  timeouts: {
    default: 45_000,
    streaming: 90_000,
    agent: 120_000,
  },

  retry: {
    maxAttempts: 3,
    initialDelay: 1000,
    maxDelay: 10_000,
    backoffMultiplier: 2,
  },
} as const;

const LEGACY_GATEWAY_MODEL_MAP: Record<string, string> = {
  "google/gemini-2.5-flash-lite": FAST_MODEL,
  "google/gemini-3-flash": SMART_MODEL,
  "google/gemini-2.5-flash": SMART_MODEL,
  "google/gemini-2.5-pro": SMART_MODEL,
  "openai/gpt-5.6-luna": CREATIVE_MODEL,
  "openai/gpt-5.4": SMART_MODEL,
  "anthropic/claude-sonnet-4.6": SMART_MODEL,
  "xai/grok-4.1-fast-non-reasoning": FAST_MODEL,
  "google/gemini-embedding-001": EMBEDDING_MODEL,
  "google/imagen-4.0-fast-generate-001": IMAGE_MODEL,
  "openai/gpt-image-1": IMAGE_MODEL,
  "black-forest-labs/flux-1.1-pro": IMAGE_MODEL,
};

/** Map leftover Vercel AI Gateway ids onto Workers AI `@cf/` models. */
export function resolveWorkersAiModelId(modelId: string): string {
  const trimmed = modelId.trim();
  if (trimmed.startsWith("@cf/")) return trimmed;
  return LEGACY_GATEWAY_MODEL_MAP[trimmed] ?? SMART_MODEL;
}

export function validateApiKeys(): {
  valid: boolean;
  missing: string[];
  provider: string;
} {
  // Workers AI authenticates via the `AI` binding, not API keys.
  return {
    valid: true,
    missing: [],
    provider: "workers-ai",
  };
}

export const isDevelopment = process.env.NODE_ENV === "development";
export const isProduction = process.env.NODE_ENV === "production";

export const AI_FEATURES = {
  dynamicPuzzleGeneration: process.env.AI_PUZZLE_GENERATION === "true",
  smartValidation: process.env.AI_SMART_VALIDATION === "true",
  dynamicHints: process.env.AI_DYNAMIC_HINTS === "true",
  difficultyAdjustment: process.env.AI_DIFFICULTY_ADJUSTMENT === "true",
  contentModeration: process.env.AI_CONTENT_MODERATION === "true",
} as const;
