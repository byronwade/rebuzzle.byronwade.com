import { expect, test } from "@playwright/test";
import { startDaily, waitForDaily } from "./daily-fixture";

test("daily board and answer fit the viewport", async ({ browserName, page }, testInfo) => {
  test.setTimeout(120_000);
  if (browserName === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 3 });
  }
  await startDaily(page);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [375, 667],
    [768, 1024],
    [1024, 768],
    [1280, 800],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole("region", { name: "Puzzle" })).toBeInViewport();
    await expect(page.getByRole("textbox", { name: "Your answer" })).toBeInViewport();
    if (width < 1024) {
      const tab = page.locator('.tab-bar-item[aria-current="page"]');
      await expect(tab).toBeInViewport();
      // The icon must inherit the label color, even when the active key turns blue.
      const colors = await tab.evaluate((key) => ({
        icon: getComputedStyle(key.querySelector("svg")!).color,
        label: getComputedStyle(key).color,
        face: getComputedStyle(key).backgroundColor,
      }));
      expect(colors.icon).toBe(colors.label);
      expect(colors.icon).not.toBe(colors.face);
    }
    const controls = await page
      .locator("header.play-chrome :is(a, button), .answer-bar :is(button, textarea)")
      .evaluateAll((buttons) =>
        buttons
          .filter(
            (button): button is HTMLElement =>
              button instanceof HTMLElement && button.getClientRects().length > 0
          )
          .map((button) => {
            const { left, right } = button.getBoundingClientRect();
            return {
              name: button.getAttribute("aria-label"),
              left,
              right,
              width: button.offsetWidth,
              height: button.offsetHeight,
              header: Boolean(button.closest("header")),
            };
          })
      );
    expect(controls.filter((control) => control.header).length).toBeGreaterThanOrEqual(5);
    expect(controls.filter((control) => !control.header).length).toBeGreaterThanOrEqual(2);
    for (const [index, control] of controls.entries()) {
      const context = `${control.name} at ${width}px`;
      expect(control.width, context).toBeGreaterThanOrEqual(44);
      expect(control.height, context).toBeGreaterThanOrEqual(44);
      expect(control.right, context).toBeLessThanOrEqual(width);
      const previous = controls[index - 1];
      if (previous && control.header === previous.header) {
        expect(control.left, context).toBeGreaterThanOrEqual(previous.right);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width
    );
    if (process.env.REBUZZLE_CAPTURE) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: testInfo.outputPath(`daily-${width}.png`),
        animations: "disabled",
      });
    }
  }
});

test("a transport error keeps the draft and every scored turn available", async ({ page }) => {
  test.setTimeout(90000);
  await startDaily(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  await field.fill("honey bee");
  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/puzzles/guess")),
    field.press("Control+Enter"),
  ]);
  await expect(field).toBeEnabled();
  await expect(field).toHaveValue("honey bee");
  await expect(page.getByTestId("daily-turns")).toContainText("3 guesses left");
});

