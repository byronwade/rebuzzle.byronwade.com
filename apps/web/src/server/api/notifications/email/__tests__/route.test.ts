import { getCollection } from "@/db/mongodb";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { sendNotificationWelcomeEmail } from "@/lib/notifications/email-service";
import { createUnsubscribeToken } from "@/lib/notifications/unsubscribe-token";
import { GET as status } from "../status/route";
import { POST as subscribe } from "../subscribe/route";
import { GET as openLink, POST as unsubscribe } from "../unsubscribe/route";

jest.mock("@/db/mongodb", () => ({ getCollection: jest.fn() }));
jest.mock("@/lib/auth-middleware", () => ({ getAuthenticatedUser: jest.fn() }));
jest.mock("@/lib/middleware/rate-limit", () => ({
  rateLimit: () => jest.fn().mockResolvedValue({ success: true }),
}));
jest.mock("@/lib/notifications/email-service", () => ({
  sendNotificationWelcomeEmail: jest.fn().mockResolvedValue({ success: true }),
}));

const findOne = jest.fn();
const insertOne = jest.fn();
const updateOne = jest.fn();
const updateMany = jest.fn();
const member = { userId: "u1", username: "Player", email: "Player@Example.com" };
const guest = { userId: "g1", username: "Guest", email: "guest_1@guest.rebuzzle.local" };

const post = (body: object) =>
  new Request("https://rebuzzle.test/api/notifications/email/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const signIn = (player: typeof member | null) =>
  jest.mocked(getAuthenticatedUser).mockResolvedValue(player as never);

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(getCollection)
    .mockReturnValue({ findOne, insertOne, updateOne, updateMany } as never);
  findOne.mockResolvedValue(null);
  updateMany.mockResolvedValue({ modifiedCount: 1 });
  signIn(member);
});

describe("choosing an email", () => {
  it("saves the choice for a new address and defaults to the daily puzzle", async () => {
    expect((await subscribe(post({ email: " Player@example.com ", preference: "recap" }))).ok).toBe(
      true
    );
    expect(insertOne).toHaveBeenLastCalledWith(
      expect.objectContaining({
        email: "player@example.com",
        emailPreference: "recap",
        enabled: true,
        userId: "u1",
      })
    );
    await subscribe(post({ email: "player@example.com", userId: "forged" }));
    expect(insertOne).toHaveBeenLastCalledWith(
      expect.objectContaining({ emailPreference: "daily", userId: "u1" })
    );
    expect(sendNotificationWelcomeEmail).toHaveBeenNthCalledWith(1, "player@example.com", "recap");
    expect(sendNotificationWelcomeEmail).toHaveBeenCalledTimes(2);
  });

  it("keeps a saved choice when an older client sends none", async () => {
    findOne.mockResolvedValue({ id: "s1", userId: "u1", emailPreference: "recap", enabled: false });
    await subscribe(post({ email: "player@example.com" }));
    const [, { $set }] = updateOne.mock.calls[0];
    expect($set.enabled).toBe(true);
    expect($set).not.toHaveProperty("emailPreference");
    await subscribe(post({ email: "player@example.com", preference: "daily" }));
    expect(updateOne.mock.calls[1][1].$set.emailPreference).toBe("daily");
    expect(sendNotificationWelcomeEmail).not.toHaveBeenCalled();
  });

  it("refuses unknown choices, unreachable addresses and a streak with no player", async () => {
    for (const body of [
      { email: "player@example.com", preference: "hourly" },
      { email: "player@example.com", preference: null },
      { email: guest.email },
      { email: "nope" },
      { email: { $ne: "" } },
    ]) {
      expect((await subscribe(post(body))).status).toBe(400);
    }
    signIn(null);
    expect(
      (await subscribe(post({ email: "player@example.com", preference: "streak" }))).status
    ).toBe(400);
    expect(findOne).not.toHaveBeenCalled();
    expect(insertOne).not.toHaveBeenCalled();
  });

  it("lets nobody else change, revive or claim a subscription, and does not say so", async () => {
    signIn({ ...member, userId: "stranger", email: "stranger@example.com" });
    for (const existing of [
      { id: "s1", enabled: false },
      { id: "s1", enabled: true },
      { id: "s1", enabled: true, userId: "u1" },
    ]) {
      findOne.mockResolvedValue(existing);
      const response = await subscribe(post({ email: "player@example.com", preference: "recap" }));
      expect(await response.json()).toMatchObject({ success: true, subscriptionId: "s1" });
    }
    expect(updateOne).not.toHaveBeenCalled();
    expect(sendNotificationWelcomeEmail).not.toHaveBeenCalled();
  });

  it("leaves a subscription with the account it belongs to", async () => {
    // The address is this player's, but another account already owns the row.
    findOne.mockResolvedValue({ id: "s1", enabled: false, userId: "u0" });
    await subscribe(post({ email: "player@example.com", preference: "recap" }));
    expect(updateOne.mock.calls[0][1].$set).toMatchObject({ enabled: true, userId: "u0" });
    // One that belongs to nobody yet is linked to the player who asked.
    findOne.mockResolvedValue({ id: "s1", enabled: false });
    await subscribe(post({ email: "player@example.com", preference: "recap" }));
    expect(updateOne.mock.calls[1][1].$set).toMatchObject({ enabled: true, userId: "u1" });
  });

  it("does not leak the address when the database fails", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    insertOne.mockRejectedValueOnce(new Error("dup key: player@example.com"));
    const response = await subscribe(post({ email: "player@example.com" }));
    expect(response.status).toBe(500);
    expect(JSON.stringify([await response.json(), log.mock.calls])).not.toContain("player@");
    log.mockRestore();
  });
});

