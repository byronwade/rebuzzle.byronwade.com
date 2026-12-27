/** Framework-independent SEO data shared by page metadata factories. */
export interface Metadata {
  title?: string | { default?: string; template?: string; absolute?: string };
  description?: string;
  keywords?: string[];
  metadataBase?: URL;
  alternates?: { canonical?: string; languages?: Record<string, string> };
  openGraph?: Record<string, any>;
  twitter?: Record<string, any>;
  robots?: string | { index?: boolean; follow?: boolean; [key: string]: unknown };
  [key: string]: unknown;
}
export type Viewport = Record<string, unknown>;
export namespace MetadataRoute {
  export type Sitemap = {
    url: string;
    lastModified?: Date | string;
    changeFrequency?: string;
    priority?: number;
  }[];
  export type Robots = {
    rules: { userAgent: string; allow?: string; disallow?: string[] }[];
    sitemap: string;
  };
}
export function metadataHead(metadata: Metadata = {}) {
  const title =
    typeof metadata.title === "string"
      ? metadata.title
      : (metadata.title?.absolute ?? metadata.title?.default);
  const meta: Record<string, string>[] = [];
  if (title) meta.push({ title });
  if (metadata.description) meta.push({ name: "description", content: metadata.description });
  if (metadata.keywords?.length)
    meta.push({ name: "keywords", content: metadata.keywords.join(", ") });
  if (metadata.robots)
    meta.push({
      name: "robots",
      content:
        typeof metadata.robots === "string"
          ? metadata.robots
          : `${metadata.robots.index === false ? "noindex" : "index"},${metadata.robots.follow === false ? "nofollow" : "follow"}`,
    });
  for (const [prefix, value] of [
    ["og", metadata.openGraph],
    ["twitter", metadata.twitter],
  ] as const) {
    if (!value) continue;
    for (const [key, item] of Object.entries(value)) {
      if (
        ["title", "description", "url", "type", "card", "siteName", "locale"].includes(key) &&
        typeof item === "string"
      )
        meta.push({
          [prefix === "og" ? "property" : "name"]:
            `${prefix}:${key === "siteName" ? "site_name" : key}`,
          content: item,
        });
    }
    for (const item of value.images ?? [])
      meta.push({
        [prefix === "og" ? "property" : "name"]: `${prefix}:image`,
        content: typeof item === "string" ? item : item.url,
      });
  }
  return {
    meta,
    links: metadata.alternates?.canonical
      ? [{ rel: "canonical", href: metadata.alternates.canonical }]
      : [],
  };
}
