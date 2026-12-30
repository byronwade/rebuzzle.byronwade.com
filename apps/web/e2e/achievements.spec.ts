import { readFileSync } from "node:fs";
import { expect, type Page, type Route, test } from "@playwright/test";
import { live } from "./live";

/** A server reply with a new rank in it, shared with the iOS app's tests. */
const { progression } = JSON.parse(
  readFileSync(
    new URL(
      "../../ios/Core/Tests/RebuzzleCoreTests/Fixtures/journey-progress.json",
      import.meta.url
    ),
    "utf8"
  )
).newRank;
progression.today.puzzleDate = "2026-12-28"; // The test board's own day.

/** Solves the test board on the first guess, with the player's progress answered by the test. */
async function solve(page: Page, onProgress: (route: Route) => Promise<void>) {
  await page.route("**/api/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/user/progress") return onProgress(route);
    if (pathname === "/api/puzzle/session") {
      return route.fulfill({
        json: {
          success: true,
          puzzleId: "e2e-extended-daily",
          puzzleDate: "2026-12-28",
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
    }
    if (pathname === "/api/puzzles/guess") {
      return route.fulfill({
        json: {
          success: true,
          correct: true,
          phase: "solved",
          scoreLocked: false,
          playMode: "extended",
          attemptNumber: 1,
          attemptsLeft: 0,
          gameOver: true,
          locked: true,
          similarity: 100,
          reaction: { tier: "correct", line: "All the pieces fit." },
          answer: "before",
          explanation: "Bee and four sound like before.",
          pointsEarned: 88,
          streak: 27,
        },
      });
    }
    return route.fulfill({ json: { success: true } });
  });
  await page.goto("/?test=extended-daily");
  const answer = page.getByRole("textbox", { name: "Your answer" });
  await expect(answer).toBeEnabled();
  await answer.fill("before");
  await answer.press("Control+Enter");
  await expect(page.getByText("Solved", { exact: true }).first()).toBeVisible();
}

test.describe("Achievements", () => {
  test("API returns the full catalog including Social Butterfly", async ({ request }) => {
    const res = await request.get("/api/achievements");
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.achievements.length).toBeGreaterThanOrEqual(100);

    const share = body.achievements.find((a: { id: string }) => a.id === "share_first");
    expect(share).toBeDefined();
    expect(share.name).toBe("Social Butterfly");

    const first = body.achievements.find((a: { id: string }) => a.id === "first_steps");
    expect(first).toBeDefined();
  });

  test("a visitor can look through every medal and jump to one", async ({ page }) => {
    await page.goto("/achievements");
    await live(page);
    await expect(page.getByRole("heading", { level: 1, name: "Medals." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Play today’s puzzle" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Nearly impossible" })).toBeVisible();

    await page.getByRole("link", { name: /Three in a Row/ }).click();
    await expect(page).toHaveURL(/\/achievements#streak$/);
    const streak = page.getByRole("tablist", { name: "Daily streak" });
    await expect(streak).toBeInViewport();

    await streak.getByRole("tab", { name: /^Three in a Row/ }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(streak.getByRole("tab", { name: /^One Full Week/ })).toBeFocused();
    await expect(page.getByRole("tabpanel", { name: /^One Full Week/ })).toBeVisible();
  });

  test.describe("on a short phone", () => {
    test.use({ viewport: { width: 360, height: 640 } });

    test("a new rank waits for a tap, fills the screen, then hands back", async ({ page }) => {
      const seen: unknown[] = [];
      const blocked: string[] = [];
      page.on("console", (message) => {
        if (message.text().includes("Content Security Policy")) blocked.push(message.text());
      });
      await solve(page, async (route) => {
        if (route.request().method() === "PATCH") seen.push(route.request().postDataJSON());
        await route.fulfill({ json: { success: true, progression } });
      });

      const dock = page.getByRole("region", { name: "What’s next" });
      const invitation = dock.getByRole("button", { name: "See your new rank" });
      await expect(invitation).toBeInViewport({ ratio: 1 });
      await expect(dock.getByText("Next puzzle")).toBeInViewport({ ratio: 1 });
      await expect(dock.getByRole("link", { name: "Reminders" })).toBeHidden();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(seen).toEqual([]);

      await invitation.click();
      const moment = page.getByRole("dialog", { name: "New rank Code cracker" });
      await expect(moment.getByRole("heading", { name: "Code cracker" })).toBeFocused();
      await expect.poll(() => seen).toEqual([{ seenThrough: progression.evaluatedAt }]);

      // The first moments ignore taps, so that a double tap can't skip the screen.
      await expect(async () => {
        await moment.getByRole("button", { name: "Continue" }).click({ timeout: 1000 });
        await expect(moment).toBeHidden({ timeout: 1000 });
      }).toPass();
      await expect(page.getByRole("button", { name: "See it again" })).toBeFocused();
      await expect(dock.getByRole("link", { name: "Reminders" })).toBeVisible();
      // Our security policy can stop confetti or sounds without anything looking broken.
      expect(blocked).toEqual([]);
    });
  });

  test("progress that didn't load can be asked for again", async ({ page }) => {
    let healthy = false;
    await solve(page, (route) =>
      healthy
        ? route.fulfill({ json: { success: true, progression } })
        : route.fulfill({ status: 503, json: { success: false } })
    );
    const rewards = page.getByRole("region", { name: "Level and medals" });
    await expect(rewards).toContainText("Your XP is saved, but it didn’t load.");
    healthy = true;
    await rewards.getByRole("button", { name: "Try again" }).click();
    await expect(rewards).toContainText("Level 18");
  });
});
