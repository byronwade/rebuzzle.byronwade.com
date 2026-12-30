import { expect, type Page, type Route, test } from "@playwright/test";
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
    await expect(page.getByRole("main").getByText("Studio", { exact: true })).toBeVisible();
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

  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test(`the Studio key clears the phone tabs and presses with motion set to ${reducedMotion}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ reducedMotion });
      await page.goto("/studio");
      await live(page);
      const key = page.getByRole("link", { name: /log in to open studio|create a free account/i });
      const bottomKey = page.getByRole("link", { name: /browse player puzzles/i });
      await expect(bottomKey).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const tabs = await page.getByRole("navigation", { name: "Game menu" }).boundingBox();
      const bottom = await bottomKey.boundingBox();
      expect(bottom!.y + bottom!.height).toBeLessThanOrEqual(tabs!.y);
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
      await expect(key).toHaveCSS("box-shadow", /0px 3px 0px/);
    });
  }

  test("Studio is reachable from the Community tab on phones", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await live(page);
    const menu = page.getByRole("navigation", { name: "Game menu" });
    await menu.getByRole("link", { name: "Community", exact: true }).click();
    await page.getByRole("link", { name: /open studio|make a puzzle/i }).click();
    await expect(page).toHaveURL(/\/studio/);
  });

  test("Studio is linked from the desktop navigation", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/");
    const studio = page.getByRole("link", { name: /^studio$/i }).first();
    await expect(studio).toBeVisible({ timeout: 15_000 });
    await studio.click();
    await expect(page).toHaveURL(/\/studio/);
  });
});

test.describe("Playing a community puzzle", () => {
  test.use({ hasTouch: true });

  async function openBoard(page: Page, baseURL: string | undefined, fallback = false) {
    await signIn(page.context(), baseURL);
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
        mode: fallback ? "unicode" : "composed",
        layout: "row",
        layers: fallback
          ? []
          : [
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

    // Moving inside the app asks for page data over the route mocked above.
    await page.goto("/terms");
    await live(page);
    await page.getByRole("link", { name: "Community", exact: true }).first().click();
    await page.getByRole("link", { name: /In the garden/ }).click();
  }

  test("says so when it is solved, and closes the board", async ({ page, baseURL }) => {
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

    await openBoard(page, baseURL);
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

  test("the raised Guess key keeps focus and a newer draft while checking a player board", async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openBoard(page, baseURL, true);
    const clue = page.getByText("SUN FLOWER", { exact: true }).first();
    await expect(clue).toBeVisible();
    for (const dark of [false, true]) {
      await page.evaluate(
        (enabled) => document.documentElement.classList.toggle("dark", enabled),
        dark
      );
      const ink = await page.locator("body").evaluate((body) => getComputedStyle(body).color);
      await expect(clue).toHaveCSS("color", ink);
    }

    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(async () => {
      document.documentElement.dataset.skin = "8bit";
      await document.fonts.ready;
    });
    const answer = page.getByRole("textbox", { name: "Your answer" });
    const key = page.getByRole("button", { name: "Guess" });
    await expect(answer).toHaveCSS("font-size", "16px");
    for (const target of [answer, key, page.getByRole("button", { name: /^Hint/ })]) {
      const box = await target.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    }

    let pending!: Route;
    const guesses: string[] = [];
    await page.route("**/api/puzzles/guess", (route) => {
      guesses.push(route.request().postDataJSON().guess);
      pending = route;
    });
    await answer.fill("daisy");
    await expect(key).toHaveCSS("box-shadow", /0px 3px 0px/);
    await key.tap();
    await expect.poll(() => guesses.length).toBe(1);
    try {
      await expect(key).toBeDisabled();
      await expect(key).toHaveAttribute("aria-busy", "true");
      await expect(key).toHaveText("Guess");
      await expect(answer).toBeFocused();
      await expect(answer).toBeEditable();
      await answer.fill("rose");
      await answer.press("Enter");
    } finally {
      await pending.fulfill({ json: { correct: false, gameOver: false, attemptsLeft: 2 } });
    }
    await expect(page.getByText("2 attempts left")).toBeVisible();
    await expect(answer).toHaveValue("rose");
    await expect(answer).toBeFocused();
    expect(guesses).toEqual(["daisy"]);
  });
});

test.describe("Studio draft ownership", () => {
  function board(id: string, title: string, answer: string) {
    return {
      id,
      slug: id,
      status: "draft",
      title,
      answer,
      explanation: "The visual order tells you how to read this clue.",
      techniqueId: "simple_compound",
      difficulty: 5,
      visual: { layout: "free", layers: [{ kind: "text", content: answer.toUpperCase() }] },
    };
  }

  const first = board("a", "First clue", "east");
  const second = board("b", "Second clue", "west");

  async function openStudio(page: Page, baseURL?: string) {
    await signIn(page.context(), baseURL);
    let pending!: Route;
    const writes: { id?: string; answer: string; layers: { content: string }[] }[] = [];
    await page.route("**/api/studio/**", async (route) => {
      const request = route.request();
      if (request.url().endsWith("/catalog")) {
        return route.fulfill({ json: { pictograms: [], techniques: [] } });
      }
      if (request.method() === "GET") {
        return route.fulfill({ json: { submissions: [first, second] } });
      }
      writes.push(request.postDataJSON());
      if (writes.length === 1) {
        pending = route;
        return;
      }
      const body = request.postDataJSON();
      const saved = board(body.id, body.title, body.answer);
      return route.fulfill({
        json: { submission: { ...saved, visual: { ...saved.visual, layers: body.layers } } },
      });
    });
    await page.goto("/studio");
    await live(page);
    const publish = page.getByRole("button", { name: /3 · Publish/ });
    await page.getByRole("button", { name: /Big deal/i }).click();
    await publish.click();
    return {
      publish,
      save: page.getByRole("button", { name: "Save draft", exact: true }),
      writes,
      pending: () => pending,
    };
  }

  test("a slow library load cannot hide a board saved while it was pending", async ({
    page,
    baseURL,
  }) => {
    await signIn(page.context(), baseURL);
    const reads: Route[] = [];
    await page.route("**/api/studio/**", async (route) => {
      if (route.request().url().endsWith("/catalog")) {
        return route.fulfill({ json: { pictograms: [], techniques: [] } });
      }
      if (route.request().method() === "GET") {
        reads.push(route);
        return;
      }
      return route.fulfill({ json: { submission: board("new", "My latest clue", "deal") } });
    });
    await page.goto("/studio");
    await live(page);
    await expect.poll(() => reads.length).toBe(1);
    await page.getByRole("button", { name: /Big deal/i }).click();
    await page.getByRole("button", { name: /3 · Publish/ }).click();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    const saved = page.getByRole("button", { name: /My latest clue/ });
    await expect(saved).toBeVisible();
    await reads[0].fulfill({ json: { submissions: [first] } });
    await expect(page.getByRole("button", { name: /First clue/ })).toBeVisible();
    await expect(saved).toBeVisible();
    expect(reads).toHaveLength(1);
  });

  for (const action of ["save", "review", "reopen"] as const) {
    const name = action === "reopen"
      ? "reopening a board ignores a late error from its previous save"
      : `a late ${action} reply stays with the original board`;
    test(name, async ({ page, baseURL }) => {
      const { publish, save, writes, pending } = await openStudio(page, baseURL);
      const openFirst = page.getByRole("button", { name: /First clue/ });
      await openFirst.click();
      await publish.click();
      const check = page.getByRole("button", { name: "Run the check" });
      await (action === "review" ? check : save).click();
      await expect.poll(() => writes.length).toBe(1);
      expect(writes[0]).toMatchObject({ id: "a", answer: "east" });
      await page.getByRole("button", { name: /Second clue/ }).click();
      await publish.click();
      if (action === "reopen") {
        await openFirst.click();
        await publish.click();
        await pending().fulfill({ status: 409, json: { error: "Old save rejected" } });
      } else if (action === "review") {
        await pending().fulfill({
          contentType: "application/x-ndjson",
          body: JSON.stringify({ type: "persisted", submissionId: "a" }) + "\n",
        });
      } else {
        await pending().fulfill({ json: { submission: first } });
      }
      await expect(save).toBeEnabled();
      await expect(page.getByText("Old save rejected")).toHaveCount(0);
      await save.click();
      await expect.poll(() => writes.length).toBe(2);
      const next = action === "reopen" ? first : second;
      expect(writes[1]).toMatchObject({
        id: next.id,
        answer: next.answer,
        layers: [{ content: next.answer.toUpperCase() }],
      });
      await expect(page.getByText(/^Draft saved\./)).toBeVisible();
    });
  }

  test("a slow first save keeps newer artwork and assigns the new draft ID", async ({
    page,
    baseURL,
  }) => {
    const { publish, save, writes, pending } = await openStudio(page, baseURL);
    await save.click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0].id).toBeUndefined();
    await page.getByRole("button", { name: /1 · Board/ }).click();
    await page.getByRole("textbox", { name: "Text", exact: true }).fill("BARGAIN");
    await publish.click();
    await pending().fulfill({ json: { submission: board("new", "A deal", "deal") } });
    await expect(save).toBeEnabled();
    await save.click();
    await expect.poll(() => writes.length).toBe(2);
    expect(writes[1]).toMatchObject({ id: "new", layers: [{ content: "BARGAIN" }] });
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
