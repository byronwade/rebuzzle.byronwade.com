jest.mock("@/db", () => ({
  db: {
    userOps: { findById: jest.fn() },
    userStatsOps: {
      findByUserId: jest.fn(),
      updateStats: jest.fn(),
      markProgressSeen: jest.fn(),
    },
    userAchievementOps: { findByUser: jest.fn(), recordUnlocks: jest.fn() },
    dailyProgressBackfillOps: { findState: jest.fn(), saveState: jest.fn() },
    dailyProgressOps: { listForUser: jest.fn(), putMany: jest.fn() },
    puzzleAttemptOps: { listFinishedDailies: jest.fn(), listUnfinishedDailies: jest.fn() },
  },
}));
jest.mock("@/lib/auth-middleware", () => ({ getAuthenticatedUser: jest.fn() }));
jest.mock("@/lib/timezone", () => ({ resolveRequestTimeZone: jest.fn() }));
jest.mock("@/lib/journey-timezone", () => ({ resolveStableJourneyTimeZone: jest.fn() }));
jest.mock("@/server/request-scope", () => ({ after: jest.fn() }));

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { db } from "@/db";
import type { DailyProgress, DailyProgressBackfillState, UserStats } from "@/db/models";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { resolveStableJourneyTimeZone } from "@/lib/journey-timezone";
import { resolveRequestTimeZone } from "@/lib/timezone";
import { after } from "@/server/request-scope";
import { GET, PATCH } from "../route";

const progressRow = (overrides: Partial<DailyProgress> = {}): DailyProgress => ({
  userId: "self",
  puzzleDate: "2026-10-25",
  puzzleId: "puzzle-2026-10-25",
  outcome: "solved",
  attempts: 1,
  hintCount: 0,
  completedAt: new Date("2026-10-26T03:00:00.000Z"),
  timeZone: "America/Los_Angeles",
  ...overrides,
});

const missedRow = (puzzleDate: string) =>
  progressRow({
    puzzleDate,
    puzzleId: `puzzle-${puzzleDate}`,
    outcome: "failed",
    attempts: 3,
    hintCount: null,
    completedAt: new Date(`${puzzleDate}T20:00:00.000Z`),
  });

const backfillState = (
  overrides: Partial<DailyProgressBackfillState> = {}
): DailyProgressBackfillState => ({
  _id: "self",
  userId: "self",
  status: "complete",
  cutoffAt: new Date("2026-10-01T00:00:00.000Z"),
  updatedAt: new Date("2026-10-26T03:00:00.000Z"),
  ...overrides,
});

const request = (url = "https://rebuzzle.test/api/user/progress") =>
  new Request(url, { headers: { Authorization: "Bearer test-token" } });

const seen = (body: string) =>
  PATCH(new Request("https://rebuzzle.test/api/user/progress", { method: "PATCH", body }));

const load = async () => (await GET(request())).json();

const runBackgroundWork = async () => {
  for (const [task] of jest.mocked(after).mock.calls) await task();
};

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers().setSystemTime(new Date("2026-10-26T03:30:00.000Z"));
  jest.mocked(getAuthenticatedUser).mockResolvedValue({ userId: "self" } as never);
  jest.mocked(resolveRequestTimeZone).mockResolvedValue("America/Los_Angeles");
  jest.mocked(resolveStableJourneyTimeZone).mockResolvedValue("America/Los_Angeles");
  jest.mocked(db.userOps.findById).mockResolvedValue({ id: "self" } as never);
  jest.mocked(db.userStatsOps.findByUserId).mockResolvedValue(null);
  jest.mocked(db.userAchievementOps.findByUser).mockResolvedValue([]);
  jest.mocked(db.dailyProgressBackfillOps.findState).mockResolvedValue(null);
  jest.mocked(db.dailyProgressOps.listForUser).mockResolvedValue([progressRow()]);
  jest.mocked(db.puzzleAttemptOps.listFinishedDailies).mockResolvedValue([progressRow()]);
  jest.mocked(db.puzzleAttemptOps.listUnfinishedDailies).mockResolvedValue([]);
});

