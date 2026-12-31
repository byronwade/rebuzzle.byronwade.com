type Entry = { value: unknown; expires: number; tags: string[] };
const entries = new Map<string, Entry>();
/** Cache only settled public data. Never share request-owned I/O promises. */
export async function cachedPublicData<T>(
  key: string,
  ttlSeconds: number,
  tags: string[],
  load: () => Promise<T>,
  expiresAt?: (value: T) => number
): Promise<T> {
  const found = entries.get(key);
  if (found && found.expires > Date.now()) return structuredClone(found.value) as T;
  const value = await load();
  // Publication may follow a miss immediately, including in another isolate.
  if (value == null) return value;
  if (entries.size >= 200) entries.delete(entries.keys().next().value!);
  entries.set(key, {
    value: structuredClone(value),
    expires: Math.min(Date.now() + ttlSeconds * 1000, expiresAt?.(value) ?? Infinity),
    tags,
  });
  return value;
}
/** Invalidate this isolate's bounded data cache; CDN documents expire after 60 seconds. */
export function revalidateTag(tag: string, _profile?: string) {
  for (const [key, entry] of entries) if (entry.tags.includes(tag)) entries.delete(key);
}
