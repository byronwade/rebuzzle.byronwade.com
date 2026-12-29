import { expect, test } from "@playwright/test";

const CRON_SECRET = process.env.CRON_SECRET || "playwright-cron-secret";

test.describe("Notification cron contracts", () => {
  test("afternoon puzzle email cron rejects missing auth", async ({ request }) => {
    const res = await request.get("/api/cron/send-notifications");
    expect(res.status()).toBe(401);
  });

  test("morning blog email cron rejects bad bearer token", async ({ request }) => {
    const res = await request.get("/api/cron/send-blog-emails", {
      headers: { Authorization: "Bearer wrong-secret" },
    });
    expect(res.status()).toBe(401);
  });

  test("cron accepts Bearer CRON_SECRET (503 without a database or puzzle)", async ({ request }) => {
    for (const job of ["send-notifications", "send-blog-emails", "streak-reminder"]) {
      const response = await request.get(`/api/cron/${job}`, {
        headers: { Authorization: `Bearer ${CRON_SECRET}` },
      });
      expect([200, 503]).toContain(response.status());
    }
  });

  test("unsubscribe JSON endpoint is public (not 401)", async ({ request }) => {
    const res = await request.get(
      "/api/notifications/email/unsubscribe?email=e2e-player%40example.com&format=json"
    );
    expect(res.status()).not.toBe(401);
  });
});
