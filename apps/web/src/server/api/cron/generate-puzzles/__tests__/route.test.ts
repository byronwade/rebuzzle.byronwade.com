import { readFileSync } from "node:fs";
import path from "node:path";
import { CRON_ROUTES } from "@/server/scheduled";

const checkDatabaseHealth = jest.fn().mockResolvedValue({ healthy: true });
jest.mock("@/db/mongodb", () => ({ checkDatabaseHealth }));
jest.mock("@/lib/env", () => ({ getAppUrl: () => "https://unrelated.example" }));

import { GET } from "../route";

it("schedules daily puzzle generation in the deployed repository-root configuration", () => {
  const configuration = JSON.parse(
    readFileSync(path.resolve(process.cwd(), "wrangler.jsonc"), "utf8")
  );
  expect(configuration.triggers.crons).toContain("0 0 * * *");
  expect(CRON_ROUTES["0 0 * * *"]).toEqual(["/api/cron/generate-puzzles"]);
});

it("requests puzzle generation without publishing unrelated blog content", async () => {
  const originalFetch = global.fetch;
  const originalSecret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "cron-test";
  let forwardedBody: unknown;
  let forwardedUrl: unknown;
  global.fetch = jest.fn(async (_url, options) => {
    forwardedUrl = _url;
    forwardedBody = JSON.parse(String(options?.body));
    return new Response(JSON.stringify({ success: true, puzzle: { success: true } }));
  });
  try {
    const response = await GET(
      new Request("https://rebuzzle.test/api/cron/generate-puzzles", {
        headers: { authorization: "Bearer cron-test" },
      })
    );
    expect(response.status).toBe(200);
    expect(String(forwardedUrl)).toBe("https://rebuzzle.test/api/workflows/daily-content");
    expect(forwardedBody).toMatchObject({ triggeredBy: "cron", puzzlesOnly: true });
  } finally {
    global.fetch = originalFetch;
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
  }
});
