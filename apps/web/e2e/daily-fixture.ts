import { expect, type Page } from "@playwright/test";

export async function startDaily(
  page: Page,
  options: { anonymous?: boolean; riddle?: boolean; letters?: boolean; stack?: boolean } = {}
) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") {
      await route.fulfill({
        json: options.anonymous
          ? { authenticated: false }
          : {
              authenticated: true,
              user: { id: "e2e-player", username: "Player", isGuest: false },
            },
      });
    } else if (path === "/api/puzzle/session") {
      await route.fulfill({
        json: {
          success: true,
          puzzleId: "e2e-extended-daily",
          attempts: [],
          hintsUsed: 0,
          attemptsLeft: 3,
          maxAttempts: 3,
          gameOver: false,
          scoreLocked: false,
          phase: "scored",
          playMode: "extended",
        },
      });
    } else if (path === "/api/puzzles/guess") {
      await route.fulfill({ status: 503, json: { success: false, error: "Please try again." } });
    } else {
      await route.fulfill({
        json: {
          success: true,
          stats: { points: 10, streak: 2, maxStreak: 3, totalGames: 3, wins: 2, level: 1 },
          solves: [],
          percentiles: [],
        },
      });
    }
  });
  const search = new URLSearchParams({ test: "extended-daily" });
  if (options.anonymous) search.set("player", "guest");
  if (options.riddle) search.set("clue", "riddle");
  if (options.letters) search.set("clue", "letters");
  if (options.stack) search.set("clue", "stack");
  await page.goto("/?" + search);
  await waitForDaily(page);
}

export async function waitForDaily(page: Page) {
  // Guests can see an enabled server-rendered box before the game has hydrated.
  await expect(page.locator(".game-vv-shell")).toHaveAttribute("style", /--vv-height:/, {
    timeout: 45000,
  });
  await expect(page.getByRole("textbox", { name: "Your answer" })).toBeEnabled({ timeout: 45000 });
  await expect(page.getByRole("button", { name: "Submit answer" })).toHaveAttribute(
    "aria-busy",
    "false",
    { timeout: 45000 }
  );
}
