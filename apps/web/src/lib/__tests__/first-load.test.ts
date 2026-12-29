import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const ROOT = process.cwd();
const IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?"([^"]+)"/gm;

/** The source file behind an import, or null for a package. */
function resolve(from: string, id: string): string | null {
  const base = id.startsWith("@/")
    ? join(ROOT, "src", id.slice(2))
    : id.startsWith(".")
      ? join(dirname(from), id)
      : null;
  if (!base) return null;
  return (
    [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find(
      (path) => /\.tsx?$/.test(path) && existsSync(path)
    ) ?? null
  );
}

/** Everything a page downloads before it can run: each import that isn't lazy or type-only. */
function firstLoad(entry: string): string[] {
  const seen = new Set<string>();
  const packages = new Set<string>();
  const queue = [join(ROOT, entry)];
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(file, "utf8");
    // The build cuts a server function down to a request, and its imports go with it.
    if (source.includes("createServerFn(")) continue;
    for (const [, id = ""] of source.matchAll(IMPORT)) {
      const path = resolve(file, id);
      if (path) queue.push(path);
      else if (!id.startsWith(".") && !id.startsWith("@/")) packages.add(id);
    }
  }
  return [...packages, ...[...seen].map((file) => relative(ROOT, file).replaceAll("\\", "/"))];
}

describe("what a page downloads before it can run", () => {
  const heavy = [
    /^zod$/,
    /^cmdk$/,
    /^canvas-confetti$/,
    /^mongodb$/,
    /^ai$|^@ai-sdk\//,
    /^src\/ai\/config\//,
    /^src\/db\//,
    // Names and sentences come from the server, so every rule can stay there.
    /^src\/lib\/progression\/(catalogue|engine|load|service)\.ts$/,
    /^src\/lib\/achievements\//,
  ];

  it.each([
    "src/routes/__root.tsx",
    "src/routes/index.tsx",
    "src/routes/achievements.tsx",
    "src/routes/profile.tsx",
  ])("%s leaves the heavy parts out", (route) => {
    const files = firstLoad(route);
    // The walk has to have gone somewhere for the next line to mean anything.
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((file) => heavy.some((rule) => rule.test(file)))).toEqual([]);
  });

  it("would notice them", () => {
    expect(firstLoad("src/ai/puzzle-agent/visual/canonical-contract.ts")).toContain("zod");
  });
});
