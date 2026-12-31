import { expect, test } from "@playwright/test";

test("removing an account keeps other players' local notes and device settings", async ({
  page,
}) => {
  let deleted = false;
  let requests = 0;
  const expectedUsers: (string | null)[] = [];
  await page.route("**/api/auth/session**", async (route) => {
    await route.fulfill({
      json: deleted
        ? { authenticated: false }
        : {
            authenticated: true,
            user: { id: "member-1", username: "Mia", email: "mia@example.test", isGuest: false },
          },
    });
  });
  // No deletion can reach a real endpoint. Exercise rejection before successful removal.
  await page.route("**/api/user/account**", async (route) => {
    const request = route.request();
    expect(request.method()).toBe("DELETE");
    expectedUsers.push(await request.headerValue("x-rebuzzle-expected-user"));
    requests += 1;
    if (requests === 1) {
      await route.fulfill({ status: 403, json: { success: false, error: "Check your password." } });
      return;
    }
    deleted = true;
    await route.fulfill({ json: { success: true, deletedUserId: "member-1" } });
  });

  const keep = {
    "rebuzzle:journal:member-10": "another player's unsynced notes",
    "rebuzzle:daily-thought:member-10:today": "keep this draft",
    "rebuzzle:journal:guest": "anonymous notes",
    "rebuzzle:daily-thought:guest:today": "anonymous draft",
    "device-preference": "quiet",
  };
  const remove = {
    "rebuzzle:journal:member-1": "my notes",
    "rebuzzle:daily-thought:member-1:today": "my draft",
    "rebuzzle:daily-thought:member-1:yesterday": "older draft",
    user: JSON.stringify({ id: "member-1" }),
  };
  const seeded = { ...keep, ...remove };
  const readKeys = () =>
    page.evaluate(
      (keys) => Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])),
      Object.keys(seeded)
    );
  await page.route("**/api/auth/login", (route) => route.fulfill({ json: { success: true } }));
  await page.goto("/login?next=%2Fsettings");
  await expect(page.locator('form button[type="submit"]')).toBeEnabled({ timeout: 35_000 });
  await page.locator("#email").fill("mia@example.test");
  await page.locator("#password").fill("test-password");
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/settings$/, { timeout: 35_000 });
  await page.evaluate((values) => {
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  }, seeded);
  const password = page.getByLabel("Confirm your current password");
  await expect(password).toBeVisible({ timeout: 35_000 });
  const confirm = async () => {
    await page.getByTestId("deleteAccountButton").click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete account", exact: true })
      .click();
  };
  await password.fill("wrong");
  await confirm();
  await expect(page.getByText("Check your password.")).toBeVisible();
  expect(await readKeys()).toEqual(seeded);
  await password.fill("right");
  await confirm();
  await expect(page).toHaveURL(/\/$/);
  expect(await readKeys()).toEqual({
    ...keep,
    ...Object.fromEntries(Object.keys(remove).map((key) => [key, null])),
  });
  expect(expectedUsers).toEqual(["member-1", "member-1"]);
});
