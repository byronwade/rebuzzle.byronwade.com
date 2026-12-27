import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { CRON_ROUTES } from "@/server/scheduled";

jest.mock("@/lib/cron/auth", () => ({ authorizeCron: jest.fn() }));
jest.mock("@/db/daily-progress-backfill", () => ({ runJourneyProgressBackfill: jest.fn() }));

import { runJourneyProgressBackfill } from "@/db/daily-progress-backfill";
import { authorizeCron } from "@/lib/cron/auth";
import { GET } from "../route";

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(authorizeCron).mockReturnValue({ ok: true });
  jest.mocked(runJourneyProgressBackfill).mockResolvedValue({
    usersCompleted: 2,
    processed: 4,
    inserted: 1,
    skipped: 3,
    errors: 0,
  });
});

it("requires cron authorization", async () => {
  jest.mocked(authorizeCron).mockReturnValue({
    ok: false,
    response: Response.json({ success: false, error: "Unauthorized" }, { status: 401 }) as never,
  });

  const response = await GET(
    new Request("https://rebuzzle.test/api/cron/reconcile-journey-progress")
  );

  expect(response.status).toBe(401);
  expect(runJourneyProgressBackfill).not.toHaveBeenCalled();
});

it("runs only pending account reconciliations", async () => {
  const response = await GET(
    new Request("https://rebuzzle.test/api/cron/reconcile-journey-progress")
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    success: true,
    usersCompleted: 2,
    processed: 4,
    inserted: 1,
    skipped: 3,
    errors: 0,
  });
  expect(runJourneyProgressBackfill).toHaveBeenCalledWith({ onlyReconciliationPending: true });
});

it("registers the daily reconciliation job in the Worker schedule and dispatcher", () => {
  const config = JSON.parse(readFileSync(path.resolve(process.cwd(), "wrangler.jsonc"), "utf8"));
  expect(config.triggers.crons).toContain("0 2 * * *");
  expect(CRON_ROUTES["0 2 * * *"]).toContain("/api/cron/reconcile-journey-progress");
  expect(config.vars.REBUZZLE_CRON_ENABLED).toBe("false");
});

it("removes the obsolete Vercel build manifests", () => {
  expect(existsSync(path.resolve(process.cwd(), "vercel.json"))).toBe(false);
  expect(existsSync(path.resolve(process.cwd(), "../../vercel.json"))).toBe(false);
});
