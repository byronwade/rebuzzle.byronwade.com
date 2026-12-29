import { getCollection } from "@/db/mongodb";
import {
  dailyProgressBackfillOps,
  dailyProgressOps,
  puzzleAttemptOps,
  userAchievementOps,
  userOps,
  userStatsOps,
} from "../operations";

jest.mock("@/db/mongodb", () => ({ getCollection: jest.fn() }));

const mockGetCollection = jest.mocked(getCollection);

beforeEach(() => jest.clearAllMocks());

it("initializes an account zone with a compare-and-set and returns the race winner", async () => {
  const findOneAndUpdate = jest.fn().mockResolvedValue(null);
  const findOne = jest.fn().mockResolvedValue({ journeyTimeZone: "Europe/Paris" });
  mockGetCollection.mockReturnValue({ findOneAndUpdate, findOne } as never);

  await expect(userOps.initializeJourneyTimeZone("user-1", "America/Los_Angeles")).resolves.toBe(
    "Europe/Paris"
  );
  expect(findOneAndUpdate).toHaveBeenCalledWith(
    {
      id: "user-1",
      $or: [
        { journeyTimeZone: { $exists: false } },
        { journeyTimeZone: null },
        { journeyTimeZone: "" },
      ],
    },
    { $set: { journeyTimeZone: "America/Los_Angeles" } },
    { returnDocument: "after", projection: { journeyTimeZone: 1 } }
  );
});

it("repairs only the invalid zone value it observed", async () => {
  const findOneAndUpdate = jest.fn().mockResolvedValue({ journeyTimeZone: "UTC" });
  const findOne = jest.fn();
  mockGetCollection.mockReturnValue({ findOneAndUpdate, findOne } as never);

  await expect(userOps.initializeJourneyTimeZone("user-1", "UTC", "Mars/Phobos")).resolves.toBe(
    "UTC"
  );
  expect(findOneAndUpdate.mock.calls[0]![0]).toEqual({
    id: "user-1",
    $or: [
      { journeyTimeZone: { $exists: false } },
      { journeyTimeZone: null },
      { journeyTimeZone: "" },
      { journeyTimeZone: "Mars/Phobos" },
    ],
  });
});

it("repairs a malformed non-string account zone using an exact compare-and-set", async () => {
  const findOneAndUpdate = jest.fn().mockResolvedValue({ journeyTimeZone: "UTC" });
  const findOne = jest.fn();
  mockGetCollection.mockReturnValue({ findOneAndUpdate, findOne } as never);

  await expect(userOps.initializeJourneyTimeZone("user-1", "UTC", 0)).resolves.toBe("UTC");
  expect(findOneAndUpdate.mock.calls[0]![0]).toEqual({
    id: "user-1",
    $or: [
      { journeyTimeZone: { $exists: false } },
      { journeyTimeZone: null },
      { journeyTimeZone: "" },
      { journeyTimeZone: 0 },
    ],
  });
});

it("atomically applies a stats patch once per completion event", async () => {
  const updateOne = jest.fn().mockResolvedValue({ matchedCount: 1 });
  mockGetCollection.mockReturnValue({ updateOne } as never);

  await expect(
    userStatsOps.updateStatsOnce("user-1", "daily:2026-10-24", { points: 10 })
  ).resolves.toBe(true);

  expect(updateOne).toHaveBeenCalledWith(
    { userId: "user-1", appliedStatsEventIds: { $ne: "daily:2026-10-24" } },
    {
      $set: expect.objectContaining({ points: 10, updatedAt: expect.any(Date) }),
      $addToSet: { appliedStatsEventIds: "daily:2026-10-24" },
    }
  );
});

