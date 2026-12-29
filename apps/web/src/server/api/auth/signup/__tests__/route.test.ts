jest.mock("@/server/request", () => ({
  cookies: jest.fn().mockResolvedValue({ get: () => undefined }),
}));
jest.mock("@/db", () => ({
  db: {
    userOps: { findByEmail: jest.fn(), isUsernameTaken: jest.fn() },
    userStatsOps: { findByUserId: jest.fn(), create: jest.fn() },
  },
}));
jest.mock("@/db/analytics-ops", () => ({ analyticsEventOps: { create: jest.fn() } }));
jest.mock("@/db/mongodb", () => ({ getCollection: jest.fn() }));
jest.mock("@/lib/auth", () => ({ createOrUpdateUser: jest.fn() }));
jest.mock("@/lib/cookies", () => ({ setAuthCookie: jest.fn() }));
jest.mock("@/lib/jwt", () => ({ signToken: jest.fn() }));
jest.mock("@/lib/middleware/rate-limit", () => ({
  rateLimiters: { auth: jest.fn().mockResolvedValue({ success: true }) },
}));
jest.mock("@/lib/notifications/email-service", () => ({ sendSignupWelcomeEmail: jest.fn() }));
jest.mock("@/lib/password", () => ({ hashPassword: jest.fn() }));

import { db } from "@/db";
import { getCollection } from "@/db/mongodb";
import { createOrUpdateUser } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { POST } from "../route";

const signUp = (email: string) =>
  POST(
    new Request("https://example.com/api/auth/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "Hayley", email, password: "secure-password" }),
    })
  );

it("rejects the reserved synthetic guest email domain before account creation", async () => {
  const response = await signUp("Taken@Guest.Rebuzzle.Local");

  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    error: "Choose an email address outside the guest domain",
  });
  expect(db.userOps.findByEmail).not.toHaveBeenCalled();
  expect(hashPassword).not.toHaveBeenCalled();
});

it("links an earlier subscription without turning an unsubscribed address back on", async () => {
  const findOne = jest.fn().mockResolvedValue({ email: "hayley@example.com", enabled: false });
  const updateOne = jest.fn();
  const insertOne = jest.fn();
  jest.mocked(getCollection).mockReturnValue({ findOne, updateOne, insertOne } as never);
  jest.mocked(createOrUpdateUser).mockResolvedValue(true as never);

  expect((await signUp("Hayley@example.com")).status).toBe(200);

  const [filter, { $set }] = updateOne.mock.calls[0];
  expect(filter).toEqual({ email: "hayley@example.com" });
  expect($set.userId).toEqual(expect.any(String));
  expect($set).not.toHaveProperty("enabled");
  expect(insertOne).not.toHaveBeenCalled();
});