describe("a player's own subscriptions", () => {
  const ask = () =>
    status(new Request("https://rebuzzle.test/api/notifications/email/status?userId=u1"));

  it("reports the active one and its choice", async () => {
    findOne.mockResolvedValue({
      id: "s1",
      enabled: true,
      email: "player@example.com",
      emailPreference: "streak",
    });
    expect(await (await ask()).json()).toMatchObject({
      enabled: true,
      preference: "streak",
      email: "player@example.com",
    });
    const [filter, options] = findOne.mock.calls[0];
    expect(filter.$or).toEqual([{ userId: "u1" }, { email: "player@example.com" }]);
    expect(filter.email.$not.test("guest_1@guest.rebuzzle.local")).toBe(true);
    expect(options.sort).toMatchObject({ enabled: -1 });
  });

  it("treats older rows as the daily puzzle and hides an inactive address", async () => {
    findOne.mockResolvedValue({ id: "s1", enabled: false, email: "player@example.com" });
    const body = await (await ask()).json();
    expect(body).toMatchObject({ enabled: false, preference: "daily" });
    expect(body.email).toBeUndefined();
  });

  it("turns off every subscription that reaches the player", async () => {
    expect((await unsubscribe(post({ userId: "u1" }))).ok).toBe(true);
    const [filter, write] = updateMany.mock.calls[0];
    expect(filter.$or).toEqual([{ userId: "u1" }, { email: "player@example.com" }]);
    expect(write.$set.enabled).toBe(false);
    signIn(null);
    expect((await unsubscribe(post({ userId: "u1" }))).status).toBe(401);
    signIn(guest);
    expect((await unsubscribe(post({ userId: "u1" }))).status).toBe(401);
    expect(updateMany).toHaveBeenCalledTimes(1);
  });
});

describe("the link in an email", () => {
  const press = (query: string, body: BodyInit) =>
    unsubscribe(
      new Request(`https://rebuzzle.test/api/notifications/email/unsubscribe${query}`, {
        method: "POST",
        body,
      })
    );
  const oneClick = { "List-Unsubscribe": "One-Click" };

  const originalEnv = process.env;
  let token: string;

  beforeEach(async () => {
    signIn(null);
    process.env = { ...originalEnv, AUTH_SECRET: "test-only-mock-reminder-delivery-secret" };
    token = await createUnsubscribeToken("Player@Example.com ");
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.useRealTimers();
  });

  it("requires an issued reminder link before changing any subscription", async () => {
    for (const query of ["?userId=u1", "?email=player%40example.com"]) {
      expect((await press(query, new URLSearchParams(oneClick))).status).toBe(400);
      const page = await press(query, new URLSearchParams());
      expect(page.headers.get("location")).toBe("/unsubscribe?error=invalid-link");
    }
    expect(updateOne).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("rejects invalid, ambiguous and expired links without changing any address", async () => {
    for (const query of [
      "?token=invalid",
      `?token=${token}&userId=u1`,
      `?token=${token}&email=other%40example.com`,
      `?token=${token}&token=${token}`,
    ]) {
      expect((await press(query, new URLSearchParams(oneClick))).status).toBe(400);
    }
    const query = `?token=${token}`;
    expect((await press(query, new URLSearchParams({ ...oneClick, token }))).status).toBe(400);
    expect((await press(query, new URLSearchParams({ "List-Unsubscribe": "No" }))).status).toBe(
      400
    );
    jest.useFakeTimers().setSystemTime(Date.now() + 91 * 86_400_000);
    expect((await press(query, new URLSearchParams(oneClick))).status).toBe(400);
    const page = await press("", new URLSearchParams({ token }));
    expect(page.headers.get("location")).toBe("/unsubscribe?error=invalid-link");
    expect(updateOne).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("answers a mail app's button directly, in either form encoding", async () => {
    const multipart = new FormData();
    multipart.set("List-Unsubscribe", "One-Click");
    for (const body of [new URLSearchParams(oneClick), multipart]) {
      expect((await press(`?token=${token}`, body)).status).toBe(200);
      expect(updateOne).toHaveBeenLastCalledWith(
        { email: "player@example.com" },
        { $set: { enabled: false, updatedAt: expect.any(Date) } }
      );
    }
    expect((await press("", new URLSearchParams(oneClick))).status).toBe(400);
  });

  it("changes nothing when it is only opened, as mail scanners do", () => {
    const link = "https://rebuzzle.test/api/notifications/email/unsubscribe";
    const opened = openLink(new Request(`${link}?token=${token}&utm_source=mail`));
    expect(opened.headers.get("location")).toBe(`https://rebuzzle.test/unsubscribe?token=${token}`);
    expect(opened.headers.get("referrer-policy")).toBe("no-referrer");
    expect(opened.headers.get("cache-control")).toContain("no-store");
    expect(
      openLink(new Request(`${link}?email=player%40example.com`)).headers.get("location")
    ).toBe("https://rebuzzle.test/unsubscribe?error=invalid-link");
    expect(updateOne).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("brings the button on our own page back to that page", async () => {
    const button = async (value: string) =>
      (await press("", new URLSearchParams({ token: value }))).headers.get("location");
    expect(await button(token)).toBe("/unsubscribe?success=true");
    expect(await button("")).toBe("/unsubscribe?error=invalid-link");
    expect(updateOne).toHaveBeenCalledTimes(1);
    expect(updateOne.mock.calls[0][0]).toEqual({ email: "player@example.com" });

    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    updateOne.mockRejectedValueOnce(new Error("lost player@example.com"));
    expect(await button(token)).toBe("/unsubscribe?error=server-error");
    expect(JSON.stringify(log.mock.calls)).not.toContain("player@");
    log.mockRestore();
  });
});
