import { expect, test } from "@playwright/test";
import { reminderToken } from "./unsubscribe-link";

test.describe("Unsubscribe link", () => {
  // The page has to work in the plainest browser a mail app opens.
  test.use({ javaScriptEnabled: false });

  test("asks first, and only its button turns email off", async ({ page }) => {
    const token = await reminderToken();
    const response = await page.goto(`/unsubscribe?token=${token}`);
    expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
    expect(response?.headers()["cache-control"]).toContain("no-store");
    await expect(page.getByRole("heading", { name: "Turn off Rebuzzle emails?" })).toBeVisible();
    await expect(page.getByText("e2e-player+tag@example.com")).toHaveCount(0);

    const sent = page.waitForRequest((request) => request.method() === "POST");
    await page.getByRole("button", { name: "Turn off emails" }).click();
    const post = await sent;
    expect(new URL(post.url()).search).toBe("");
    expect(new URLSearchParams(post.postData() ?? "").get("token")).toBe(token);
    await expect(page.getByRole("heading", { name: "You’re unsubscribed." })).toBeVisible();
    expect(page.url()).not.toContain(token);
  });

  test("says when the link is broken", async ({ page }) => {
    for (const query of ["", "?userId=player", "?email=player%40example.com", "?error=invalid-link"]) {
      await page.goto(`/unsubscribe${query}`);
      await expect(page.getByRole("heading", { name: "This link is no longer valid." })).toBeVisible();
      await expect(page.getByRole("button", { name: "Turn off emails" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Email settings" })).toBeVisible();
    }
    await page.goto("/unsubscribe?error=server-error");
    await expect(page.getByRole("heading", { name: "That didn’t go through." })).toBeVisible();
  });
});