afterEach(() => jest.useRealTimers());

it("returns server-computed account progress and ignores a supplied userId", async () => {
  const rows = [progressRow(), { ...missedRow("2026-10-18"), timeZone: null }];
  jest.mocked(db.dailyProgressOps.listForUser).mockResolvedValue(rows);
  jest.mocked(db.puzzleAttemptOps.listFinishedDailies).mockResolvedValue(rows);

  const response = await GET(request("https://rebuzzle.test/api/user/progress?userId=victim"));
  const { progression, ...body } = await response.json();

  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  for (const read of [
    db.dailyProgressOps.listForUser,
    db.puzzleAttemptOps.listFinishedDailies,
    db.puzzleAttemptOps.listUnfinishedDailies,
    db.dailyProgressBackfillOps.findState,
    db.userStatsOps.findByUserId,
    db.userAchievementOps.findByUser,
  ]) {
    expect(read).toHaveBeenCalledWith("self");
  }
  expect(body).toEqual({
    asOfPuzzleDate: "2026-10-25",
    currentWeekStart: "2026-10-19",
    currentWeekEnd: "2026-10-25",
    weeklyTrailReward: { weekStart: "2026-10-19", bonusXP: 50, earned: false },
    summary: {
      totalXP: progression.xp.total,
      level: progression.xp.level,
      xpIntoLevel: progression.xp.intoLevel,
      finishes: 2,
      solves: 1,
      firstGuessSolves: 1,
      unassistedSolves: 1,
      completedThisWeek: 1,
      badges: ["first-finish", "first-guess-solve"],
    },
    recentEntries: [
      {
        puzzleDate: "2026-10-25",
        puzzleId: "puzzle-2026-10-25",
        outcome: "solved",
        attempts: 1,
        hintCount: 0,
        completedAt: "2026-10-26T03:00:00.000Z",
        timeZone: "America/Los_Angeles",
      },
      {
        puzzleDate: "2026-10-18",
        puzzleId: "puzzle-2026-10-18",
        outcome: "failed",
        attempts: 3,
        hintCount: null,
        completedAt: "2026-10-18T20:00:00.000Z",
        timeZone: null,
      },
    ],
    backfill: { status: "complete" },
  });
  expect(progression).toMatchObject({
    version: 1,
    today: { puzzleDate: "2026-10-25", solved: true },
  });
  expect(after).not.toHaveBeenCalled();
});

it("starts a new account at level one with nothing earned", async () => {
  jest.mocked(db.dailyProgressOps.listForUser).mockResolvedValue([]);
  jest.mocked(db.puzzleAttemptOps.listFinishedDailies).mockResolvedValue([]);

  const body = await load();

  expect(body.backfill.status).toBe("complete");
  expect(body.weeklyTrailReward).toEqual({
    weekStart: "2026-10-19",
    bonusXP: 50,
    earned: false,
  });
  expect(body.summary).toEqual({
    totalXP: 0,
    level: 1,
    xpIntoLevel: 0,
    finishes: 0,
    solves: 0,
    firstGuessSolves: 0,
    unassistedSolves: 0,
    completedThisWeek: 0,
    badges: [],
  });
  expect(body.progression).toMatchObject({ today: null, welcome: null, counts: { earned: 0 } });
});

it("keeps the account's puzzle date when another device reports a different zone", async () => {
  jest.mocked(resolveRequestTimeZone).mockResolvedValue("Asia/Tokyo");

  const body = await load();

  expect(resolveStableJourneyTimeZone).toHaveBeenCalledWith("self", "Asia/Tokyo");
  expect(body.asOfPuzzleDate).toBe("2026-10-25");
  expect(body.currentWeekStart).toBe("2026-10-19");
  expect(body.currentWeekEnd).toBe("2026-10-25");
});

