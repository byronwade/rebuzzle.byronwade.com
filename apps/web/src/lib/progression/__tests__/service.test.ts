jest.mock("@/db", () => ({
  db: {
    userAchievementOps: { recordUnlocks: jest.fn() },
    userStatsOps: { updateStats: jest.fn(), markProgressSeen: jest.fn() },
  },
}));

import { db } from "@/db";
import type { UserAchievement, UserStats } from "@/db/models";
import type { ProgressEntry } from "../engine";
import { syncProgression } from "../service";

const NOW = new Date("2026-03-20T19:00:00.000Z");
const TODAY = "2026-03-20";

const solve = (puzzleDate: string): ProgressEntry => ({
  puzzleDate,
  puzzleId: `puzzle-${puzzleDate}`,
  outcome: "solved",
  attempts: 1,
  hintCount: 0,
  completedAt: new Date(`${puzzleDate}T18:00:00.000Z`),
});
const PAST = ["2026-03-10", "2026-03-11", "2026-03-12"].map(solve);

const stats = (overrides: Partial<UserStats> = {}) =>
  ({ userId: "self", level: 1, streak: 0, maxStreak: 0, ...overrides }) as UserStats;

const sync = (overrides: Partial<Parameters<typeof syncProgression>[0]> = {}) =>
  syncProgression({
    userId: "self",
    entries: [],
    unfinished: [],
    stats: stats(),
    unlocks: [],
    asOfPuzzleDate: TODAY,
    now: NOW,
    ...overrides,
  });

const storedStats = () => jest.mocked(db.userStatsOps.updateStats).mock.calls.at(-1)?.[1];

beforeEach(() => jest.clearAllMocks());

it("celebrates a first puzzle and stores what it earned", async () => {
  const snapshot = await sync({ entries: [solve(TODAY)] });

  expect(snapshot.welcome).toBeNull();
  expect(snapshot.fresh.medals.map(({ id }) => id)).toEqual(["first_steps", "first_perfect"]);
  expect(db.userAchievementOps.recordUnlocks).toHaveBeenCalledWith("self", [
    expect.objectContaining({ id: "first_steps", puzzleId: `puzzle-${TODAY}` }),
    expect.objectContaining({ id: "first_perfect", puzzleId: `puzzle-${TODAY}` }),
  ]);
  expect(storedStats()).toEqual({ xp: 200, level: 2, xpCarry: 0 });
  expect(db.userStatsOps.markProgressSeen).toHaveBeenCalledWith("self", new Date(0));
});

it("sums up an existing player's past instead of celebrating it", async () => {
  const snapshot = await sync({ entries: PAST });

  expect(snapshot.fresh).toEqual({ medals: [], levels: null, rank: null, hero: null });
  expect(snapshot.welcome?.medals).toBeGreaterThan(0);
  expect(db.userStatsOps.markProgressSeen).not.toHaveBeenCalled();
});

it("never takes away a level that came from points", async () => {
  const first = await sync({ entries: PAST, stats: stats({ level: 12 }) });
  expect(first.xp).toMatchObject({ level: 12, intoLevel: 0 });

  const stored = storedStats()!;
  const next = await sync({
    entries: [...PAST, solve(TODAY)],
    stats: stats({ ...stored, progressSeenAt: new Date("2026-03-19T00:00:00.000Z") }),
  });
  expect(next.xp.total).toBeGreaterThan(first.xp.total);
  expect(storedStats()?.xpCarry).toBe(stored.xpCarry);
});

it("writes no stats when nothing changed", async () => {
  await sync({ entries: PAST });
  const stored = storedStats()!;
  jest.clearAllMocks();

  await sync({ entries: PAST, stats: stats(stored) });

  expect(db.userStatsOps.updateStats).not.toHaveBeenCalled();
});

it("stores only medals that are not held yet", async () => {
  const held = { achievementId: "first_steps", unlockedAt: new Date("2026-01-01") };
  await sync({ entries: PAST, unlocks: [held as UserAchievement] });

  const [, stored] = jest.mocked(db.userAchievementOps.recordUnlocks).mock.calls[0]!;
  expect(stored.map(({ id }) => id)).toContain("first_perfect");
  expect(stored.map(({ id }) => id)).not.toContain("first_steps");
});

it("still answers when storing fails", async () => {
  const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(db.userAchievementOps.recordUnlocks).mockRejectedValueOnce(new Error("offline"));

  await expect(sync({ entries: [solve(TODAY)] })).resolves.toMatchObject({
    xp: { total: 200, level: 2 },
  });
  expect(errorSpy).toHaveBeenCalled();
  errorSpy.mockRestore();
});

it("works for a player whose stats were never created", async () => {
  await expect(sync({ entries: [solve(TODAY)], stats: null })).resolves.toMatchObject({
    xp: { total: 200, level: 2 },
  });
  expect(db.userStatsOps.updateStats).not.toHaveBeenCalled();
});