it("returns expired extended runs that already have a finalization row for safe stats retry", async () => {
  const rows = [1, 2, 3].map((attemptNumber) => ({
    userId: "user-1",
    puzzleId: "puzzle-1",
    puzzleDate: "2026-10-24",
    attemptedAt: new Date(`2026-10-24T12:0${attemptNumber}:00.000Z`),
    attemptNumber,
    playMode: "extended",
    isScoredAttempt: true,
    maxAttempts: 3,
    isFinal: false,
  }));
  rows.push({
    ...rows[0]!,
    attemptedAt: new Date("2026-10-25T00:00:00.000Z"),
    attemptNumber: 4,
    isScoredAttempt: false,
    isFinal: true,
    attemptType: "finalization",
    finalizationReason: "expired",
  } as never);
  const toArray = jest.fn().mockResolvedValue(rows);
  const sort = jest.fn().mockReturnValue({ toArray });
  const find = jest.fn().mockReturnValue({ sort });
  mockGetCollection.mockReturnValue({ find } as never);

  const runs = await puzzleAttemptOps.findExpiredExtendedDailyRuns("user-1", "2026-10-25");

  expect(find).toHaveBeenCalledWith(
    expect.objectContaining({
      $or: expect.arrayContaining([
        { isFinal: { $ne: true }, attemptType: { $ne: "finalization" } },
        { isFinal: true, attemptType: "finalization" },
      ]),
    })
  );
  expect(runs).toHaveLength(1);
  expect(runs[0]?.attempts).toHaveLength(4);
});

it("skips extended runs whose stats are already accounted during expiry recovery", async () => {
  const toArray = jest.fn().mockResolvedValue([]);
  const sort = jest.fn().mockReturnValue({ toArray });
  const find = jest.fn().mockReturnValue({ sort });
  mockGetCollection.mockReturnValue({ find } as never);

  await puzzleAttemptOps.findExpiredExtendedDailyRuns("user-1", "2026-10-25");

  expect(find).toHaveBeenCalledWith(
    expect.objectContaining({ extendedStatsAccountedAt: { $exists: false } })
  );
});

it("marks every row of an accounted extended run", async () => {
  const updateMany = jest.fn().mockResolvedValue({ acknowledged: true });
  mockGetCollection.mockReturnValue({ updateMany } as never);
  const accountedAt = new Date("2026-10-26T08:00:00.000Z");

  await puzzleAttemptOps.markExtendedDailyRunAccounted(
    "user-1",
    "puzzle-1",
    "2026-10-24",
    accountedAt
  );

  expect(updateMany).toHaveBeenCalledWith(
    {
      userId: "user-1",
      puzzleId: "puzzle-1",
      puzzleDate: "2026-10-24",
      playMode: "extended",
      extendedStatsAccountedAt: { $exists: false },
    },
    { $set: { extendedStatsAccountedAt: accountedAt } }
  );
});

it("returns the concurrent valid zone when an invalid legacy value changed first", async () => {
  const findOneAndUpdate = jest.fn().mockResolvedValue(null);
  const findOne = jest.fn().mockResolvedValue({ journeyTimeZone: "Europe/Paris" });
  mockGetCollection.mockReturnValue({ findOneAndUpdate, findOne } as never);

  await expect(
    userOps.initializeJourneyTimeZone("user-1", "Asia/Tokyo", "Mars/Phobos")
  ).resolves.toBe("Europe/Paris");
  expect(findOne).toHaveBeenCalledWith({ id: "user-1" }, { projection: { journeyTimeZone: 1 } });
});

it("persists a reconciliation request without replacing the current backfill state", async () => {
  const updateOne = jest.fn().mockResolvedValue({ acknowledged: true });
  mockGetCollection.mockReturnValue({ updateOne } as never);
  const requestedAt = new Date("2026-10-28T12:00:00.000Z");

  await dailyProgressBackfillOps.requestReconciliation("user-1", requestedAt);

  expect(updateOne).toHaveBeenCalledWith(
    { _id: "user-1" },
    {
      $setOnInsert: {
        _id: "user-1",
        userId: "user-1",
        status: "scanning",
        cutoffAt: requestedAt,
      },
      $max: { reconciliationRequestedAt: requestedAt, updatedAt: requestedAt },
      $inc: { reconciliationGeneration: 1 },
    },
    { upsert: true }
  );
});