it("fills days whose row was never written, and stores them after answering", async () => {
  const missing = Array.from({ length: 60 }, (_, index) =>
    missedRow(new Date(Date.UTC(2026, 7, 1 + index)).toISOString().slice(0, 10))
  );
  jest
    .mocked(db.puzzleAttemptOps.listFinishedDailies)
    .mockResolvedValue([progressRow(), ...missing]);

  const body = await load();

  expect(body.backfill.status).toBe("complete");
  expect(body.summary).toMatchObject({ finishes: 61, solves: 1 });
  expect(db.dailyProgressOps.putMany).not.toHaveBeenCalled();
  await runBackgroundWork();
  expect(db.dailyProgressOps.putMany).toHaveBeenCalledWith(missing);
  expect(db.dailyProgressBackfillOps.saveState).not.toHaveBeenCalled();
});

it("replaces a stored row that can't be read with the attempt behind it", async () => {
  jest
    .mocked(db.dailyProgressOps.listForUser)
    .mockResolvedValue([progressRow({ outcome: "unknown" as never })]);

  const body = await load();

  expect(body.summary).toMatchObject({ finishes: 1, solves: 1 });
  await runBackgroundWork();
  expect(db.dailyProgressOps.putMany).toHaveBeenCalledWith([progressRow()]);
});

it.each([
  ["never finished", backfillState({ status: "scanning" })],
  [
    "waits for a repair",
    backfillState({
      reconciliationGeneration: 3,
      reconciliationProcessedGeneration: 1,
      reconciliationRequestedAt: new Date("2026-10-20T00:00:00.000Z"),
    }),
  ],
])("shows everything and closes an import that %s", async (_name, state) => {
  jest.mocked(db.dailyProgressBackfillOps.findState).mockResolvedValue(state);

  const body = await load();

  expect(body.backfill.status).toBe("complete");
  expect(body.summary).toMatchObject({ finishes: 1 });
  await runBackgroundWork();
  expect(db.dailyProgressBackfillOps.saveState).toHaveBeenCalledWith({
    ...state,
    status: "complete",
    reconciliationProcessedGeneration: state.reconciliationGeneration,
    reconciliationProcessedAt: state.reconciliationRequestedAt,
    updatedAt: new Date("2026-10-26T03:30:00.000Z"),
  });
});

it("counts extended terminal rows and rejects over-limit attempts without extended mode", async () => {
  const late = (puzzleDate: string, overrides: Partial<DailyProgress> = {}) =>
    progressRow({
      puzzleDate,
      puzzleId: `puzzle-${puzzleDate}`,
      attempts: 4,
      playMode: "extended",
      ...overrides,
    });
  jest
    .mocked(db.dailyProgressOps.listForUser)
    .mockResolvedValue([
      late("2026-10-20"),
      late("2026-10-21", { outcome: "failed", hintCount: null }),
      late("2026-10-22"),
      late("2026-10-23", { playMode: undefined }),
    ]);
  jest.mocked(db.puzzleAttemptOps.listFinishedDailies).mockResolvedValue([]);

  const body = await load();

  expect(body.summary).toMatchObject({ finishes: 3, solves: 2, completedThisWeek: 3 });
  expect(body.weeklyTrailReward).toEqual({
    weekStart: "2026-10-19",
    bonusXP: 50,
    earned: true,
  });
  expect(
    body.recentEntries.map((entry: { puzzleDate: string; playMode?: string }) => [
      entry.puzzleDate,
      entry.playMode,
    ])
  ).toEqual([
    ["2026-10-22", "extended"],
    ["2026-10-21", "extended"],
    ["2026-10-20", "extended"],
  ]);
});

