import webpush from "web-push";
import { getCollection } from "@/db/mongodb";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { getTodaysPuzzle } from "@/server/actions/puzzleGenerationActions";
import { POST as subscribe } from "@/server/api/notifications/subscribe/route";
import { POST as testPush } from "@/server/api/notifications/test/route";
import { POST as unsubscribe } from "@/server/api/notifications/unsubscribe/route";
import { GET as publicKey } from "@/server/api/notifications/vapid-public-key/route";
import { POST as verify } from "@/server/api/notifications/verify/route";
import {
  type BrowserReminder,
  nextReminder,
  runDueReminders,
  sendBrowserPush,
  supportedEndpoint,
} from "../notifications/browser-push";

jest.mock("@/db/mongodb", () => ({ getCollection: jest.fn() }));
jest.mock("@/lib/auth-middleware", () => ({ getAuthenticatedUser: jest.fn() }));
jest.mock("@/server/actions/puzzleGenerationActions", () => ({ getTodaysPuzzle: jest.fn() }));
jest.mock("@/lib/middleware/rate-limit", () => ({
  rateLimit: () => jest.fn().mockResolvedValue({ success: true }),
}));
jest.mock("@/lib/journey-timezone", () => ({
  resolveStableJourneyTimeZone: jest.fn().mockResolvedValue("America/New_York"),
}));
jest.mock("web-push", () => ({
  generateRequestDetails: jest
    .fn()
    .mockReturnValue({ headers: { TTL: "1800" }, body: Buffer.from("sample"), method: "POST" }),
}));

const env = process.env;
const oldFetch = globalThis.fetch;
const fetchMock = jest.fn();
const findOne = jest.fn(),
  updateOne = jest.fn(),
  deleteOne = jest.fn();
const row = {
  endpoint: "https://fcm.googleapis.com/fcm/send/sample-browser",
  keys: { auth: "a".repeat(22), p256dh: "B".repeat(87) },
};
const input = {
  subscription: row,
  dailyOptIn: true,
  hour: 9,
  timeZone: "America/New_York",
  userId: "forged",
};
const request = (body: unknown, origin = "https://rebuzzle.test") =>
  new Request("https://rebuzzle.test/api/notifications/action", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", origin },
  });
const at = new Date("2026-11-01T14:00:00Z");
const reminder: BrowserReminder = {
  _id: "current",
  id: "sample",
  endpoint: row.endpoint,
  ...row.keys,
  userId: "me",
  dailyOptIn: true,
  hour: 9,
  timeZone: "America/New_York",
  nextReminderAt: at,
  createdAt: at,
  updatedAt: at,
};
const find = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  process.env = {
    ...env,
    VAPID_PUBLIC_KEY: "B".repeat(87),
    VAPID_PRIVATE_KEY: "a".repeat(43),
    VAPID_EMAIL: "mailto:studio@example.com",
  };
  globalThis.fetch = fetchMock;
  jest.mocked(getAuthenticatedUser).mockResolvedValue({ userId: "me" } as never);
  jest.mocked(getCollection).mockImplementation(
    (name: string) =>
      ({
        findOne,
        updateOne,
        deleteOne,
        find: (q: unknown, opts: unknown) => find(name, q, opts),
      }) as never
  );
  findOne.mockResolvedValue(null);
  updateOne.mockResolvedValue({ acknowledged: true, modifiedCount: 1, matchedCount: 1 });
  deleteOne.mockResolvedValue({ acknowledged: true, deletedCount: 1 });
  fetchMock.mockResolvedValue(new Response(null, { status: 201 }));
});
afterEach(() => {
  process.env = env;
  globalThis.fetch = oldFetch;
});

it("exposes only a public key, and only if delivery can be configured", async () => {
  const configured = await publicKey();
  expect(await configured.json()).toEqual({ vapidPublicKey: process.env.VAPID_PUBLIC_KEY });
  delete process.env.VAPID_PRIVATE_KEY;
  expect((await publicKey()).status).toBe(503);
  expect((await subscribe(request(input))).status).toBe(503);
  expect(updateOne).not.toHaveBeenCalled();
});

