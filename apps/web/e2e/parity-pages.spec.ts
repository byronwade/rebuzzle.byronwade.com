import { expect, type Locator, test } from "@playwright/test";
import { live } from "./live";

test.describe("Web & iOS parity surfaces", () => {
  test("desktop menu keys, guest actions and email reminders line up", async ({ page }) => {
    const frame = async (target: Locator) => {
      await expect(target).toBeVisible();
      return target.evaluate((element) => {
        const { y, width, height } = element.getBoundingClientRect();
        return { y, width, height };
      });
    };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/journey");
    await live(page);
    const rail = page.getByRole("complementary", { name: "Game menu" });
    const bell = await frame(rail.getByRole("button", { name: /Notifications/i }));
    const heart = await frame(rail.getByRole("link", { name: "Support the developer" }));
    expect.soft(heart).toEqual(bell);
    expect.soft(heart.width).toBeGreaterThanOrEqual(44);

    const start = page.getByRole("region", { name: "Your medals start with today’s puzzle." });
    const play = await frame(start.getByRole("link", { name: "Play today’s puzzle" }));
    const login = await frame(start.getByRole("link", { name: "Log in" }));
    expect.soft(login).toMatchObject({ y: play.y, height: play.height });

    await page.goto("/you");
    const email = await frame(page.getByRole("textbox", { name: "Email address" }));
    const submit = await frame(page.getByRole("button", { name: "Email me", exact: true }));
    expect.soft(submit).toMatchObject({ y: email.y, height: email.height });
    expect.soft(submit.height).toBeGreaterThanOrEqual(44);
  });

  test("phone navigation exposes Play · Journey · Community · Leaders · You and in-game Study & Thought controls", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?test=extended-daily");
    await live(page);

    const nav = page.locator(".tab-bar");
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link")).toHaveText([
      "Play",
      "Journey",
      "Community",
      "Leaders",
      "You",
    ]);

    // Study puzzle zoom modal
    await page.getByTestId("studyPuzzle").click();
    await expect(
      page.getByText(
        "Take a closer look at every clue element without leaving your current draft."
      )
    ).toBeVisible();
    await page.keyboard.press("Escape");

    // Private daily thought scratchpad
    await page.getByTestId("saveDailyThought").click();
    const editor = page.getByTestId("dailyThoughtEditor");
    await expect(editor).toBeVisible();
    await editor.fill("Testing my private angle");
    await page.getByRole("button", { name: "Done" }).click();

    // Reopen to confirm device-local persistence
    await page.getByTestId("saveDailyThought").click();
    await expect(page.getByTestId("dailyThoughtEditor")).toHaveValue("Testing my private angle");
    await page.getByRole("button", { name: "Done" }).click();
  });

  test("Journey, Archive, Journal, and You parity pages load cleanly and preserve spoiler guards", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    // Seed one local journal entry to test spoiler-guarded study & note keeping
    await page.addInitScript(() => {
      const sample = [
        {
          puzzleId: "parity-seed-1",
          puzzleDate: "2026-12-28",
          puzzleType: "rebus",
          clue: "HEAD / HEELS",
          answer: "Head over heels",
          explanation: "The word HEAD sits directly above HEELS.",
          won: true,
          attempts: 2,
          hintsUsed: 0,
          hints: ["Look at the vertical position of the two words."],
          note: "",
          noteRevision: 0,
        },
      ];
      window.localStorage.setItem("rebuzzle:journal:guest", JSON.stringify(sample));
    });

    await page.goto("/journey");
    await live(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Journey.");
    await expect(page.getByTestId("dailyStreakCard")).toBeVisible();
    await expect(page.getByTestId("weeklyTrailCard")).toBeVisible();
    await expect(page.getByTestId("journeyGuessDistribution")).toBeVisible();
    await expect(page.getByTestId("openJournal")).toBeVisible();
    await expect(page.getByTestId("openArchive")).toBeVisible();

    // Navigate to Journal and verify spoiler-guarded study flow
    await page.getByTestId("openJournal").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Journal.");
    await expect(page.getByTestId("exportJournalButton")).toBeVisible();
    await page.getByTestId("journalEntry").first().click();

    // Spoiler guard: answer must not be visible before explicit reveal
    await expect(page.getByTestId("journalStudyAnswer")).toHaveCount(0);
    await page.getByTestId("revealJournalHint").click();
    await expect(page.getByTestId("journalStudyHint.1")).toContainText("vertical position");

    await page.getByTestId("revealJournalAnswer").click();
    await expect(page.getByTestId("journalStudyAnswer")).toHaveText("Head over heels");
    await page.getByTestId("journalNote").fill("Spotted HEAD above HEELS right away.");
    await page.getByRole("button", { name: "Back to journal" }).click();
    await expect(page.getByTestId("journalEntry").first()).toContainText("Note saved");

    // Navigate to Archive
    await page.goto("/archive");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Take another look.");
    await expect(page.getByText("One free sample")).toBeVisible();
    await expect(page.getByTestId("archivePlusUpsell")).toBeVisible();

    // Navigate to You
    await page.goto("/you");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("You.");
    await expect(page.getByTestId("youPlusCard")).toBeVisible();
    await expect(page.getByRole("link", { name: /Puzzle archive/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Rebuzzle Studio/ })).toBeVisible();
  });
});
