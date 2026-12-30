import { expect, test } from "@playwright/test";
import { live } from "./live";
import { signIn } from "./sign-in";

/**
 * Studio UGC + Eve review surface contracts.
 * No invent spend and no authenticated Mongo writes — proves public pages and
 * auth gates stay wired for Studio, community, creators, and Eve review APIs.
 */
test.describe("Studio UGC public surfaces", () => {
  test("studio page loads guest CTA with brand-first Studio signal", async ({ page }) => {
    await page.goto("/studio");
    await expect(page.getByText("Studio", { exact: true }).first()).toBeVisible();
    await expect(
      page.getByRole("link", { name: /create a free account|log in to open studio/i })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /browse player puzzles/i })).toBeVisible();
  });

  test("community index loads", async ({ page }) => {
    await page.goto("/community");
    await expect(page.getByRole("heading", { name: /player puzzles/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      page.getByRole("link", { name: /open studio|make a puzzle/i }).first()
    ).toBeVisible();
  });

  test("the Studio key clears the phone tabs and presses without motion when requested", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/studio");
    await live(page);
    const key = page.getByRole("link", { name: /log in to open studio|create a free account/i });
    const bottomKey = page.getByRole("link", { name: /browse player puzzles/i });
    await expect(bottomKey).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const tabs = await page.getByRole("navigation", { name: "Game menu" }).boundingBox();
    const bottom = await bottomKey.boundingBox();
    expect(bottom!.y + bottom!.height).toBeLessThanOrEqual(tabs!.y);
    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      await page.emulateMedia({ reducedMotion });
      await key.hover();
      await expect(key).toHaveCSS("box-shadow", /0px 3px 0px/);
      await page.mouse.down();
      try {
        await expect(key).toHaveCSS("box-shadow", "none");
        if (reducedMotion === "reduce") {
          await expect(key).toHaveCSS("transform", "none");
        } else {
          await expect(key).not.toHaveCSS("transform", "none");
        }
      } finally {
        await page.mouse.move(2, 2);
        await page.mouse.up();
      }
    }
  });

  test("studio is linked from the site chrome", async ({ page }) => {
    await page.goto("/");
    const studio = page.getByRole("link", { name: /^studio$/i }).first();
    await expect(studio).toBeVisible({ timeout: 15_000 });
    await studio.click();
    await expect(page).toHaveURL(/\/studio/);
  });
});

test.describe("Playing a community puzzle", () => {
  test("says so when it is solved, and closes the board", async ({ context, page }) => {
    await signIn(context);
    const puzzle = {
      id: "submission-1",
      puzzleId: "puzzle-1",
      slug: "sun-flower",
      title: "In the garden",
      username: "maker",
      status: "approved",
      rebusPuzzle: "SUN FLOWER",
      visual: {
        styleId: "ink-pictogram-v1",
        mode: "composed",
        layout: "row",
        layers: [
          { kind: "text", content: "SUN" },
          { kind: "text", content: "FLOWER" },
        ],
        unicodeFallback: "SUN FLOWER",
      },
      hints: ["It grows"],
      techniqueId: "simple_compound",
    };
    await page.route("**/_serverFn/**", (route) =>
      route.fulfill({
        json: { result: { puzzles: [puzzle], submission: puzzle }, context: {} },
      })
    );
    const guesses: { hintsUsed: number }[] = [];
    await page.route("**/api/puzzles/guess", async (route) => {
      const body = route.request().postDataJSON() as { guess: string; hintsUsed: number };
      guesses.push(body);
      const correct = body.guess === "sunflower";
      await route.fulfill({
        json: {
          success: true,
          correct,
          gameOver: correct,
          attemptsLeft: correct ? 0 : 2,
          ...(correct ? { answer: "sunflower", explanation: "Sun plus flower." } : {}),
        },
      });
    });

    // Moving inside the app asks for page data over the route mocked above.
    await page.goto("/terms");
    await live(page);
    await page.getByRole("link", { name: "Community", exact: true }).first().click();
    await page.getByRole("link", { name: /In the garden/ }).click();

    const answer = page.getByRole("textbox", { name: "Your answer" });
    await answer.fill("tulip");
    await answer.press("Control+Enter");
    await expect(page.getByText("Not quite")).toBeVisible();
    await expect(page.getByText("2 attempts left")).toBeVisible();

    await page.getByRole("button", { name: /^Hint/ }).click();
    await answer.fill("sunflower");
    await answer.press("Control+Enter");
    await expect(page.getByText("You got it! Sun plus flower.")).toBeVisible();
    await expect(answer).toBeDisabled();
    await expect(page.getByRole("button", { name: "Guess" })).toBeDisabled();
    await expect(page.getByText(/attempts? left/)).toHaveCount(0);
    expect(guesses.map(({ hintsUsed }) => hintsUsed)).toEqual([0, 1]);
  });
});

test.describe("Studio API auth contracts", () => {
  test("catalog rejects anonymous access", async ({ request }) => {
    const response = await request.get("/api/studio/catalog");
    expect([401, 403]).toContain(response.status());
  });

  test("submissions list rejects anonymous access", async ({ request }) => {
    const response = await request.get("/api/studio/submissions");
    expect([401, 403]).toContain(response.status());
  });

  test("submissions save rejects anonymous access", async ({ request }) => {
    const response = await request.post("/api/studio/submissions", {
      data: {
        answer: "sunflower",
        explanation: "Sun plus flower reads as sunflower for the compound board.",
        hints: ["compound", "garden", "yellow"],
        techniqueId: "simple_compound",
        difficulty: 4,
        layers: [{ kind: "text", content: "SUN", emphasis: "normal" }],
        submit: false,
      },
    });
    expect([401, 403]).toContain(response.status());
  });

  test("Eve review rejects anonymous access", async ({ request }) => {
    const response = await request.post("/api/studio/review", {
      data: {
        answer: "sunflower",
        explanation: "Sun plus flower reads as sunflower for the compound board.",
        hints: ["compound", "garden", "yellow"],
        techniqueId: "simple_compound",
        difficulty: 4,
        layers: [{ kind: "text", content: "SUN", emphasis: "normal" }],
        sync: true,
      },
    });
    expect([401, 403]).toContain(response.status());
  });

  test("Eve review rejects empty anonymous payloads", async ({ request }) => {
    const response = await request.post("/api/studio/review", {
      data: { sync: true },
    });
    expect([400, 401, 403]).toContain(response.status());
  });

  test("studio AI generate rejects anonymous access", async ({ request }) => {
    const response = await request.post("/api/studio/generate", {
      data: { concept: "rusty key" },
    });
    expect([401, 403]).toContain(response.status());
  });

  test("creator API returns structured empty/not-found for unknown handles", async ({
    request,
  }) => {
    const response = await request.get("/api/creators/this-user-should-not-exist-zz9");
    expect([404, 200]).toContain(response.status());
    if (response.status() === 200) {
      const body = (await response.json()) as { puzzles?: unknown[] };
      expect(Array.isArray(body.puzzles)).toBe(true);
      expect(body.puzzles?.length ?? 0).toBe(0);
    }
  });
});

test.describe("Community / creator hard edges", () => {
  test("unknown community puzzle uses not-found metadata title", async ({ page }) => {
    await page.goto("/community/puzzles/does-not-exist-slug-zz9");
    await expect(page).toHaveTitle(/community puzzle|not found/i);
  });

  test("unknown creator profile uses not-found metadata title", async ({ page }) => {
    await page.goto("/u/this-user-should-not-exist-zz9");
    await expect(page).toHaveTitle(/creator not found|not found/i);
  });
});