it("keeps only valid rows and bounds history to this week plus the 35 prior completions", async () => {
  const prior = Array.from({ length: 38 }, (_, index) =>
    missedRow(new Date(Date.UTC(2026, 9, 18 - index)).toISOString().slice(0, 10))
  );
  const malformed = progressRow({ puzzleDate: "2026-02-30" });
  const future = progressRow({ puzzleDate: "2026-10-26" });
  const currentWeek = progressRow({
    puzzleDate: "2026-10-20",
    puzzleId: "puzzle-2026-10-20",
    timeZone: "Mars/Phobos",
  });
  jest
    .mocked(db.dailyProgressOps.listForUser)
    .mockResolvedValue([future, ...prior, currentWeek, malformed]);
  jest.mocked(db.puzzleAttemptOps.listFinishedDailies).mockResolvedValue([]);

  const body = await load();

  expect(body.recentEntries).toHaveLength(36);
  expect(body.recentEntries[0]).toMatchObject({ puzzleDate: "2026-10-20", timeZone: null });
  expect(body.recentEntries.at(-1)).toMatchObject({ puzzleDate: "2026-09-14" });
});

it("starts a run again after a puzzle that was left part way", async () => {
  const earlier = progressRow({
    puzzleDate: "2026-10-23",
    puzzleId: "puzzle-2026-10-23",
    completedAt: new Date("2026-10-23T20:00:00.000Z"),
  });
  jest.mocked(db.dailyProgressOps.listForUser).mockResolvedValue([progressRow(), earlier]);
  const run = async () => {
    const { ladders } = (await load()).progression;
    return ladders.find(({ id }: { id: string }) => id === "solve-run").value;
  };

  expect(await run()).toBe(2);
  jest.mocked(db.puzzleAttemptOps.listUnfinishedDailies).mockResolvedValue(["2026-10-24"]);
  expect(await run()).toBe(1);
});

it("stores the medals and level it counted", async () => {
  jest
    .mocked(db.userStatsOps.findByUserId)
    .mockResolvedValue({ userId: "self", level: 1, streak: 1, maxStreak: 1 } as UserStats);

  const body = await load();

  expect(db.userAchievementOps.recordUnlocks).toHaveBeenCalledWith(
    "self",
    expect.arrayContaining([expect.objectContaining({ id: "first_steps" })])
  );
  expect(db.userStatsOps.updateStats).toHaveBeenCalledWith("self", {
    xp: body.progression.xp.total,
    level: body.progression.xp.level,
    xpCarry: 0,
  });
});

it("counts nothing when part of the history can't be read", async () => {
  const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(db.puzzleAttemptOps.listFinishedDailies).mockRejectedValue(new Error("offline"));

  expect((await GET(request())).status).toBe(500);
  expect(db.userAchievementOps.recordUnlocks).not.toHaveBeenCalled();
  errorSpy.mockRestore();
});

it("returns unauthorized without a bearer identity", async () => {
  jest.mocked(getAuthenticatedUser).mockResolvedValue(null);

  expect((await GET(request())).status).toBe(401);
  expect((await seen("{}")).status).toBe(401);
  expect(db.dailyProgressOps.listForUser).not.toHaveBeenCalled();
  expect(db.userStatsOps.markProgressSeen).not.toHaveBeenCalled();
});

/**
 * Real responses that the iOS and browser tests build on. After changing the
 * payload on purpose, run this file with UPDATE_SAMPLES=1 and commit the result.
 */
