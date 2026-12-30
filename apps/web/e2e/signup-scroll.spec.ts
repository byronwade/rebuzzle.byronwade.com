import { expect, test } from "@playwright/test";

test.describe("Signup and scrolling pages", () => {
  test.use({ viewport: { width: 390, height: 667 } });

  for (const action of ["login", "signup", "forgot-password", "reset-password"]) {
    test(action + " keeps early typing and waits for a safe submit", async ({ page }) => {
      let release!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      const submitted: unknown[] = [];
      await page.route("**/*", async (route) => {
        const request = route.request();
        if (request.resourceType() === "script") await pending;
        if (new URL(request.url()).pathname === "/api/auth/" + action) {
          submitted.push(request.postDataJSON());
          await route.fulfill({ status: 400, json: { error: "Test response" } });
        } else {
          await route.continue();
        }
      });

      const reset = action === "reset-password";
      const path = "/" + action + (reset ? "?token=test-token" : "");
      const form = page.locator("form").filter({ has: page.locator("#email, #password") });
      const submit = form.locator('button[type="submit"]');
      const fields: Record<string, string> = {};
      if (action === "signup") fields.username = "Mia";
      if (!reset) fields.email = "mia@example.test";
      if (action !== "forgot-password") fields.password = "test-password";
      if (action === "signup" || reset) fields.confirmPassword = "test-password";
      const last = form.locator("input").last();
      try {
        await page.goto(path, { waitUntil: "commit" });
        for (const [name, value] of Object.entries(fields)) {
          await form.locator('input[name="' + name + '"]').fill(value);
        }
        await expect(form).toHaveAttribute("method", "post", { timeout: 2000 });
        await expect(submit).toBeDisabled({ timeout: 2000 });
        await last.press("Enter");
        expect(new URL(page.url()).searchParams.has("email")).toBe(false);
        expect(new URL(page.url()).searchParams.has("password")).toBe(false);
        expect(submitted).toHaveLength(0);
      } finally {
        release();
      }
      await expect(submit).toBeEnabled({ timeout: 45_000 });
      for (const [name, value] of Object.entries(fields)) {
        await expect(form.locator('input[name="' + name + '"]')).toHaveValue(value);
      }
      await expect(last).toBeFocused();
      await last.press("Enter");
      const expected = { ...fields };
      delete expected.confirmPassword;
      if (reset) expected.token = "test-token";
      await expect.poll(() => submitted).toEqual([expected]);
      await expect(submit).toBeEnabled();
    });
  }

  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test(`the ink login key keeps focus and shows a press with motion set to ${reducedMotion}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ reducedMotion });
      await page.goto("/login");
      const key = page.locator('form button[type="submit"]');
      await expect(key).toBeEnabled();
      await page.keyboard.press("Tab");
      await key.focus();
      await expect(key).toBeFocused();
      await expect(key).toHaveCSS("outline-style", "solid");
      await expect(key).toHaveCSS("box-shadow", /0px 3px 0px/);
      await key.hover();
      await page.mouse.down();
      try {
        await expect(key).toHaveCSS("box-shadow", "none");
        await expect(key).toHaveCSS("scale", /^(none|1)$/);
        if (reducedMotion === "reduce") {
          await expect(key).toHaveCSS("transform", "none");
        } else {
          await expect(key).toHaveCSS("transform", /matrix\(1, 0, 0, 1, 0, 2\)/);
        }
      } finally {
        await page.mouse.move(2, 2);
        await page.mouse.up();
      }
      await expect(key).toHaveCSS("box-shadow", /0px 3px 0px/);
    });
  }

  test("the login key clears the tabs before and after focus on a short phone", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/login");
    const key = page.locator('form button[type="submit"]');
    await expect(key).toBeEnabled();
    await page.evaluate(() => document.fonts.ready);
    const tabs = page.getByRole("navigation", { name: "Game menu" });
    await expect(tabs).toBeVisible();
    const checkPlacement = async () => {
      const button = await key.boundingBox();
      const menu = await tabs.boundingBox();
      expect(button!.y + button!.height + 8).toBeLessThanOrEqual(menu!.y);
      expect(
        await key.evaluate((el) => {
          const bounds = el.getBoundingClientRect();
          return el.contains(
            document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
          );
        })
      ).toBe(true);
    };
    await checkPlacement();
    await page.keyboard.press("Tab");
    await key.focus();
    await expect(key).toBeFocused();
    await checkPlacement();
  });

  test("create account page scrolls on a narrow viewport", async ({
    page,
    browserName,
    isMobile,
  }) => {
    await page.goto("/signup");
    await expect(page.getByRole("heading", { name: /create your account/i })).toBeVisible({
      timeout: 15_000,
    });

    const metrics = await page.evaluate(() => {
      const root = document.documentElement;
      return {
        scrollHeight: root.scrollHeight,
        clientHeight: root.clientHeight,
        rootOverflow: getComputedStyle(root).overflowY,
        bodyOverflow: getComputedStyle(document.body).overflowY,
      };
    });

    expect(metrics.rootOverflow).not.toBe("hidden");
    expect(metrics.bodyOverflow).not.toBe("hidden");
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);

    if (browserName === "webkit" && isMobile) {
      // Playwright's mobile WebKit has no wheel device.
      await page.evaluate(() => window.scrollBy(0, 500));
    } else {
      await page.mouse.move(200, 300);
      await page.mouse.wheel(0, 500);
    }
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(40);
  });

  test("leftover game-page overflow lock is cleared on a scrolling route", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible({
      timeout: 15_000,
    });

    await page.evaluate(() => {
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
      document.body.style.overscrollBehavior = "none";
    });

    await page.goto("/signup");
    await expect(page.getByRole("heading", { name: /create your account/i })).toBeVisible({
      timeout: 15_000,
    });

    const overflow = await page.evaluate(() => ({
      root: document.documentElement.style.overflow,
      body: document.body.style.overflow,
      overscroll: document.body.style.overscrollBehavior,
    }));

    expect(overflow.root).not.toBe("hidden");
    expect(overflow.body).not.toBe("hidden");
    expect(overflow.overscroll).not.toBe("none");
  });
});