it("lists pending reconciliation accounts by stable account cursor", async () => {
  const rows = [
    {
      _id: "user-1",
      userId: "user-1",
      reconciliationGeneration: 2,
      reconciliationProcessedGeneration: 1,
    },
    {
      _id: "user-2",
      userId: "user-2",
      reconciliationGeneration: 2,
      reconciliationProcessedGeneration: 2,
    },
    {
      _id: "user-3",
      userId: "user-3",
      reconciliationRequestedAt: new Date("2026-10-28T12:00:00Z"),
      reconciliationProcessedAt: new Date("2026-10-28T11:00:00Z"),
    },
  ];
  const cursor = {
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    toArray: jest.fn().mockResolvedValue(rows),
  };
  const find = jest.fn().mockReturnValue(cursor);
  mockGetCollection.mockReturnValue({ find } as never);

  await expect(
    dailyProgressBackfillOps.listPendingReconciliationUsersAfter("user-0", 20)
  ).resolves.toEqual([{ id: "user-1" }, { id: "user-3" }]);
  expect(find).toHaveBeenCalledWith(
    {
      _id: { $gt: "user-0" },
      reconciliationRequestedAt: { $type: "date" },
    },
    {
      projection: {
        _id: 1,
        userId: 1,
        reconciliationGeneration: 1,
        reconciliationProcessedGeneration: 1,
        reconciliationProcessedAt: 1,
      },
    }
  );
  expect(cursor.sort).toHaveBeenCalledWith({ _id: 1 });
  expect(cursor.limit).toHaveBeenCalledWith(20);
});

it("scans past completed reconciliation markers before returning pending users", async () => {
  const rows = [
    ...["user-1", "user-2", "user-3", "user-4"].map((userId) => ({
      _id: userId,
      userId,
      reconciliationGeneration: 1,
      reconciliationProcessedGeneration: 1,
      reconciliationRequestedAt: new Date("2026-10-28T12:00:00Z"),
    })),
    {
      _id: "user-5",
      userId: "user-5",
      reconciliationGeneration: 2,
      reconciliationProcessedGeneration: 1,
      reconciliationRequestedAt: new Date("2026-10-28T12:00:00Z"),
    },
  ];
  const find = jest.fn((filter: { _id?: { $gt: string } }) => {
    let pageSize = 0;
    const cursor = {
      sort: jest.fn().mockReturnThis(),
      limit: jest.fn((value: number) => {
        pageSize = value;
        return cursor;
      }),
      toArray: jest.fn(async () =>
        rows.filter((row) => !filter._id || row._id > filter._id.$gt).slice(0, pageSize)
      ),
    };
    return cursor;
  });
  mockGetCollection.mockReturnValue({ find } as never);

  await expect(
    dailyProgressBackfillOps.listPendingReconciliationUsersAfter(null, 2)
  ).resolves.toEqual([{ id: "user-5" }]);
  expect(find).toHaveBeenCalledTimes(3);
});

it("stores missing Journey rows by day without disturbing the others", async () => {
  const bulkWrite = jest.fn();
  mockGetCollection.mockReturnValue({ bulkWrite } as never);
  const row = {
    userId: "user-1",
    puzzleDate: "2026-10-25",
    puzzleId: "puzzle-1",
    outcome: "solved" as const,
    attempts: 1,
    hintCount: 0,
    completedAt: new Date("2026-10-25T20:00:00Z"),
    timeZone: "UTC",
  };

  await dailyProgressOps.putMany([]);
  expect(bulkWrite).not.toHaveBeenCalled();

  await dailyProgressOps.putMany([row]);
  expect(bulkWrite).toHaveBeenCalledWith(
    [
      {
        replaceOne: {
          filter: { userId: "user-1", puzzleDate: "2026-10-25" },
          replacement: row,
          upsert: true,
        },
      },
    ],
    { ordered: false }
  );
});

