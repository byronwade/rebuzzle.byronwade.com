import { expect, type Page, type Route, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function openSample(page: Page) {
  const user = { id: "archive-player", username: "Player", isGuest: true };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/guest/lazy") {
      return route.fulfill({ json: { authenticated: true, success: true, user } });
    }
    if (path === "/api/user/plus") return route.fulfill({ json: { hasPlus: false } });
    if (path === "/api/puzzles/practice/sample") {
      return route.fulfill({
        json: { id: "practice-sample", puzzle: "R / OAD", puzzleType: "rebus" },
      });
    }
    if (path === "/api/puzzles/practice/guess") return wrongGuess(route);
    return route.fulfill({ json: {} });
  });
  await page.goto("/archive");
  await page.getByTestId("archiveFreeSample").click({ timeout: 45_000 });
  await expect(page.getByTestId("practiceAttemptsRemaining")).toHaveText("3 left");
}

function wrongGuess(route: Route) {
  const { attemptNumber } = route.request().postDataJSON();
  return route.fulfill({
    json: {
      success: true,
      correct: false,
      gameOver: attemptNumber === 3,
      attemptNumber,
      roundToken: `round-${attemptNumber}`,
    },
  });
}

async function exhaustGuesses(page: Page) {
  await openSample(page);
  const field = page.getByTestId("practiceAnswerField");
  for (const guess of ["first", "second", "last"]) {
    await field.fill(guess);
    await field.press("Enter");
    await expect(page.getByText(guess, { exact: true })).toBeVisible();
  }
  await expect(page.getByTestId("revealPracticeSolution")).toBeEnabled();
}

test("restarting practice discards a delayed solution from the last round", async ({ page }) => {
  await exhaustGuesses(page);
  const field = page.getByTestId("practiceAnswerField");
  const reveal = "**/api/puzzles/practice/reveal";
  let reply!: Route;
  await page.route(reveal, (route) => {
    reply = route;
  });
  await page.getByTestId("revealPracticeSolution").click();
  await expect.poll(() => reply?.request().postDataJSON()?.roundToken).toBe("round-3");
  await page.getByTestId("restartPracticeRound").click();
  await expect(page.getByTestId("practiceAttemptsRemaining")).toHaveText("3 left");
  const delivered = page.waitForResponse(reveal);
  await reply.fulfill({ json: { success: true, answer: "Old answer" } });
  await (await delivered).finished();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  );
  await expect(page.getByTestId("practiceSolutionCard")).toHaveCount(0);
  await expect(field).toBeEditable();
  await field.fill("fresh try");
  await field.press("Enter");
  await expect(page.getByTestId("practiceAttemptsRemaining")).toHaveText("2 left");
});

test("a failed reveal can be retried before starting a clean round on a small phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await exhaustGuesses(page);
  let attempts = 0;
  await page.route("**/api/puzzles/practice/reveal", (route) => {
    attempts++;
    return attempts === 1
      ? route.fulfill({ status: 503, json: { error: "Please try again." } })
      : route.fulfill({ json: { success: true, answer: "Road split" } });
  });
  const reveal = page.getByTestId("revealPracticeSolution");
  await reveal.tap();
  await expect(page.getByRole("alert").filter({ hasText: "Please try again." })).toBeVisible();
  await expect(page.getByTestId("practiceSolutionCard")).toHaveCount(0);
  await reveal.tap();
  await expect(page.getByTestId("practiceSolutionAnswer")).toHaveText("Road split");
  await page.getByTestId("restartPracticeRound").tap();
  await expect(page.getByTestId("practiceAnswerField")).toHaveValue("");
  await expect(page.getByTestId("practiceSolutionCard")).toHaveCount(0);
  await expect(page.getByTestId("practiceAttemptsRemaining")).toHaveText("3 left");
  await expect(page.getByTestId("checkPracticeAnswer")).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("a pending practice check keeps the field editable and the next guess intact", async ({
  page,
}) => {
  await openSample(page);
  let pending!: Route;
  await page.route("**/api/puzzles/practice/guess", (route) => {
    pending = route;
  });
  const field = page.getByTestId("practiceAnswerField");
  const check = page.getByTestId("checkPracticeAnswer");
  await field.fill("first");
  await expect(check).toHaveCSS("box-shadow", /0px 3px 0px/);
  const size = await check.boundingBox();
  await check.tap();
  await expect.poll(() => pending?.request().postDataJSON()?.guess).toBe("first");
  try {
    await expect(check).toBeDisabled();
    await expect(check).toHaveText("Check");
    await expect(check).toHaveAttribute("aria-busy", "true");
    expect((await check.boundingBox())!.width).toBe(size!.width);
    await expect(field).toBeFocused();
    await expect(field).toBeEditable();
    await field.fill("next");
  } finally {
    await wrongGuess(pending);
  }
  await expect(page.getByTestId("practiceAttemptsRemaining")).toHaveText("2 left");
  await expect(field).toHaveValue("next");
  await expect(field).toBeFocused();
  await expect(check).toBeEnabled();
});

test("correcting a guess back to its original text still counts as a new draft", async ({
  page,
}) => {
  await openSample(page);
  const field = page.getByTestId("practiceAnswerField");
  let pending!: Route;
  await page.route("**/api/puzzles/practice/guess", (route) => {
    pending = route;
  });
  await field.fill("same");
  await field.press("Enter");
  await expect.poll(() => pending?.request().postDataJSON()?.guess).toBe("same");
  await field.fill("");
  await field.fill("same");
  await wrongGuess(pending);
  await expect(page.getByTestId("practiceAttemptsRemaining")).toHaveText("2 left");
  await expect(field).toHaveValue("same");
});
