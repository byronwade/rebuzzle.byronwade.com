import { expect, test } from "@playwright/test";
import { live } from "./live";
import { signIn } from "./sign-in";

test.describe("Email notification settings", () => {
  test("the signed-out inbox gives a receipt without an email off switch", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/notifications/email/subscribe", (route) =>
      route.fulfill({ json: { success: true } })
    );
    await page.goto("/?test=extended-daily");
    await live(page);
    await page.getByRole("button", { name: /notifications.*email reminders/i }).click();
    await page.getByRole("button", { name: "Email me" }).click();
    const dialog = page.getByRole("dialog").filter({ has: page.locator("#guest-email") });
    await dialog.getByRole("textbox").fill("reader@example.com");
    await dialog.getByRole("button", { name: "Email me" }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Request received" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Turn off email" })).toHaveCount(0);
    await page.getByRole("button", { name: "Different email" }).click();
    await expect(page.getByRole("button", { name: "Email me" })).toBeVisible();
  });

  for (const signedIn of [false, true]) {
    test(`an unconfirmed request cannot edit a subscription when ${signedIn ? "another account is signed in" : "signed out"}`, async ({
      page,
      context,
      baseURL,
    }) => {
      if (signedIn) await signIn(context, baseURL);
      const requests: string[] = [];
      await page.route("**/api/notifications/email/status**", (route) =>
        route.fulfill({ json: { success: true, enabled: false } })
      );
      await page.route("**/api/notifications/email/subscribe", (route) => {
        requests.push(route.request().postDataJSON().preference);
        return route.fulfill({ json: { success: true, subscriptionId: "private" } });
      });
      await page.goto("/you");
      await live(page);
      const form = page.locator("form").filter({ has: page.locator("#email-daily") });
      await form.getByRole("textbox").fill("reader@example.com");
      await form.getByRole("button", { name: "Email me" }).click();
      await expect(form.getByRole("status")).toContainText("Request received");
      await expect(form.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
      await expect(form.getByText(/On for reader/)).toHaveCount(0);
      await expect(form.getByRole("button", { name: "Turn off" })).toHaveCount(0);
      await expect(form.getByRole("radio")).toHaveCount(0);
      const login = await form.getByRole("link", { name: "Log in" }).boundingBox();
      const other = await form.getByRole("button", { name: "Different email" }).boundingBox();
      expect(login).not.toBeNull();
      expect(other).toMatchObject({ width: login!.width, height: login!.height, y: login!.y });
      expect(login!.height).toBeGreaterThanOrEqual(44);
      await expect(form.locator("#email-recap")).toBeDisabled();
      await expect(form.locator("#email-daily")).toBeChecked();
      await form.getByRole("button", { name: "Different email" }).click();
      await expect(form.getByRole("textbox")).toBeVisible();
      expect(requests).toEqual(["daily"]);
    });
  }

  test("a signed-in reader can change a confirmed subscription and turn it off", async ({
    page,
    context,
    baseURL,
  }) => {
    await signIn(context, baseURL);
    let preference = "daily";
    let enabled = true;
    let updates = 0;
    await page.route("**/api/notifications/email/status**", (route) =>
      route.fulfill({ json: { success: true, enabled, preference, email: "player@example.com" } })
    );
    await page.route("**/api/notifications/email/subscribe", (route) => {
      preference = route.request().postDataJSON().preference;
      updates++;
      return route.fulfill({ json: { success: true } });
    });
    await page.route("**/api/notifications/email/unsubscribe**", (route) => {
      expect(route.request().postDataJSON()).toEqual({ userId: "e2e-player" });
      enabled = false;
      return route.fulfill({ json: { success: true } });
    });
    await page.goto("/you");
    const form = page.locator("form").filter({ has: page.locator("#email-daily") });
    await expect(form.getByText("On for player@example.com")).toBeVisible();
    await form.locator("#email-recap").click();
    await expect.poll(() => preference).toBe("recap");
    await expect(form.locator("#email-recap")).toBeChecked();
    await expect(form.getByRole("button", { name: "Turn off" })).toBeEnabled();
    await page.reload();
    await expect(form.locator("#email-recap")).toBeChecked();
    await form.getByRole("button", { name: "Turn off" }).click();
    await expect(form.getByRole("button", { name: "Email me" })).toBeVisible();
    expect(updates).toBe(1);
    expect(enabled).toBe(false);
  });

  test("an expired session cannot confirm a choice from a generic success response", async ({
    page,
    context,
    baseURL,
  }) => {
    await signIn(context, baseURL);
    let expired = false;
    await page.route("**/api/notifications/email/status**", (route) =>
      route.fulfill(
        expired
          ? { status: 401, json: { error: "Unauthorized" } }
          : { json: { enabled: true, preference: "daily", email: "player@example.com" } }
      )
    );
    await page.route("**/api/notifications/email/subscribe", (route) => {
      expired = true;
      return route.fulfill({ json: { success: true } });
    });
    await page.goto("/you");
    await expect(page.getByText("On for player@example.com")).toBeVisible();
    await page.locator("#email-recap").click();
    await expect(page.getByRole("status").filter({ hasText: "Request received" })).toBeVisible();
    await expect(page.locator("#email-daily")).toBeChecked();
    await expect(page.locator("#email-recap")).toBeDisabled();
  });

  test("settings page loads notification controls", async ({ page }) => {
    await page.route("**/api/auth/session**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: true,
          user: {
            id: "u1",
            email: "player@example.com",
            username: "Player",
            isGuest: false,
          },
        }),
      });
    });

    await page.route("**/api/notifications/email/status**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          enabled: true,
          email: "player@example.com",
        }),
      });
    });

    await page.goto("/settings");
    await expect(page.getByText(/email|notification/i).first()).toBeVisible({
      timeout: 20_000,
    });
  });
});
