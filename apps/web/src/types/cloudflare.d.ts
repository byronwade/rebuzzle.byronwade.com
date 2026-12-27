/** Runtime API provided by Cloudflare Workers (not available in the browser). */
interface Ai {
  run: (...args: never[]) => Promise<unknown>;
}

declare module "cloudflare:workers" {
  export function waitUntil(promise: Promise<unknown>): void;
  export const env: {
    AI?: Ai;
  };
}