it("lists finished official dailies as Journey rows, leaving out what can't be one", async () => {
  const attempts = [
    {
      userId: "user-1",
      puzzleId: "valid",
      puzzleDate: "2026-10-25",
      isFinal: true,
      isCorrect: true,
      attemptNumber: 2,
      attemptedAt: new Date("2026-10-25T20:00:00Z"),
    },
    {
      userId: "user-1",
      puzzleId: "impossible-date",
      puzzleDate: "2026-02-30",
      isFinal: true,
      isCorrect: true,
      attemptNumber: 1,
      attemptedAt: new Date("2026-02-30T20:00:00Z"),
    },
    {
      userId: "user-1",
      puzzleId: "invalid-terminal-shape",
      puzzleDate: "2026-10-24",
      isFinal: true,
      isCorrect: false,
      attemptNumber: 2,
      attemptedAt: new Date("2026-10-24T20:00:00Z"),
    },
  ];
  const cursor = {
    project: jest.fn().mockReturnThis(),
    toArray: jest.fn().mockResolvedValue(attempts),
  };
  const find = jest.fn().mockReturnValue(cursor);
  const countDocuments = jest.fn().mockResolvedValue(6);
  mockGetCollection
    .mockReturnValueOnce({ find } as never)
    .mockReturnValueOnce({ find } as never)
    .mockReturnValueOnce({ countDocuments } as never);

  await expect(puzzleAttemptOps.listFinishedDailies("user-1")).resolves.toEqual([
    expect.objectContaining({ puzzleId: "valid", outcome: "solved", attempts: 2 }),
  ]);
  await expect(
    puzzleAttemptOps.countMaterializableFinalOfficialDailyAttempts("user-1")
  ).resolves.toBe(1);
  expect(find).toHaveBeenCalledWith({
    userId: "user-1",
    isFinal: true,
    puzzleDate: /^\d{4}-\d{2}-\d{2}$/,
  });

  await expect(dailyProgressOps.countForUser("user-1")).resolves.toBe(6);
  expect(countDocuments).toHaveBeenLastCalledWith({ userId: "user-1" });
});

it("lists the dailies a player started and never finished", async () => {
  const toArray = jest.fn().mockResolvedValue([{ _id: "2026-10-24" }, { _id: "2026-10-20" }]);
  const aggregate = jest.fn().mockReturnValue({ toArray });
  mockGetCollection.mockReturnValue({ aggregate } as never);

  await expect(puzzleAttemptOps.listUnfinishedDailies("user-1")).resolves.toEqual([
    "2026-10-24",
    "2026-10-20",
  ]);
  // Archive replays are stored as "archive:<id>", so the date keeps them out.
  expect(aggregate.mock.calls[0]![0][0]).toEqual({
    $match: { userId: "user-1", puzzleDate: /^\d{4}-\d{2}-\d{2}$/ },
  });
});

it("reads account Journey rows newest date first", async () => {
  const rows = [{ puzzleDate: "2026-10-26" }, { puzzleDate: "2026-10-25" }];
  const cursor = { sort: jest.fn().mockReturnThis(), toArray: jest.fn().mockResolvedValue(rows) };
  const find = jest.fn().mockReturnValue(cursor);
  mockGetCollection.mockReturnValue({ find } as never);

  await expect(dailyProgressOps.listForUser("user-1")).resolves.toEqual(rows);
  expect(find).toHaveBeenCalledWith({ userId: "user-1" });
  expect(cursor.sort).toHaveBeenCalledWith({ puzzleDate: -1 });
});

it("finds the newest valid zone among final official daily attempts", async () => {
  const cursor = {
    project: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    async *[Symbol.asyncIterator]() {
      yield { puzzleDate: "2026-10-26", puzzleTimeZone: "Mars/Phobos" };
      yield { puzzleDate: "2026-02-30", puzzleTimeZone: "Pacific/Honolulu" };
      yield { puzzleDate: "2026-10-25", puzzleTimeZone: "Asia/Tokyo" };
      yield { puzzleDate: "2026-10-24", puzzleTimeZone: "UTC" };
    },
  };
  const find = jest.fn().mockReturnValue(cursor);
  mockGetCollection.mockReturnValue({ find } as never);

  await expect(puzzleAttemptOps.findNewestDailyTimeZone("user-1")).resolves.toBe("Asia/Tokyo");
  expect(find).toHaveBeenCalledWith({
    userId: "user-1",
    isFinal: true,
    puzzleDate: /^\d{4}-\d{2}-\d{2}$/,
    puzzleTimeZone: { $type: "string", $ne: "" },
  });
  expect(cursor.sort).toHaveBeenCalledWith({ attemptedAt: -1 });
});

