/** Jest stand-in for `cloudflare:workers` (no Worker runtime in unit tests). */
export function waitUntil(_promise: Promise<unknown>): void {}
export const env: { AI?: unknown } = {};
