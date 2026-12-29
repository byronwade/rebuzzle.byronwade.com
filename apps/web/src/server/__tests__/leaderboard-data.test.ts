import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const getCachedLeaderboardData = jest.fn<(...args: unknown[]) => Promise<unknown[]>>();
const getAuthenticatedUser = jest.fn<() => Promise<unknown>>();
const findByUserId = jest.fn<(id: string) => Promise<unknown>>();
const getUserRank = jest.fn<(id: string, timeframe: string) => Promise<number | null>>();

jest.mock("@/db", () => ({ db: { userStatsOps: { findByUserId, getUserRank } } }));
jest.mock("@/db/mongodb", () => ({}));
jest.mock("@/lib/auth-middleware", () => ({ getAuthenticatedUser }));
jest.mock("@/lib/cache/leaderboard", () => ({ getCachedLeaderboardData }));
jest.mock("@/lib/progression/load", () => ({}));
jest.mock("@/lib/ugc/submissions", () => ({}));
jest.mock("@/server/actions/blogActions", () => ({}));
jest.mock("@/server/actions/gameActions", () => ({}));
jest.mock("@/server/request", () => ({ getRequest: () => null }));

import { leaderboardData } from "@/server/page-data";

const DAY = 24 * 60 * 60 * 1000;
const entry = (id: string, points: number, streak: number) => ({
  rank: 0,
  user: { id, username: id.toUpperCase(), createdAt: new Date() },
  stats: { points, streak, level: 3, lastPlayDate: new Date() },
});
const load = (list?: string) =>
  leaderboardData({ params: {}, search: (list ? { list } : {}) as Record<string, string> });

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  getCachedLeaderboardData.mockResolvedValue([entry("ada", 900, 4), entry("bo", 500, 9)]);
  getAuthenticatedUser.mockResolvedValue({ userId: "cy", username: "Cy" });
});

describe("leaderboardData", () => {
  it("asks for the list in the address, by points or by streak", async () => {
    await load("week");
    await load("streak");
    await load("nonsense");
    expect(getCachedLeaderboardData.mock.calls).toEqual([
      [25, "week", "points"],
      [25, "allTime", "streak"],
      [25, "allTime", "points"],
    ]);
  });

  it("sends only what the page shows", async () => {
    getAuthenticatedUser.mockResolvedValue(null);
    expect(await load()).toEqual({
      board: "allTime",
      players: [
        { id: "ada", name: "ADA", level: 3, points: 900, streak: 4 },
        { id: "bo", name: "BO", level: 3, points: 500, streak: 9 },
      ],
      you: null,
    });
  });

  it("reads nothing more for a player who is on the list", async () => {
    getAuthenticatedUser.mockResolvedValue({ userId: "bo", username: "Bo" });
    expect((await load()).you).toMatchObject({ id: "bo", points: 500, rank: 2 });
    expect(findByUserId).not.toHaveBeenCalled();
    expect(getUserRank).not.toHaveBeenCalled();
  });

  it("counts the place of a player further down", async () => {
    findByUserId.mockResolvedValue({ points: 40, streak: 0, level: 2, lastPlayDate: new Date() });
    getUserRank.mockResolvedValue(1021);
    expect((await load("month")).you).toEqual({
      id: "cy",
      name: "Cy",
      level: 2,
      points: 40,
      streak: 0,
      rank: 1021,
    });
    expect(getUserRank).toHaveBeenCalledWith("cy", "month");
  });

  it("gives no place to a player the list leaves out", async () => {
    // Last played nine days ago, so on this month's list but not this week's.
    const lastPlayDate = new Date(Date.now() - 9 * DAY);
    findByUserId.mockResolvedValue({ points: 40, streak: 0, level: 2, lastPlayDate });
    getUserRank.mockResolvedValue(3);
    expect((await load("week")).you?.rank).toBeNull();
    expect((await load("month")).you?.rank).toBe(3);

    // Nothing solved yet.
    findByUserId.mockResolvedValue({ points: 0, streak: 0, level: 1, lastPlayDate: null });
    expect((await load()).you?.rank).toBeNull();
    findByUserId.mockResolvedValue(null);
    expect((await load()).you).toMatchObject({ level: 1, points: 0, rank: null });
  });

  it("still shows the list when the player’s own place can’t be read", async () => {
    findByUserId.mockRejectedValue(new Error("gone"));
    const { players, you } = await load();
    expect(players).toHaveLength(2);
    expect(you).toBeNull();
  });

  it("tells a failed list from an empty one", async () => {
    getCachedLeaderboardData.mockResolvedValueOnce([]);
    expect((await load("today")).players).toEqual([]);
    getCachedLeaderboardData.mockRejectedValueOnce(new Error("gone"));
    expect(await load("today")).toEqual({ board: "today", players: null, you: null });
  });
});
