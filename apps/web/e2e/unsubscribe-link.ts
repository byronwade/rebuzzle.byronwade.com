import { createUnsubscribeToken } from "../src/lib/notifications/unsubscribe-token";

/** Match the local Playwright server when it starts without an explicit test secret. */
export function reminderToken() {
  process.env.AUTH_SECRET ||= "playwright-test-auth-secret-32chars!!";
  return createUnsubscribeToken("e2e-player+tag@example.com");
}
