import { closedDayBoundary, getDailyReturns, summarizeTechniques } from "../daily-insights";
import { getCollection } from "../mongodb";

jest.mock("../mongodb", () => ({ getCollection: jest.fn() }));

const boundary = new Date("2026-03-11T12:00:00Z");

it("leaves a puzzle open until the last UTC-12 calendar day closes", () => {
  expect(closedDayBoundary(new Date("2026-03-11T11:59:59Z"))).toBe("2026-03-10");
  expect(closedDayBoundary(boundary)).toBe("2026-03-11");
});

it("counts exact mature daily returns once, including misses, across month and DST boundaries", async () => {
  const aggregate = jest
    .fn()
    .mockReturnValue([
      { days: ["2026-03-09", "2026-03-09", "2026-03-10"] },
      { days: ["2026-03-10"] },
      { days: ["2026-03-11", "2026-03-04", "2026-03-07"] },
      { days: ["2026-03-03", "2026-03-10", "2026-02-31", "archive:foo"] },
      { days: ["2026-02-08", "2026-03-10", "2026-02-09", "2026-02-15"] },
      { days: ["2026-01-31", "2026-02-02"] },
      { days: ["2026-03-11"] },
    ]);
  jest.mocked(getCollection).mockReturnValue({ aggregate } as never);
  const report = await getDailyReturns(boundary);
  expect(report).toEqual([
    { day: 1, eligible: 5, returned: 2, rate: 0.4 },
    { day: 7, eligible: 3, returned: 2, rate: 2 / 3 },
    { day: 30, eligible: 2, returned: 1, rate: 0.5 },
  ]);
  const [pipeline, options] = aggregate.mock.calls[0];
  expect(options.maxTimeMS).toBeLessThanOrEqual(10000);
  expect(pipeline[0].$match).toMatchObject({
    puzzleDate: { $gte: "2025-12-11", $lt: "2026-03-11" },
    attemptType: { $ne: "finalization" },
  });
  expect(pipeline[0].$match.puzzleDate.$regex.test("archive:2025-12-20")).toBe(false);
  expect(pipeline[2].$lookup.pipeline[0].$match.puzzleDate.$lt).toBe("2025-12-11");
  expect(pipeline[3].$match).toMatchObject({ "prior.0": { $exists: false } });
  expect(pipeline.at(-1)).toEqual({ $project: { _id: 0, days: 1 } });
});

it("does not present absent data as a measured zero return rate", async () => {
  jest.mocked(getCollection).mockReturnValue({ aggregate: () => [] } as never);
  expect((await getDailyReturns(boundary)).map((r) => r.rate)).toEqual([null, null, null]);
});

it("uses player-day weighting and omits ambiguous, unpublished or still-open days", () => {
  const row = (day: string, players: number, solved: number) => ({
    puzzleDate: `2026-03-${day}`,
    players,
    outcomes: { solved, revealed: 1, inProgress: players - solved - 1, expired: 0, ranOut: 0 },
  });
  const board = (day: string, techniqueId?: string) => ({
    publishedAt: new Date(`2026-03-${day}T00:00:00Z`),
    puzzleType: "rebus",
    metadata: { techniqueId },
  });
  expect(
    summarizeTechniques(
      [
        row("02", 10, 9),
        row("03", 90, 9),
        row("04", 10, 8),
        row("05", 9, 1),
        row("06", 12, 0),
        row("11", 25, 0),
      ],
      [
        board("02", "inside"),
        board("03", "inside"),
        board("04", "second"),
        board("04", "inside"),
        board("05"),
        board("11", "inside"),
      ],
      boundary
    )
  ).toEqual([
    {
      name: "inside",
      kind: "technique",
      boards: 2,
      players: 100,
      solved: 18,
      revealed: 2,
      inProgress: 80,
    },
    { name: "rebus", kind: "type", boards: 1, players: 9, solved: 1, revealed: 1, inProgress: 7 },
  ]);
});
