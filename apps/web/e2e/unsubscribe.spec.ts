import { expect, test } from "@playwright/test";

test.describe("Unsubscribe link", () => {
  // The page has to work in the plainest browser a mail app opens.
  test.use({ javaScriptEnabled: false });

  test("asks first, and only its button turns email off", async ({ page }) => {
    await page.goto("/unsubscribe?email=player%2Btag%40example.com");
    await expect(page.getByRole("heading", { name: "Turn off Rebuzzle emails?" })).toBeVisible();
    await expect(page.getByText("player+tag@example.com")).toBeVisible();

    const sent = page.waitForRequest((request) => request.method() === "POST");
    await page.getByRole("button", { name: "Turn off emails" }).click();
    expect(new URL((await sent).url()).searchParams.get("email")).toBe("player+tag@example.com");
    await expect(page.getByRole("heading", { name: "You’re unsubscribed." })).toBeVisible();
  });

  test("says when the link is broken", async ({ page }) => {
    await page.goto("/unsubscribe");
    await expect(
      page.getByRole("heading", { name: "This link has no email address." })
    ).toBeVisible();
    await page.goto("/unsubscribe?error=server-error");
    await expect(page.getByRole("heading", { name: "That didn’t go through." })).toBeVisible();
  });
});
