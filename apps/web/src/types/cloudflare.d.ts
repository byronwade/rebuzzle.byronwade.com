/** Runtime API provided by Cloudflare Workers (not available in the browser). */
declare module "cloudflare:workers" {
  export function waitUntil(promise: Promise<unknown>): void;
}
