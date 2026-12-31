import type { BrowserContext } from "@playwright/test";
import { SignJWT } from "jose";

/** Matches the made-up secret playwright.config.ts gives the local test server. */
const SECRET = process.env.AUTH_SECRET || "playwright-test-auth-secret-32chars!!";

/** Signs a player in on the local test server, which trusts the cookie without a database. */
export async function signIn(context: BrowserContext, url = "http://127.0.0.1:3000") {
  const value = await new SignJWT({
    userId: "e2e-player",
    username: "Player",
    email: "player@example.com",
    isGuest: false,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(SECRET));
  await context.addCookies([{ name: "rebuzzle_auth", value, url }]);
}
