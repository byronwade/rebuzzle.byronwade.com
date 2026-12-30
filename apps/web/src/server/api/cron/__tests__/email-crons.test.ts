/** Scheduled email jobs with Mongo and the mail provider mocked. */

const findOne = jest.fn();
const updateOne = jest.fn();
const bulkWrite = jest.fn();
const distinct = jest.fn();
const toArray = jest.fn();
const find = jest.fn((..._args: unknown[]) => ({ toArray }));
const fetchBlogPosts = jest.fn();
const findById = jest.fn();
const getAuthenticatedUser = jest.fn();
const getTodaysPuzzle = jest.fn();
/** What a collection holds in a test that names it. Others answer through `toArray`. */
let rows: Record<string, unknown[]> = {};

jest.mock("@/server/actions/blogActions", () => ({ fetchBlogPosts }));
jest.mock("@/server/actions/puzzleGenerationActions", () => ({ getTodaysPuzzle }));
jest.mock("@/db/mongodb", () => ({
  getCollection: jest.fn((name: string) => ({
    findOne,
    updateOne,
    bulkWrite,
    distinct,
    find: (...args: unknown[]) => {
      const cursor = find(...args);
      return rows[name] ? { toArray: async () => rows[name] } : cursor;
    },
  })),
}));
jest.mock("@/db/operations", () => ({ userOps: { findById } }));
jest.mock("@/lib/auth-middleware", () => ({ getAuthenticatedUser }));
jest.mock("@/lib/notifications/email-service", () => ({
  sendDailyPuzzleEmail: jest.fn(),
  sendBlogPostEmail: jest.fn(),
  sendStreakAtRiskEmail: jest.fn(),
}));
jest.mock("@/lib/env", () => ({ getAppUrl: () => "https://rebuzzle.test" }));

import {
  sendBlogPostEmail,
  sendDailyPuzzleEmail,
  sendStreakAtRiskEmail,
} from "@/lib/notifications/email-service";
import { POST as announcePost } from "../../blog/send-notification/route";
import { GET as getBlogEmails } from "../send-blog-emails/route";
import { GET as getPuzzleEmails } from "../send-notifications/route";
import { GET as getStreakEmails } from "../streak-reminder/route";

const sendDaily = jest.mocked(sendDailyPuzzleEmail);
const sendRecap = jest.mocked(sendBlogPostEmail);
const sendStreak = jest.mocked(sendStreakAtRiskEmail);
const originalEnv = process.env;
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

const cron = (path: string, authorization = "Bearer test-cron") =>
  new Request(`https://rebuzzle.test/api/cron/${path}`, { headers: { authorization } });
const announce = (body: object, authorization = "") =>
  new Request("https://rebuzzle.test/api/blog/send-notification", {
    method: "POST",
    headers: { "content-type": "application/json", authorization },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  jest.clearAllMocks();
  toArray.mockReset();
  rows = {};
  process.env = { ...originalEnv, NODE_ENV: "test", CRON_SECRET: "test-cron" };
  delete process.env.VAPID_PRIVATE_KEY;
  updateOne.mockResolvedValue({ modifiedCount: 1 });
  bulkWrite.mockResolvedValue({ upsertedCount: 2 });
  distinct.mockResolvedValue([]);
  getAuthenticatedUser.mockResolvedValue(null);
  getTodaysPuzzle.mockResolvedValue({ success: true, puzzle: { difficulty: 6 } });
  for (const send of [sendDaily, sendRecap, sendStreak]) {
    send.mockResolvedValue({ success: true, messageId: "msg" });
  }
});

afterAll(() => {
  process.env = originalEnv;
});

it("rejects callers without the cron secret", async () => {
  for (const [handler, path] of [
    [getPuzzleEmails, "send-notifications"],
    [getBlogEmails, "send-blog-emails"],
    [getStreakEmails, "streak-reminder"],
  ] as const) {
    expect((await handler(cron(path, "Bearer wrong"))).status).toBe(401);
  }
  expect(find).not.toHaveBeenCalled();
});