it("uses authenticated ownership and an explicit choice of hour on one browser", async () => {
  expect((await subscribe(request(input))).status).toBe(200);
  const [filter, write] = updateOne.mock.calls[0];
  expect(filter.userId).toBe("me");
  expect(write.$set).toMatchObject({
    hour: 9,
    timeZone: "America/New_York",
    dailyOptIn: true,
    endpoint: row.endpoint,
  });
  expect(write.$set.email).toBeUndefined();
  expect(write.$set.lastDailyKey).toBeUndefined();
  expect(write.$set.nextReminderAt).toBeInstanceOf(Date);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("does not prompt, create, opt back in or send on verification", async () => {
  expect(await (await verify(request(input))).json()).toMatchObject({ enabled: false });
  // The address alone is not proof: the keys have to match too.
  expect(findOne.mock.calls[0][0]).toMatchObject({
    ...row.keys,
    dailyOptIn: true,
    endpoint: row.endpoint,
  });
  findOne.mockResolvedValue(reminder);
  expect(await (await verify(request(input))).json()).toMatchObject({
    enabled: true,
    subscriptionId: "sample",
    hour: 9,
  });
  expect(updateOne).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("hands a reminder chosen as a guest to the player who signs in on that browser", async () => {
  findOne.mockResolvedValue({ ...reminder, userId: "guest", timeZone: "Asia/Tokyo" });
  expect(await (await verify(request(input))).json()).toMatchObject({
    enabled: true,
    subscriptionId: "sample",
    hour: 9,
    timeZone: "America/New_York",
  });
  const [filter, write, options] = updateOne.mock.calls[0];
  // A concurrent sign-in or settings edit on this browser must win over a stale verify.
  expect(filter).toMatchObject({
    endpoint: row.endpoint,
    ...row.keys,
    dailyOptIn: true,
    userId: "guest",
    id: reminder.id,
    updatedAt: reminder.updatedAt,
  });
  expect(write.$set).toEqual({
    userId: "me",
    timeZone: "America/New_York",
    nextReminderAt: expect.any(Date),
    updatedAt: expect.any(Date),
  });
  expect(options).toBeUndefined();
  // Another tab turned it off in the meantime.
  updateOne.mockResolvedValue({ acknowledged: true, modifiedCount: 0, matchedCount: 0 });
  expect(await (await verify(request(input))).json()).toEqual({ success: true, enabled: false });
  expect(fetchMock).not.toHaveBeenCalled();
});

it("keeps verification, removal and tests private and refuses an unspecified device", async () => {
  expect((await unsubscribe(request({}))).status).toBe(400);
  expect(deleteOne).not.toHaveBeenCalled();
  expect((await unsubscribe(request({ endpoint: row.endpoint, userId: "forged" }))).ok).toBe(true);
  expect(deleteOne.mock.calls[0][0]).toMatchObject({ userId: "me", endpoint: row.endpoint });
  expect((await testPush(request({ subscriptionId: "not-mine" }))).status).toBe(404);
  expect(fetchMock).not.toHaveBeenCalled();
  jest.mocked(getAuthenticatedUser).mockResolvedValue(null);
  for (const endpoint of [verify, subscribe, testPush, unsubscribe])
    expect((await endpoint(request(input))).status).toBe(401);
});

it("declines cross-site, implicit and malformed opt-ins", async () => {
  expect((await subscribe(request(input, "https://elsewhere.example"))).status).toBe(403);
  for (const body of [
    { ...input, hour: 2 },
    { ...input, dailyOptIn: false },
    { ...input, subscription: { ...row, keys: {} } },
    { ...input, subscription: { ...row, endpoint: "https://untrusted.example/" } },
  ]) {
    expect((await subscribe(request(body))).status).toBe(400);
  }
  expect(updateOne).not.toHaveBeenCalled();
});

it("allows trusted push services only and never follows redirects", async () => {
  for (const url of [
    "http://fcm.googleapis.com/x",
    "https://fcm.googleapis.com.example.org/z",
    "https://me@fcm.googleapis.com/x",
    "https://fcm.googleapis.com:444/x",
    "https://localhost/x",
    "data:text/plain,no",
  ])
    expect(supportedEndpoint(url)).toBe(false);
  for (const url of [
    row.endpoint,
    "https://web.push.apple.com/test",
    "https://updates.push.services.mozilla.com/wpush/v2/test",
    "https://db5.notify.windows.com/w/?token=abc",
  ])
    expect(supportedEndpoint(url)).toBe(true);
  expect(
    await sendBrowserPush({ ...reminder, endpoint: "https://elsewhere.example" }, "daily")
  ).toBe("invalid");
  expect(fetchMock).not.toHaveBeenCalled();
  expect(await sendBrowserPush(reminder, "daily")).toBe("sent");
  expect(fetchMock).toHaveBeenCalledWith(
    row.endpoint,
    expect.objectContaining({ redirect: "error", method: "POST" })
  );
  expect(jest.mocked(webpush.generateRequestDetails).mock.calls[0]?.[1]).not.toContain("answer");
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 410 }));
  expect(await sendBrowserPush(reminder, "daily")).toBe("expired");
});

it("follows the local calendar through DST and offsets with a half hour", () => {
  expect(nextReminder(new Date("2026-03-07T14:00:02Z"), "America/New_York", 9).toISOString()).toBe(
    "2026-03-08T13:00:00.000Z"
  );
  expect(nextReminder(new Date("2026-10-31T13:00:00Z"), "America/New_York", 9)).toEqual(at);
  expect(nextReminder(new Date("2026-01-01T02:01:00Z"), "Asia/Kolkata", 9).toISOString()).toBe(
    "2026-01-01T04:00:00.000Z"
  );
});

const daysBefore = (days: number) => new Date(at.getTime() - days * 86_400_000);
function fixture(
  rows: BrowserReminder[],
  played: string[] = [],
  published = true,
  stats: Array<{ userId: string; lastPlayDate?: Date }> = []
) {
  jest
    .mocked(getTodaysPuzzle)
    .mockResolvedValue({ success: published, puzzle: { difficulty: 5 } } as never);
  find.mockImplementation((name: string) => {
    if (name === "pushSubscriptions") return rows;
    const attempts = played.map((userId) => ({ userId, puzzleDate: "2026-11-01" }));
    return { toArray: async () => (name === "userStats" ? stats : attempts) };
  });
}
it("skips attempted dailies and claims a local date before delivery, even for retried jobs", async () => {
  fixture([reminder, { ...reminder, _id: "other", userId: "played" }], ["played"]);
  const result = await runDueReminders(at);
  expect(result).toMatchObject({ sent: 1, skipped: 1, failed: 0 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(updateOne.mock.invocationCallOrder[0]).toBeLessThan(
    fetchMock.mock.invocationCallOrder[0]!
  );
  expect(updateOne.mock.calls[0][0]).toMatchObject({
    _id: "current",
    userId: "me",
    dailyOptIn: true,
    nextReminderAt: at,
  });
  updateOne.mockResolvedValue({ matchedCount: 0, modifiedCount: 0 });
  await runDueReminders(at);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("stores the puzzle for a player whose day starts before anyone has opened it", async () => {
  const nine = new Date("2026-11-01T20:00:00Z");
  fixture([{ ...reminder, timeZone: "Pacific/Auckland", nextReminderAt: nine }]);
  expect(await runDueReminders(nine)).toMatchObject({ sent: 1 });
  expect(jest.mocked(getTodaysPuzzle).mock.calls).toEqual([
    [undefined, "2026-11-02", { allowAiGenerate: false }],
  ]);
});
it("slows down for players who stopped, and tells them", async () => {
  // The first of these weeks holds the night the clocks go back.
  const lastPlayed = { week: 7, between: 9, eightweeks: 56, gone: 70 };
  fixture(
    [
      ...Object.keys(lastPlayed).map((userId) => ({
        ...reminder,
        _id: userId,
        userId,
        updatedAt: daysBefore(400),
      })),
      { ...reminder, _id: "changed", userId: "changed", updatedAt: daysBefore(1) },
    ],
    [],
    true,
    Object.entries({ ...lastPlayed, changed: 300 }).map(([userId, days]) => ({
      userId,
      lastPlayDate: daysBefore(days),
    }))
  );
  expect(await runDueReminders(at)).toMatchObject({ sent: 3, skipped: 2, failed: 0 });
  const kinds = jest
    .mocked(webpush.generateRequestDetails)
    .mock.calls.map(([, message]) => JSON.parse(String(message)));
  expect(kinds).toEqual([{ kind: "weekly" }, { kind: "last" }, { kind: "daily" }]);
  // A quiet day still moves on to the next one, or the hourly job would find it for ever.
  expect(updateOne).toHaveBeenCalledTimes(5);
});
it("keeps quiet for missing puzzles, previously sent days, and stale jobs", async () => {
  fixture([reminder], [], false);
  await runDueReminders(at);
  fixture([
    { ...reminder, lastDailyKey: "2026-11-01" },
    { ...reminder, nextReminderAt: new Date(at.getTime() - 7200000) },
  ]);
  await runDueReminders(at);
  expect(fetchMock).not.toHaveBeenCalled();
});
it("retires permanent failures without deleting a replacement subscription", async () => {
  fixture([reminder]);
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
  expect(await runDueReminders(at)).toMatchObject({ sent: 0, expired: 1 });
  expect(deleteOne.mock.calls[0][0]).toMatchObject({ _id: "current", userId: "me", updatedAt: at });
});
