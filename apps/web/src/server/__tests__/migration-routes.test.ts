import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import inventory from "../../../migration-routes.json";

it("preserves every baseline URL and HTTP method in a file route", () => {
  const directory = join(process.cwd(), "src/routes");
  const sources = readdirSync(directory)
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => readFileSync(join(directory, name), "utf8"));
  const normalized = (id: string) =>
    id.replaceAll("_", "").replaceAll("[lazy]", "lazy").replaceAll("[.]", ".");
  const byURL = new Map(
    sources.flatMap((source) => {
      const match = source.match(/createFileRoute\(["'](.*?)["']\)/);
      return match ? [[normalized(match[1]!), source] as const] : [];
    })
  );
  expect(inventory.pages).toHaveLength(31);
  expect(inventory.api).toHaveLength(123);
  for (const entry of [...inventory.pages, ...inventory.api])
    expect(byURL.has(entry.url)).toBe(true);
  for (const entry of inventory.api)
    for (const method of entry.methods)
      expect(byURL.get(entry.url)).toMatch(new RegExp(`\\b${method}:`));
  expect(sources.join("\n")).not.toMatch(/(?:from|import\()\s*["']next(?:[/'"])/);
});