describe("today's puzzle", () => {
  it("checks the member's local day for mail and inbox, including a year rollover", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-31T16:00:00Z"));
    try {
      const users = [
        { id: "played", journeyTimeZone: "Asia/Tokyo" },
        { id: "yesterday", journeyTimeZone: "Pacific/Kiritimati" },
        { id: "west", journeyTimeZone: "America/New_York" },
        { id: "legacy", journeyTimeZone: "bad/zone" },
        { id: "inbox-only", journeyTimeZone: "Asia/Tokyo" },
      ];
      rows = {
        users,
        emailSubscriptions: users.slice(0, 4).map(({ id }) => ({
          userId: id,
          email: `${id}@example.com`,
        })),
        userStats: users.map(({ id }) => ({ userId: id })),
      };
      distinct.mockImplementation(async (_key, { puzzleDate, userId }) => {
        const played =
          puzzleDate === "2027-01-01" ? ["played", "inbox-only"] : ["yesterday", "west"];
        return played.filter((id) => userId.$in.includes(id));
      });
      getTodaysPuzzle.mockImplementation(async (_id, date) => ({
        success: true,
        puzzle: { difficulty: date === "2027-01-01" ? 6 : 5 },
      }));
      const response = await getPuzzleEmails(cron("send-notifications"));
      expect(response.status).toBe(200);
      expect(sendDaily.mock.calls.map(([email, , data]) => [email, data?.difficulty])).toEqual([
        ["yesterday@example.com", "Difficult"],
        ["legacy@example.com", "Hard"],
      ]);
      expect(distinct).toHaveBeenCalledTimes(2);
      expect(getTodaysPuzzle.mock.calls).toEqual([
        [undefined, "2026-12-31", { allowAiGenerate: false }],
        [undefined, "2027-01-01", { allowAiGenerate: false }],
      ]);
      const keys = bulkWrite.mock.calls.flatMap(([writes]) =>
        writes.map(
          ({ updateOne }: { updateOne: { filter: { _id: string } } }) => updateOne.filter._id
        )
      );
      expect(keys.sort()).toEqual(["ready/2026-12-31/legacy", "ready/2027-01-01/yesterday"]);
      const reminders = bulkWrite.mock.calls.flatMap(([writes]) =>
        writes.map(
          ({ updateOne }: { updateOne: { update: { $setOnInsert: unknown } } }) =>
            updateOne.update.$setOnInsert
        )
      );
      expect(reminders).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ userId: "legacy", puzzleDate: "2026-12-31" }),
          expect.objectContaining({ userId: "yesterday", puzzleDate: "2027-01-01" }),
        ])
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it("leaves unready local boards unclaimed for retry while others can play", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-31T16:00:00Z"));
    try {
      rows = {
        users: [{ id: "east", journeyTimeZone: "Asia/Tokyo" }, { id: "west" }],
        emailSubscriptions: [
          { email: "east@example.com", userId: "east" },
          { email: "west@example.com", userId: "west" },
        ],
        userStats: [{ userId: "east" }, { userId: "west" }],
      };
      getTodaysPuzzle.mockImplementation(async (_id, date) =>
        date === "2027-01-01" ? { success: false } : { success: true, puzzle: { difficulty: 5 } }
      );
      bulkWrite.mockResolvedValue({ upsertedCount: 1 });
      const response = await getPuzzleEmails(cron("send-notifications"));
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({
        success: false,
        results: { emails: { sent: 1, skipped: 1 }, inApp: { created: 1, skipped: 1 } },
      });
      expect(updateOne).toHaveBeenCalledTimes(1);
      expect(updateOne.mock.calls[0][0]).toMatchObject({
        email: "west@example.com",
        lastNotificationDay: { $ne: "2026-12-31" },
      });
      expect(sendDaily.mock.calls.map(([address]) => address)).toEqual(["west@example.com"]);
      expect(bulkWrite.mock.calls[0][0]).toMatchObject([
        { updateOne: { filter: { _id: "ready/2026-12-31/west" } } },
      ]);
    } finally {
      jest.useRealTimers();
    }
  });

  it("uses the account day for email-only readers and their weekly interval", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-31T16:00:00Z"));
    try {
      rows = {
        users: [{ id: "reader", journeyTimeZone: "Asia/Tokyo" }],
        emailSubscriptions: [
          {
            email: "reader@example.com",
            userId: "reader",
            // Dec 25 locally. It is seven local dates ago and six UTC dates ago.
            updatedAt: new Date("2026-12-25T01:00:00Z"),
          },
        ],
        userStats: [],
      };
      const response = await getPuzzleEmails(cron("send-notifications"));
      expect(response.status).toBe(200);
      expect(distinct).toHaveBeenCalledWith("userId", {
        userId: { $in: ["reader"] },
        puzzleDate: "2027-01-01",
      });
      expect(sendDaily.mock.calls[0]?.[2]?.pace).toBe("weekly");
      expect(bulkWrite).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("claims each reader before sending and writes one inbox note a day", async () => {
    rows = {
      emailSubscriptions: [{ email: "player@example.com", userId: "u1" }],
      userStats: [{ userId: "u1", xp: 3340, lastPlayDate: daysAgo(1) }, { userId: "u2" }],
      users: [{ id: "u1", username: "Player" }, { id: "u2" }],
    };

    const response = await getPuzzleEmails(cron("send-notifications"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ success: true, results: { inApp: { created: 2 } } });
    expect(sendDaily).toHaveBeenCalledWith("player@example.com", "https://rebuzzle.test/", {
      username: "Player",
      difficulty: "Difficult",
      xp: 3340,
      pace: "daily",
    });
    expect(updateOne.mock.invocationCallOrder[0]!).toBeLessThan(
      sendDaily.mock.invocationCallOrder[0]!
    );
    const [writes] = bulkWrite.mock.calls[0];
    expect(writes).toHaveLength(2);
    expect(writes[0].updateOne).toMatchObject({
      filter: { _id: expect.stringMatching(/^ready\/\d{4}-\d{2}-\d{2}\/u1$/) },
      update: { $setOnInsert: { read: false, userId: "u1", type: "puzzle_ready" } },
      upsert: true,
    });
    // Only for members who are around to see it.
    expect(find).toHaveBeenCalledWith(
      { lastPlayDate: { $gte: expect.any(Date) } },
      expect.anything()
    );
    expect(find).toHaveBeenCalledWith(
      { id: { $in: ["u1", "u2"] }, isGuest: { $ne: true } },
      expect.anything()
    );
    expect(JSON.stringify(body)).not.toContain("player@example.com");
  });

  it("writes less often to someone who stopped playing, and says so", async () => {
    const lastPlayed = { yesterday: 1, twoweeks: 14, between: 15, eightweeks: 56, gone: 57 };
    const setUp = daysAgo(400);
    rows = {
      emailSubscriptions: [
        ...Object.keys(lastPlayed).map((userId) => ({ userId, updatedAt: setUp })),
        // Came back to change the email, which is as good as playing.
        { userId: "changed", createdAt: setUp, updatedAt: daysAgo(2) },
        { userId: "neverplayed", createdAt: daysAgo(21) },
        // Nothing tells us whether a reader without an account still plays.
        { email: "visitor@example.com", updatedAt: setUp },
      ].map((row) => ({ email: `${"userId" in row && row.userId}@example.com`, ...row })),
      userStats: [
        ...Object.entries({ ...lastPlayed, changed: 300 }).map(([userId, days]) => ({
          userId,
          lastPlayDate: daysAgo(days),
        })),
        { userId: "neverplayed" },
      ],
      users: [],
    };

    const response = await getPuzzleEmails(cron("send-notifications"));

    expect(await response.json()).toMatchObject({ results: { emails: { sent: 6, skipped: 2 } } });
    expect(
      Object.fromEntries(sendDaily.mock.calls.map(([to, , { pace }]) => [to.split("@")[0], pace]))
    ).toEqual({
      yesterday: "daily",
      twoweeks: "weekly",
      eightweeks: "last",
      changed: "daily",
      neverplayed: "weekly",
      visitor: "daily",
    });
  });

  it("stores the puzzle on a day nobody has opened yet, without AI", async () => {
    toArray.mockResolvedValue([]);
    await getPuzzleEmails(cron("send-notifications"));
    const today = new Date().toISOString().slice(0, 10);
    expect(getTodaysPuzzle.mock.calls).toEqual([[undefined, today, { allowAiGenerate: false }]]);
  });

  it("writes to nobody when there is no puzzle to announce", async () => {
    getTodaysPuzzle.mockResolvedValue({ success: false, error: "Unable to load today's puzzle" });
    expect((await getPuzzleEmails(cron("send-notifications"))).status).toBe(503);
    expect(find).not.toHaveBeenCalled();
    expect(sendDaily).not.toHaveBeenCalled();
    expect(bulkWrite).not.toHaveBeenCalled();
  });

  it("skips players who started and a day another run already claimed", async () => {
    rows = {
      emailSubscriptions: [
        { userId: "u1", email: "played@example.com" },
        { email: "claimed@example.com" },
      ],
      userStats: [{ userId: "u1" }],
      users: [{ id: "u1" }],
    };
    distinct.mockResolvedValue(["u1"]);
    updateOne.mockResolvedValue({ modifiedCount: 0 });

    const response = await getPuzzleEmails(cron("send-notifications"));

    expect(await response.json()).toMatchObject({
      results: { emails: { sent: 0, skipped: 2 }, inApp: { created: 0, skipped: 1 } },
    });
    expect(updateOne).toHaveBeenCalledTimes(1);
    expect(updateOne).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "claimed@example.com",
        enabled: true,
        lastNotificationDay: { $ne: expect.any(String) },
      }),
      expect.anything()
    );
    expect(sendDaily).not.toHaveBeenCalled();
    expect(bulkWrite).not.toHaveBeenCalled();
  });

  it("never mails a guest's made-up address", async () => {
    toArray
      .mockResolvedValueOnce([{ userId: "g1", email: "guest_1@guest.rebuzzle.local" }])
      .mockResolvedValue([]);
    await getPuzzleEmails(cron("send-notifications"));
    expect(updateOne).not.toHaveBeenCalled();
    expect(sendDaily).not.toHaveBeenCalled();
  });

  it("keeps hourly browser runs away from mail and the inbox", async () => {
    const response = await getPuzzleEmails(cron("send-notifications?channel=browser"));
    expect(await response.json()).toMatchObject({
      results: { browser: { configured: false, sent: 0 } },
    });
    expect(getTodaysPuzzle).not.toHaveBeenCalled();
    expect(bulkWrite).not.toHaveBeenCalled();
    expect(sendDaily).not.toHaveBeenCalled();
  });

  it("reports a failure by kind, without the address inside the message", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    toArray.mockRejectedValue(new TypeError("lost connection for player@example.com"));
    const response = await getPuzzleEmails(cron("send-notifications"));
    expect(response.status).toBe(503);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("daily reminder"), "TypeError");
    expect(JSON.stringify([await response.json(), log.mock.calls])).not.toContain("player@");
    log.mockRestore();
  });
});

