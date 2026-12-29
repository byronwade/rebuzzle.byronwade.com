import { expect, test } from "@playwright/test";

/** Every time below is nine in the evening in New York, when UTC is already a day ahead. */
test.describe("A puzzle’s own day", () => {
  test.use({ timezoneId: "America/New_York" });

  test("a blog post keeps its date, and its answer until the day is over", async ({ page }) => {
    const broken: string[] = [];
    page.on("pageerror", (error) => broken.push(error.message));
    await page.clock.setFixedTime("2026-08-02T21:00:00-04:00");

    await page.goto("/blog");
    await expect(page.getByText("Today", { exact: true })).toBeVisible();
    await expect(page.getByText(/^August 2, 2026 · /)).toBeVisible();

    await page.goto("/blog/cracking-the-code-a-rebus-puzzle-challenge-2026-08-02");
    const locked = page.getByRole("link", { name: "Play it first" });
    const reveal = page.getByRole("button", { name: "Reveal solution" });
    await expect(locked).toBeVisible();
    await expect(reveal).toHaveCount(0);
    await expect(page.getByText("August 2, 2026", { exact: true })).toBeVisible();

    /** What the board leaves behind when a daily ends on this device. */
    const finished = (puzzleDate: string) =>
      page.evaluate((day) => {
        localStorage.setItem("lastGameSolution:v1", JSON.stringify({ puzzleDate: day }));
        window.dispatchEvent(new Event("rebuzzle:storage:lastGameSolution:v1"));
      }, puzzleDate);
    await finished("2026-08-01");
    await expect(locked).toBeVisible();
    await finished("2026-08-02");
    await expect(reveal).toBeVisible();

    await finished("2026-07-31");
    await expect(locked).toBeVisible();
    await page.clock.setFixedTime("2026-08-03T00:30:00-04:00");
    await finished("2026-08-01");
    await expect(reveal).toBeVisible();
    expect(broken).toEqual([]);
  });

  test("a shared result names the day of its puzzle", async ({ page }) => {
    await page.clock.setFixedTime("2026-12-28T21:00:00-05:00");
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            document.documentElement.dataset.copied = text;
          },
        },
      });
    });
    await page.route("**/api/**", (route) =>
      route.fulfill({
        json: route.request().url().includes("/api/puzzle/session")
          ? {
              success: true,
              puzzleId: "e2e-extended-daily",
              puzzleDate: "2026-12-28",
              attempts: [
                { guess: "bee hive", correct: false, attemptNumber: 1 },
                { guess: "before", correct: true, attemptNumber: 2 },
              ],
              hintsUsed: 0,
              attemptsLeft: 1,
              maxAttempts: 3,
              gameOver: true,
              wasSuccessful: true,
              answer: "before",
              explanation: "Bee and four sound like before.",
              phase: "solved",
              scoreLocked: false,
              playMode: "extended",
            }
          : { success: true },
      })
    );
    await page.goto("/?test=extended-daily");
    await page.getByRole("button", { name: "Copy", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-copied", /^Rebuzzle Dec 28 · 2\/3/);
  });
});
