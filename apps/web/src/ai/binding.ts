/**
 * Access the Cloudflare Workers AI binding (`env.AI`).
 *
 * In the Worker runtime this is injected by the Cloudflare Vite plugin.
 * In Jest / Node scripts the module is mocked or absent.
 */

import { env } from "cloudflare:workers";

export function getWorkersAiBinding(): Ai | undefined {
  try {
    const binding = env?.AI;
    if (binding && typeof binding.run === "function") {
      return binding;
    }
  } catch {
    // Not running inside a Worker (unit tests, Node CLI scripts).
  }
  return undefined;
}

export function isWorkersAiAvailable(): boolean {
  return Boolean(getWorkersAiBinding());
}