describe("yesterday's solution", () => {
  it("goes only to readers who chose it, once per post", async () => {
    fetchBlogPosts.mockResolvedValue([
      { title: "Yesterday's Rebus", slug: "yesterdays-rebus", excerpt: "A clever aha" },
    ]);
    findOne.mockResolvedValue(null);
    toArray.mockResolvedValueOnce([{ email: "reader@example.com" }]);

    const response = await getBlogEmails(cron("send-blog-emails"));

    expect(await response.json()).toMatchObject({
      success: true,
      results: { emails: { sent: 1 } },
    });
    expect(find).toHaveBeenCalledWith(
      { enabled: true, emailPreference: "recap" },
      expect.anything()
    );
    expect(updateOne.mock.calls[0]).toEqual([
      expect.objectContaining({
        email: "reader@example.com",
        emailPreference: "recap",
        lastRecapSlug: { $ne: "yesterdays-rebus" },
      }),
      { $set: { lastNotificationDay: expect.any(String), lastRecapSlug: "yesterdays-rebus" } },
    ]);
    expect(sendRecap).toHaveBeenCalledWith(
      "reader@example.com",
      expect.objectContaining({ postTitle: "Yesterday's Rebus", authorName: "Eve" })
    );
  });

  it("lets only the cron or an admin announce a post", async () => {
    expect((await announcePost(announce({ postId: "p1" }))).status).toBe(401);
    getAuthenticatedUser.mockResolvedValue({ userId: "u1" });
    findById.mockResolvedValue({ isAdmin: false });
    expect((await announcePost(announce({ postId: "p1" }))).status).toBe(401);
    expect(find).not.toHaveBeenCalled();

    findById.mockResolvedValue({ isAdmin: true });
    expect((await announcePost(announce({ postId: { $ne: "" } }))).status).toBe(400);
    findOne.mockResolvedValue({ id: "p1", slug: "a-post", title: "A post", authorId: "eve-ai" });
    toArray.mockResolvedValueOnce([{ email: "reader@example.com" }]);
    updateOne.mockResolvedValueOnce({ modifiedCount: 0 });
    const response = await announcePost(announce({ postId: "p1" }));
    expect(await response.json()).toMatchObject({ results: { sent: 0, skipped: 1 } });
    expect(sendRecap).not.toHaveBeenCalled();
  });
});