test("a hint can be reread, a repeat costs nothing and a slow AI reply never gates a solve", async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startDaily(page);
  const role = (name: RegExp) => page.getByRole("button", { name });
  const field = page.getByRole("textbox", { name: "Your answer" });
  const closeHint = async () => {
    if (testInfo.project.use.hasTouch) {
      await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).tap();
    } else {
      await page.keyboard.press("Escape");
    }
    await expect(page.getByRole("dialog")).toBeHidden();
  };
  await role(/^Hint · 2$/).click();
  await expect(page.getByRole("dialog")).toContainText("You can reread revealed hints for free.");
  await expect(page.getByText("Listen to the sounds.")).toHaveCount(0);
  await role(/^Reveal hint 1/).click();
  await expect(page.getByText("Listen to the sounds.")).toBeVisible();
  await closeHint();
  await role(/^Hint · 1$/).click();
  await expect(page.getByText("Listen to the sounds.")).toBeVisible();
  await closeHint();
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let quips = 0;
  await page.route("**/api/puzzles/quip", async (route) => {
    quips++;
    await held;
    await route.fulfill({ contentType: "text/plain", body: "All the pieces fit." }).catch(() => {});
  });
  const guesses: Array<{ guess: string; hintsUsed: number }> = [];
  await page.route("**/api/puzzles/guess", async (route) => {
    const body = route.request().postDataJSON();
    guesses.push(body);
    const correct = body.guess === "before";
    await route.fulfill({
      json: {
        success: true,
        playMode: "extended",
        scoreLocked: false,
        gameOver: correct,
        locked: correct,
        correct,
        phase: correct ? "solved" : "scored",
        attemptNumber: guesses.length,
        attemptsLeft: correct ? 0 : 2,
        similarity: correct ? 100 : 58,
        reaction: correct
          ? { tier: "correct", line: "All the pieces fit." }
          : { tier: "warm", line: "There’s a connection worth keeping." },
        ...(correct
          ? {
              answer: "before",
              explanation: "The sounds bee and four make before.",
              pointsEarned: 88,
              streak: 3,
              maxStreak: 3,
              guessDistribution: [0, 1, 0],
            }
          : {}),
      },
    });
  });
  try {
    await field.fill("bee hive");
    await field.press("Control+Enter");
    const marks = page.getByTestId("daily-turns");
    await expect(marks).toContainText("2 guesses left");
    await expect(marks.getByRole("img")).toHaveAttribute("aria-label", /Guess 1, warm/);
    expect(
      await marks.locator("[data-settle]").evaluate((el) => getComputedStyle(el).animationName)
    ).toBe("none");
    await expect(field).toHaveValue("");
    if (process.env.REBUZZLE_CAPTURE)
      await page.screenshot({ path: testInfo.outputPath("miss.png"), animations: "disabled" });
    await field.fill("  BEE   hive  ");
    await field.press("Control+Enter");
    await expect(page.getByText("Already tried. Your turns are unchanged.")).toBeVisible();
    await expect(field).toHaveValue("  BEE   hive  ");
    await expect(marks).toContainText("2 guesses left");
    expect(guesses).toHaveLength(1);
    expect(guesses[0]?.hintsUsed).toBe(1);
    await field.fill("before");
    await field.press("Control+Enter");
    await expect(page.getByText("The sounds bee and four make before.")).toBeVisible({
      timeout: 2500,
    });
    await expect(marks.getByRole("img")).toHaveAttribute("aria-label", /Guess 2, solved/);
    await expect.poll(() => quips).toBe(2);
    expect(guesses).toHaveLength(2);
    if (process.env.REBUZZLE_CAPTURE)
      await page.screenshot({ path: testInfo.outputPath("result.png"), animations: "disabled" });
  } finally {
    release();
  }
});

test("restored feedback and hints do not replay a turn or an AI request", async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 375, height: 667 });
  await startDaily(page);
  let quips = 0;
  await page.route("**/api/puzzles/quip", async (route) => {
    quips++;
    await route.abort();
  });
  await page.route("**/api/puzzle/session**", async (route) => {
    await route.fulfill({
      json: {
        success: true,
        puzzleId: "e2e-extended-daily",
        attempts: [
          {
            guess: "four bees",
            correct: false,
            attemptNumber: 1,
            similarity: 72,
            reaction: { tier: "close", line: "Very close." },
          },
        ],
        hintsUsed: 1,
        attemptsLeft: 2,
        maxAttempts: 3,
        gameOver: false,
        scoreLocked: false,
        phase: "scored",
        playMode: "extended",
      },
    });
  });
  await page.reload();
  await waitForDaily(page);
  const marks = page.getByTestId("daily-turns");
  await expect(marks).toContainText("2 guesses left");
  await expect(marks.getByRole("img")).toHaveAttribute("aria-label", /Guess 1, close/);
  await expect(marks.locator("[data-settle]")).toHaveCount(0);
  await page.getByRole("button", { name: /^Hint · 1$/ }).click();
  await expect(page.getByText("Listen to the sounds.")).toBeVisible();
  expect(quips).toBe(0);
  if (process.env.REBUZZLE_CAPTURE)
    await page.screenshot({ path: testInfo.outputPath("hint.png"), animations: "disabled" });
});
