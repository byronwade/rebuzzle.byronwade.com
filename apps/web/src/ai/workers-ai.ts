/**
 * Cloudflare Workers AI diagnostics and configuration guards.
 *
 * Production uses the `AI` binding on the Worker. No Vercel AI Gateway keys
 * or OIDC tokens are required.
 */

import { getWorkersAiBinding, isWorkersAiAvailable } from "./binding";

export const WORKERS_AI_MISSING_MESSAGE =
  "Cloudflare Workers AI is not available. Deploy with an `AI` binding in wrangler.jsonc " +
  "(ai.binding = \"AI\"), or run `pnpm --filter @rebuzzle/web dev` so Wrangler injects env.AI. " +
  "Node scripts outside the Worker runtime cannot call Workers AI.";

export type WorkersAIAuthPath = "binding" | "missing";

export interface WorkersAIDiagnostics {
  provider: "workers-ai";
  bindingAvailable: boolean;
  authPath: WorkersAIAuthPath;
  /** True when a Workers AI call should be able to run. */
  likelyConfigured: boolean;
}

export function getWorkersAIDiagnostics(): WorkersAIDiagnostics {
  const bindingAvailable = isWorkersAiAvailable();
  return {
    provider: "workers-ai",
    bindingAvailable,
    authPath: bindingAvailable ? "binding" : "missing",
    likelyConfigured: bindingAvailable,
  };
}

export function formatWorkersAIError(diagnostics?: WorkersAIDiagnostics): string {
  const d = diagnostics ?? getWorkersAIDiagnostics();
  if (d.bindingAvailable) {
    return "Workers AI request failed. Check the AI binding on this Worker and Workers AI availability.";
  }
  return WORKERS_AI_MISSING_MESSAGE;
}

export function isWorkersAIError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const name = error instanceof Error ? error.name : "";
  return (
    name === "CloudflareAIError" ||
    /workers ai is not available/i.test(message) ||
    /ai binding/i.test(message) ||
    /env\.ai/i.test(message)
  );
}

export function assertWorkersAIConfigured(): void {
  const d = getWorkersAIDiagnostics();
  if (!d.likelyConfigured) {
    throw new Error(formatWorkersAIError(d));
  }
}

export type WorkersAIProbeResult =
  | { ok: true; diagnostics: WorkersAIDiagnostics }
  | { ok: false; diagnostics: WorkersAIDiagnostics; error: string };

/** Fast check that the `AI` binding is present. Does not spend inference. */
export function probeWorkersAI(): WorkersAIProbeResult {
  const diagnostics = getWorkersAIDiagnostics();
  if (!diagnostics.likelyConfigured) {
    return {
      ok: false,
      diagnostics,
      error: formatWorkersAIError(diagnostics),
    };
  }
  return { ok: true, diagnostics };
}

/** Structural check used by health: the binding object exists and can run. */
export function workersAiBindingHealthy(): boolean {
  const binding = getWorkersAiBinding();
  return Boolean(binding && typeof binding.run === "function");
}
