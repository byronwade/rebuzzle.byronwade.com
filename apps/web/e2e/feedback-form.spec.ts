import { expect, test } from "@playwright/test";

test("help feedback stays private and editable while the page loads", async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const responses: unknown[] = [];
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.resourceType() === "script") await pending;
    if (new URL(request.url()).pathname === "/api/feedback") {
      responses.push(request.postDataJSON());
      await route.fulfill({ json: { success: true } });
    } else {
      await route.continue();
    }
  });

  const submit = page.getByRole("button", { name: "Send feedback" });
  const message = "I liked the puzzle today.";
  const email = page.locator("#feedback-email");
  try {
    await page.goto("/how-it-works", { waitUntil: "commit" });
    await page.locator("#feedback-topic").selectOption("puzzle-quality");
    await page.locator("#feedback-message").fill(message);
    await page.locator("#feedback-name").fill("Mia");
    await email.fill("mia@example.test");
    await expect(page.locator("form").filter({ has: email })).toHaveAttribute("method", "post", {
      timeout: 2000,
    });
    await expect(submit).toBeDisabled({ timeout: 2000 });
    await email.press("Enter");
    expect(new URL(page.url()).search).toBe("");
  } finally {
    release();
  }

  await expect(submit).toBeEnabled({ timeout: 45_000 });
  await expect(email).toBeFocused();
  await expect(page.locator("#feedback-message")).toHaveValue(message);
  await email.press("Enter");
  await expect(page.getByText(/Got it .*thank you/i)).toBeVisible();
  expect(responses).toEqual([
    {
      topic: "puzzle-quality",
      message,
      name: "Mia",
      email: "mia@example.test",
      page: "/how-it-works",
      website: "",
    },
  ]);
});