describe("shared sample responses", () => {
  const file = resolve("../ios/Core/Tests/RebuzzleCoreTests/Fixtures/journey-progress.json");
  const samples: Record<string, unknown> = {};

  /** One puzzle a day up to `end`, in a fixed mix of good days and bad ones. */
  const history = (days: number, end: string) => {
    const guesses = [1, 2, 1, 3, 2, 1, 0, 2, 1, 1, 4, 3, 1, 2, 1, 1, 2, 0, 1, 3];
    const hints = [0, 1, 0, 0, 2, 0, 0, 0, 0, 1, 2, 0, 0];
    return Array.from({ length: days }, (_, index) => {
      const day = new Date(Date.parse(end) - (days - 1 - index) * 86_400_000);
      const puzzleDate = day.toISOString().slice(0, 10);
      const attempts = guesses[index % guesses.length]!;
      return progressRow({
        puzzleDate,
        puzzleId: `daily-${puzzleDate}`,
        outcome: attempts === 0 ? "failed" : "solved",
        attempts: attempts || 3,
        hintCount: hints[index % hints.length],
        completedAt: new Date(`${puzzleDate}T17:10:00.000Z`),
        ...(attempts > 3 ? { playMode: "extended" as const } : {}),
      });
    });
  };

  const player = (rows: DailyProgress[], stats: Partial<UserStats>) => {
    const streak = rows.filter(({ outcome }) => outcome === "solved").length;
    jest.mocked(db.dailyProgressOps.listForUser).mockResolvedValue(rows);
    jest.mocked(db.puzzleAttemptOps.listFinishedDailies).mockResolvedValue(rows);
    jest.mocked(db.userStatsOps.findByUserId).mockResolvedValue({
      userId: "self",
      streak,
      maxStreak: streak,
      ...stats,
    } as UserStats);
  };

  it("covers a first day", async () => {
    player(history(1, "2026-10-25"), { level: 1 });

    samples.firstDay = await load();

    expect(samples.firstDay).toMatchObject({
      progression: {
        today: { solved: true },
        fresh: { levels: { from: 1, to: 2 }, hero: { kind: "rank" } },
        welcome: null,
      },
    });
  });

  it("covers a day with a new rank and a gold medal", async () => {
    const seenAt = new Date("2026-10-25T00:00:00.000Z");
    player(history(30, "2026-10-25"), { level: 17, xp: 0, xpCarry: 150, progressSeenAt: seenAt });

    samples.newRank = await load();

    expect(samples.newRank).toMatchObject({
      progression: {
        rank: { name: "Code cracker" },
        fresh: { medals: [{ id: "full_weeks_4", tier: "gold" }], hero: { kind: "rank" } },
        welcome: null,
      },
    });
  });

  it("covers a long-standing player's first look at the medals", async () => {
    player(history(120, "2026-10-24"), { level: 64 });
    const unlockedAt = new Date("2026-08-01T17:10:00.000Z");
    jest
      .mocked(db.userAchievementOps.findByUser)
      .mockResolvedValue([
        { id: "old", userId: "self", achievementId: "share_first", unlockedAt } as never,
      ]);

    samples.firstLook = await load();

    expect(samples.firstLook).toMatchObject({
      progression: {
        xp: { level: 64 },
        today: null,
        fresh: { medals: [], hero: null },
        welcome: { medals: expect.any(Number) },
        retired: [{ id: "share_first" }],
      },
    });
  });

  it("matches the file both apps read", () => {
    if (process.env.UPDATE_SAMPLES) {
      mkdirSync(dirname(file), { recursive: true });
      const json = JSON.stringify(samples, null, 2);
      // One line per entry or medal keeps the diffs readable.
      const compact = json.replace(/\{[^{}[\]]+\}/g, (item) => item.replace(/\s*\n\s*/g, " "));
      writeFileSync(file, `${compact}\n`);
    }
    expect(samples).toEqual(JSON.parse(readFileSync(file, "utf8")));
  });
});

describe("PATCH", () => {
  it("records how far the player has been shown", async () => {
    const response = await seen('{"seenThrough":"2026-10-26T03:10:00.000Z"}');

    expect(response.status).toBe(200);
    expect(db.userStatsOps.markProgressSeen).toHaveBeenCalledWith(
      "self",
      new Date("2026-10-26T03:10:00.000Z")
    );
  });

  it("does not let a fast clock hide rewards that aren't earned yet", async () => {
    await seen('{"seenThrough":"2027-01-01T00:00:00.000Z"}');

    expect(db.userStatsOps.markProgressSeen).toHaveBeenCalledWith(
      "self",
      new Date("2026-10-26T03:30:00.000Z")
    );
  });

  it.each(["", "null", "{}", '{"seenThrough":5}', '{"seenThrough":"soon"}'])(
    "rejects %j",
    async (body) => {
      expect((await seen(body)).status).toBe(400);
      expect(db.userStatsOps.markProgressSeen).not.toHaveBeenCalled();
    }
  );
});
