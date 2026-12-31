import { expect, it, jest } from "@jest/globals";

jest.mock("../mongodb", () => ({ getCollection: jest.fn() }));

import { getCollection } from "../mongodb";
import { timeframeStart, userStatsOps } from "../operations";

const DAY = 24 * 60 * 60 * 1000;

/** The database can stop at a full list only if it sorts by an index before it looks up accounts. */
it("sorts before it looks anyone up, and counts only players whose account exists", async () => {
  const aggregate = jest.fn().mockReturnValue({ toArray: async () => [] });
  jest.mocked(getCollection).mockReturnValue({ aggregate } as never);
  await userStatsOps.getLeaderboard(25, "allTime");

  const pipeline = aggregate.mock.calls[0]?.[0] as Record<string, unknown>[];
  expect(pipeline.map((stage) => Object.keys(stage)[0])).toEqual([
    "$match",
    "$sort",
    "$lookup",
    "$unwind",
    "$limit",
  ]);
  expect(pipeline[0]).toEqual({ $match: { points: { $gt: 0 } } });
  expect(pipeline[1]).toEqual({ $sort: { points: -1, streak: -1, userId: 1 } });
  expect(pipeline.at(-1)).toEqual({ $limit: 25 });
});

it("opens each window a whole number of days ago", () => {
  jest.useFakeTimers({ now: Date.UTC(2026, 11, 29, 3) });
  const daysAgo = (["today", "week", "month"] as const).map(
    (timeframe) => (Date.now() - timeframeStart(timeframe)!.getTime()) / DAY
  );
  jest.useRealTimers();
  expect(daysAgo).toEqual([1, 7, 30]);
  expect(timeframeStart("allTime")).toBeNull();
  expect(timeframeStart()).toBeNull();
});
