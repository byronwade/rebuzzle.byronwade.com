import { expect, test } from "@playwright/test";
import { reminderToken } from "./unsubscribe-link";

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

  test("cron accepts Bearer CRON_SECRET (503 without a database or puzzle)", async ({
    request,
  }) => {
    for (const job of ["send-notifications", "send-blog-emails", "streak-reminder"]) {
      const response = await request.get(`/api/cron/${job}`, {
        headers: { Authorization: `Bearer ${CRON_SECRET}` },
      });
      expect([200, 503]).toContain(response.status());
    }
  });

  test("a mail app's unsubscribe button works signed out, and opening the link only asks", async ({
    request,
  }) => {
    const endpoint = "/api/notifications/email/unsubscribe";
    const token = await reminderToken();
    const link = `${endpoint}?token=${token}`;
    const form = { "List-Unsubscribe": "One-Click" };
    const pressed = await request.post(link, { form, maxRedirects: 0 });
    expect(pressed.status()).toBe(200);
    expect(await pressed.json()).toEqual({ success: true });
    for (const query of ["userId=e2e", "email=e2e-player%40example.com", "token=invalid"]) {
      expect((await request.post(`${endpoint}?${query}`, { form })).status()).toBe(400);
    }
    const opened = await request.get(link, { maxRedirects: 0 });
    expect(opened.status()).toBe(307);
    expect(opened.headers().location).toContain(`/unsubscribe?token=${token}`);
  });
});
