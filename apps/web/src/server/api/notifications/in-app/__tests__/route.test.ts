const getAuthenticatedUser = jest.fn();
const find = jest.fn();
const sort = jest.fn(() => ({ limit }));
const limit = jest.fn(() => ({ toArray }));
const toArray = jest.fn();
const updateOne = jest.fn();
const findOne = jest.fn();

jest.mock("@/lib/auth-middleware", () => ({
  getAuthenticatedUser: (...args: unknown[]) => getAuthenticatedUser(...args),
}));
jest.mock("@/lib/middleware/rate-limit", () => ({
  rateLimiters: { api: jest.fn(async () => ({ success: true })) },
}));
jest.mock("@/lib/api-validation", () => ({
  sanitizeId: (value: string) => value,
}));
jest.mock("@/db/mongodb", () => ({
  getCollection: () => ({
    find: (...args: unknown[]) => {
      find(...args);
      return { sort };
    },
    updateOne: (...args: unknown[]) => updateOne(...args),
    findOne: (...args: unknown[]) => findOne(...args),
  }),
}));

import { GET, PATCH } from "../route";

describe("in-app notifications API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sort.mockImplementation(() => ({ limit }));
    limit.mockImplementation(() => ({ toArray }));
    findOne.mockResolvedValue(null);
  });

  it("rejects anonymous reads", async () => {
    getAuthenticatedUser.mockResolvedValue(null);
    const response = await GET(new Request("https://rebuzzle.test/api/notifications/in-app"));
    expect(response.status).toBe(401);
  });

  it("returns unread inbox for the authenticated user", async () => {
    getAuthenticatedUser.mockResolvedValue({ userId: "u1" });
    toArray.mockResolvedValue([
      {
        id: "n1",
        type: "puzzle_ready",
        title: "Today's puzzle",
        message: "Ready",
        link: "/",
        createdAt: new Date("2026-08-03T16:00:00.000Z"),
      },
    ]);

    const response = await GET(new Request("https://rebuzzle.test/api/notifications/in-app"));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.unreadCount).toBe(1);
    expect(body.notifications[0].id).toBe("n1");
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1", read: false }));
  });

  it("announces a puzzle once, for a day, and only until the player has a go", async () => {
    getAuthenticatedUser.mockResolvedValue({ userId: "u1" });
    const arrived = new Date("2026-12-29T16:00:00.000Z");
    toArray.mockResolvedValue([
      { id: "today", type: "puzzle_ready", createdAt: arrived },
      { id: "featured", type: "ugc_featured", createdAt: arrived },
      { id: "yesterday", type: "puzzle_ready", createdAt: new Date("2026-12-28T16:00:01.000Z") },
    ]);
    const shown = async () => {
      const request = new Request("https://rebuzzle.test/api/notifications/in-app");
      const { notifications, unreadCount } = await (await GET(request)).json();
      expect(unreadCount).toBe(notifications.length);
      return notifications.map(({ id }: { id: string }) => id);
    };

    const before = Date.now();
    expect(await shown()).toEqual(["today", "featured"]);
    const [{ $or }] = find.mock.calls[0];
    expect($or[0]).toEqual({ type: { $ne: "puzzle_ready" } });
    expect(before - $or[1].createdAt.$gte.getTime()).toBeLessThanOrEqual(86_400_000);
    expect(before - $or[1].createdAt.$gte.getTime()).toBeGreaterThan(86_300_000);

    findOne.mockResolvedValue({ _id: "a turn" });
    expect(await shown()).toEqual(["featured"]);
    expect(findOne).toHaveBeenLastCalledWith(
      { userId: "u1", puzzleDate: "2026-12-29" },
      expect.anything()
    );
  });

  it.each([
    ["a new", { puzzleDate: "2027-01-01" }],
    ["an already queued", { _id: "ready/2027-01-01/u1" }],
  ])("keeps %s daily reminder after unrelated guesses across midnight", async (_, fields) => {
    getAuthenticatedUser.mockResolvedValue({ userId: "u1" });
    // This reader's Jan 1 begins while the server is still on Dec 31.
    const createdAt = new Date("2026-12-31T16:00:00Z");
    toArray.mockResolvedValue([
      { id: "daily", type: "puzzle_ready", createdAt, ...fields },
      { id: "featured", type: "ugc_featured", createdAt },
    ]);
    const guesses = [
      {
        userId: "u1",
        puzzleDate: "archive:community",
        attemptedAt: new Date("2026-12-31T16:02:00Z"),
      },
      { userId: "u1", puzzleDate: "2026-12-31", attemptedAt: new Date("2026-12-31T16:03:00Z") },
      { userId: "u2", puzzleDate: "2027-01-01", attemptedAt: new Date("2026-12-31T16:04:00Z") },
    ];
    findOne.mockImplementation(({ userId, puzzleDate, attemptedAt }) =>
      guesses.find(
        (g) =>
          g.userId === userId &&
          (!puzzleDate || puzzleDate === g.puzzleDate) &&
          (!attemptedAt || g.attemptedAt >= attemptedAt.$gte)
      )
    );
    const read = async () => {
      const response = await GET(new Request("https://rebuzzle.test/api/notifications/in-app"));
      const { notifications } = await response.json();
      return notifications.map(({ id }: { id: string }) => id);
    };
    expect(await read()).toEqual(["daily", "featured"]);
    // A turn taken during dispatch also counts, even if insertion finishes later.
    guesses.push({
      userId: "u1",
      puzzleDate: "2027-01-01",
      attemptedAt: new Date("2026-12-31T15:59:59Z"),
    });
    expect(await read()).toEqual(["featured"]);
    expect(findOne).toHaveBeenLastCalledWith(
      { userId: "u1", puzzleDate: "2027-01-01" },
      { projection: { _id: 1 } }
    );
  });

  it("marks a notification read only for the owner", async () => {
    getAuthenticatedUser.mockResolvedValue({ userId: "u1" });
    updateOne.mockResolvedValue({ matchedCount: 1 });

    const response = await PATCH(
      new Request("https://rebuzzle.test/api/notifications/in-app", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: "n1" }),
      })
    );
    expect(response.status).toBe(200);
    expect(updateOne).toHaveBeenCalledWith(
      { id: "n1", userId: "u1" },
      expect.objectContaining({ $set: expect.objectContaining({ read: true }) })
    );
  });
});