describe("streak reminder", () => {
  it("reaches only chosen players whose streak is alive and unplayed today", async () => {
    toArray
      .mockResolvedValueOnce([
        { userId: "alive", email: "alive@example.com" },
        { userId: "ended", email: "ended@example.com" },
        { userId: "played", email: "played@example.com" },
      ])
      .mockResolvedValueOnce([{ id: "alive", username: "Ada" }])
      .mockResolvedValueOnce([
        { userId: "alive", streak: 12, lastPlayDate: daysAgo(1) },
        { userId: "played", streak: 5, lastPlayDate: new Date() },
        // Missed far more days than any freeze can cover.
        {
          userId: "ended",
          streak: 30,
          lastPlayDate: daysAgo(20),
          streakFreezeWeekStart: new Date(),
        },
      ]);

    const response = await getStreakEmails(cron("streak-reminder"));

    expect(await response.json()).toMatchObject({ results: { sent: 1, usersAtRisk: 1 } });
    expect(find).toHaveBeenNthCalledWith(
      1,
      { enabled: true, emailPreference: "streak" },
      expect.anything()
    );
    expect(find.mock.calls[2]![0]).toMatchObject({
      userId: { $in: ["alive", "ended", "played"] },
      streak: { $gte: 3 },
      lastPlayDate: { $gte: expect.any(Date) },
    });
    expect(sendStreak).toHaveBeenCalledTimes(1);
    expect(sendStreak).toHaveBeenCalledWith(
      "alive@example.com",
      expect.objectContaining({ username: "Ada", currentStreak: 12 })
    );
  });

  it("goes by the player's own day, not the server's", async () => {
    jest.useFakeTimers({ now: new Date("2026-06-10T20:00:00Z") });
    try {
      toArray
        .mockResolvedValueOnce([
          { userId: "evening", email: "evening@example.com" },
          { userId: "early", email: "early@example.com" },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          // Half past eight last night in New York, already today in UTC.
          {
            userId: "evening",
            streak: 9,
            lastPlayDate: new Date("2026-06-10T00:30:00Z"),
            streakTimeZone: "America/New_York",
          },
          // One this morning in Nairobi, still yesterday in UTC.
          {
            userId: "early",
            streak: 9,
            lastPlayDate: new Date("2026-06-09T22:00:00Z"),
            streakTimeZone: "Africa/Nairobi",
          },
        ]);
      await getStreakEmails(cron("streak-reminder"));
      expect(sendStreak.mock.calls.map(([email]) => email)).toEqual(["evening@example.com"]);
    } finally {
      jest.useRealTimers();
    }
  });
});