it("keyset pages only valid final daily rows before the backfill cutoff", async () => {
  const cursor = {
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    toArray: jest.fn().mockResolvedValue([]),
  };
  const find = jest.fn().mockReturnValue(cursor);
  mockGetCollection.mockReturnValue({ find } as never);
  const cutoffAt = new Date("2026-10-26T00:00:00Z");

  await dailyProgressBackfillOps.findInitialBatch("user-1", cutoffAt, "2026-10-20", 25);

  expect(find).toHaveBeenCalledWith({
    userId: "user-1",
    isFinal: true,
    attemptedAt: { $lte: cutoffAt },
    puzzleDate: { $regex: /^\d{4}-\d{2}-\d{2}$/, $gt: "2026-10-20" },
  });
  expect(cursor.sort).toHaveBeenCalledWith({ puzzleDate: 1 });
  expect(cursor.limit).toHaveBeenCalledWith(25);
});

it("delta pages use a bounded timestamp and deterministic cursor", async () => {
  const cursor = {
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    toArray: jest.fn().mockResolvedValue([]),
  };
  const find = jest.fn().mockReturnValue(cursor);
  mockGetCollection.mockReturnValue({ find } as never);
  const cutoffAt = new Date("2026-10-26T00:00:00Z");
  const deltaCutoffAt = new Date("2026-10-27T00:00:00Z");
  const cursorAt = new Date("2026-10-26T12:00:00Z");

  await dailyProgressBackfillOps.findDeltaBatch(
    "user-1",
    cutoffAt,
    deltaCutoffAt,
    cursorAt,
    "attempt-1",
    10
  );

  expect(find).toHaveBeenCalledWith({
    userId: "user-1",
    isFinal: true,
    puzzleDate: { $regex: /^\d{4}-\d{2}-\d{2}$/ },
    attemptedAt: { $gt: cutoffAt, $lte: deltaCutoffAt },
    $or: [
      { attemptedAt: { $gt: cursorAt, $lte: deltaCutoffAt } },
      { attemptedAt: cursorAt, id: { $gt: "attempt-1" } },
    ],
  });
  expect(cursor.sort).toHaveBeenCalledWith({ attemptedAt: 1, id: 1 });
});

it("stores each medal once and keeps the first date", async () => {
  const bulkWrite = jest.fn();
  mockGetCollection.mockReturnValue({ bulkWrite } as never);
  const earnedAt = new Date("2026-10-25T20:00:00Z");

  await userAchievementOps.recordUnlocks("user-1", []);
  expect(bulkWrite).not.toHaveBeenCalled();

  await userAchievementOps.recordUnlocks("user-1", [
    { id: "first_solve", earnedAt, puzzleId: "puzzle-1" },
  ]);
  expect(bulkWrite).toHaveBeenCalledWith(
    [
      {
        updateOne: {
          filter: { userId: "user-1", achievementId: "first_solve" },
          update: {
            $setOnInsert: {
              id: expect.any(String),
              unlockedAt: earnedAt,
              context: { puzzleId: "puzzle-1" },
            },
          },
          upsert: true,
        },
      },
    ],
    { ordered: false }
  );
});

it("only ever moves the seen mark forward", async () => {
  const updateOne = jest.fn();
  mockGetCollection.mockReturnValue({ updateOne } as never);
  const seenAt = new Date("2026-10-25T20:00:00Z");

  await userStatsOps.markProgressSeen("user-1", seenAt);

  expect(updateOne).toHaveBeenCalledWith(
    { userId: "user-1" },
    { $max: { progressSeenAt: seenAt } }
  );
});
