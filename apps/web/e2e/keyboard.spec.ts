import { expect, type Locator, type Page, type Route, test } from "@playwright/test";
import { startDaily, waitForDaily } from "./daily-fixture";
import { live } from "./live";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

// The request must still be pending when the player starts the next action.
function pauseRequest() {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { pending, release };
}

test("a guest can type on the server-rendered board before the game scripts arrive", async ({
  page,
}) => {
  const scripts = pauseRequest();
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() === "script") await scripts.pending;
    await route.continue();
  });
  const field = page.getByRole("textbox", { name: "Your answer" });
  const draft = "two words\nbefore load";
  try {
    await page.goto("/?test=extended-daily&player=guest&clue=letters", { waitUntil: "commit" });
    await field.fill(draft);
    await field.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(4, 9));
    await expect(field).toBeFocused();
    await expect(page.locator(".game-vv-shell")).not.toHaveAttribute("style", /--vv-height:/);
  } finally {
    scripts.release();
  }
  await waitForDaily(page);
  await expect(field).toHaveValue(draft);
  await expect(field).toBeFocused();
  expect(
    await field.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd])
  ).toEqual([4, 9]);
  await expect(page.getByRole("button", { name: "Submit answer" })).toBeEnabled();
});

function wrongGuess(route: Route, line: string) {
  return route.fulfill({
    json: {
      success: true,
      correct: false,
      gameOver: false,
      attemptsLeft: 2,
      attemptNumber: 1,
      phase: "scored",
      playMode: "extended",
      similarity: 18,
      reaction: { tier: "cold", line },
    },
  });
}

for (const condition of ["blocked", "full"] as const) {
  test(`a player can mute and submit a guess when storage is ${condition}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript((mode) => {
      if (mode === "blocked") {
        Object.defineProperty(window, "localStorage", {
          configurable: true,
          get() {
            throw new DOMException("Storage blocked", "SecurityError");
          },
        });
      } else {
        Storage.prototype.setItem = () => {
          throw new DOMException("Storage full", "QuotaExceededError");
        };
      }
    }, condition);
    await startDaily(page, { letters: true });
    const field = page.getByRole("textbox", { name: "Your answer" });
    const sound = page.getByRole("button", { name: "Sound effects" });
    await field.fill("first");
    await sound.tap();
    await expect(sound).toHaveAttribute("aria-pressed", "false");
    await expect(field).toHaveValue("first");
    await page.route("**/api/puzzles/guess", (route) => wrongGuess(route, "Look at the gaps."));
    await page.getByRole("button", { name: "Submit answer" }).tap();
    await expect(page.getByText("Look at the gaps.")).toBeVisible();
    await field.fill("second");
    await expect(field).toHaveValue("second");
    await expect(sound).toHaveAttribute("aria-pressed", "false");
    expect(errors).toEqual([]);
  });
}

// Desktop browser engines do not show an OS keyboard. Exercise both ways a mobile
// keyboard changes the viewport, including a visual viewport that pans upward.
async function visualBand(page: Page, height: number, offsetTop = 0, scale = 1) {
  await page.evaluate(
    ({ height, offsetTop, scale }) => {
      const vv = window.visualViewport!;
      for (const [key, value] of Object.entries({ height, offsetTop, scale })) {
        Object.defineProperty(vv, key, { value, configurable: true });
      }
      vv.dispatchEvent(new Event("resize"));
      vv.dispatchEvent(new Event("scroll"));
    },
    { height, offsetTop, scale }
  );
  await settle(page);
}

async function settle(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      })
  );
}

async function box(field: Locator) {
  return field.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, height: rect.height };
  });
}

test("the clue and the raised keys fit on small phones, with or without a keyboard", async ({
  page,
}) => {
  await startDaily(page, { letters: true });
  await page.evaluate(() => document.fonts.ready);
  const field = page.getByRole("textbox", { name: "Your answer" });
  const stage = page.locator(".puzzle-stage");
  for (const width of [390, 320]) {
    const height = width === 390 ? 844 : 568;
    await page.setViewportSize({ width, height });
    await visualBand(page, height);
    const controls = page.getByRole("button", { name: "Show game instructions and information" });
    const key = await controls.evaluate((node) => {
      const face = getComputedStyle(node, "::before");
      const rect = node.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        radius: parseFloat(face.borderRadius),
        edge: face.boxShadow,
        right: rect.right,
      };
    });
    expect(key.width).toBeGreaterThanOrEqual(44);
    expect(key.height).toBeGreaterThanOrEqual(44);
    expect(key.right).toBeLessThanOrEqual(width);
    expect(key.radius).toBeGreaterThan(0);
    expect(key.radius).toBeLessThan(key.height / 2);
    expect(key.edge).not.toBe("none");
    const active = page.locator('.tab-bar [aria-current="page"]');
    await expect(active).toBeVisible();
    expect(await active.evaluate((node) => getComputedStyle(node).boxShadow)).not.toBe("none");
    for (const small of [false, true]) {
      if (small) {
        await field.tap();
        await field.fill("a guess");
        await visualBand(page, Math.max(304, height - 310));
      }
      const bounds = await stage.evaluate((node) => {
        const box = node.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(node.querySelector(".puzzle-visual-lg, .puzzle-text-layer")!);
        const clue = range.getBoundingClientRect();
        const tools = document.querySelector(".puzzle-stage-tools")?.getBoundingClientRect();
        return {
          start: clue.left - box.left,
          end: box.right - clue.right,
          width: clue.width,
          clearance: tools?.height ? clue.top - tools.bottom : null,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      });
      expect(bounds.overflow).toBeLessThanOrEqual(0);
      expect(bounds.start).toBeGreaterThanOrEqual(0);
      expect(bounds.end).toBeGreaterThanOrEqual(0);
      expect(bounds.width).toBeGreaterThan(80);
      if (bounds.clearance !== null) expect(bounds.clearance).toBeGreaterThanOrEqual(0);
      if (small) {
        expect((await box(page.locator(".answer-bar"))).bottom).toBeLessThanOrEqual(
          Math.max(304, height - 310)
        );
        await expect(field).toHaveValue("a guess");
        await field.blur();
        await visualBand(page, height);
      }
    }
  }
});

test("a tall daily clue keeps Hard and Hint clear of the header on a short phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await startDaily(page, { stack: true });
  await expect(page.locator(".puzzle-text-layer")).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  await settle(page);
  const top = (await box(page.locator("header.play-chrome"))).bottom;
  const hint = page.locator(".daily-hints");
  for (const control of [page.locator(".daily-difficulty > span"), hint]) {
    expect((await box(control)).top).toBeGreaterThanOrEqual(top);
  }
  const lastRow = page.locator(".puzzle-text-layer").last();
  expect((await box(lastRow)).height).toBeGreaterThanOrEqual(16);
  expect((await box(page.locator(".daily-turns"))).bottom).toBeLessThanOrEqual(
    (await box(page.locator(".input-area"))).top
  );
  await hint.tap();
  await expect(page.getByRole("button", { name: /^Reveal hint 1/ })).toBeVisible();
});

test("difficulty and hints stay matched as the hint count changes", async ({ page }) => {
  await startDaily(page, { letters: true });
  const hint = page.locator(".daily-hints");
  const measure = async (width: number) => {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await settle(page);
    const pair = await page.locator(".daily-heading").evaluate((row) => {
      const badge = row.querySelector(".daily-difficulty > span")!;
      const button = row.querySelector(".daily-hints")!;
      const title = row.querySelector(".daily-title")!;
      const date = document.createRange();
      date.selectNodeContents(title.querySelector(".daily-date")!);
      const a = badge.getBoundingClientRect();
      const b = button.getBoundingClientRect();
      const clue = document.createRange();
      clue.selectNodeContents(document.querySelector(".puzzle-stage-content .puzzle-visual-lg")!);
      return {
        sizes: [a, b].map(({ y, width, height }) => ({ y, width, height })),
        radii: [badge, button].map((el) => getComputedStyle(el).borderRadius),
        lines: new Set(Array.from(clue.getClientRects(), (rect) => rect.top)).size,
        gap: b.left - a.right,
        dateGap: a.left - date.getBoundingClientRect().right,
        sameRow: a.top < title.getBoundingClientRect().bottom,
        fits:
          [badge, button].every((el) => el.scrollWidth <= el.clientWidth) &&
          b.right <= row.getBoundingClientRect().right,
      };
    });
    expect(pair.sizes[0], `at ${width}px`).toEqual(pair.sizes[1]);
    expect(pair.sizes[0].height).toBeGreaterThanOrEqual(44);
    expect(pair.radii[0]).toBe(pair.radii[1]);
    expect(pair.gap).toBeGreaterThanOrEqual(6);
    expect(pair.dateGap).toBeGreaterThanOrEqual(4);
    expect(pair.sameRow && pair.fits).toBe(true);
    expect(pair.lines, "The spatial lettering must stay together on a tall phone").toBe(1);
    return pair.sizes;
  };

  await expect(hint).toHaveAccessibleName("Hint · 2");
  const widths = [320, 371, 390, 430, 431, 768, 1440];
  const initial = [];
  for (const width of widths) initial.push(await measure(width));
  await hint.click();
  for (const index of [1, 2]) {
    await page.getByRole("button", { name: new RegExp(`^Reveal hint ${index}`) }).click();
  }
  await page.keyboard.press("Escape");
  await expect(hint).toHaveAccessibleName("Review hints");
  for (const [i, width] of widths.entries()) expect(await measure(width)).toEqual(initial[i]);
  await page.evaluate(() => {
    document.documentElement.dataset.skin = "8bit";
  });
  for (const width of [320, 390, 431]) await measure(width);

  await hint.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Review your hints for free");
  await hint.click();
  const review = page.getByRole("dialog", { name: "Your hints" });
  await expect(review).toContainText("You can reread these hints for free.");
  await expect(review).not.toContainText("points");
  await expect(review.getByRole("button", { name: /^Reveal hint/ })).toHaveCount(0);
});

test("the pixel theme keeps touch targets and the date clear of the difficulty", async ({
  page,
}) => {
  await startDaily(page, { letters: true });
  await page.evaluate(async () => {
    document.documentElement.dataset.skin = "8bit";
    await document.fonts.ready;
  });
  for (const width of [375, 320, 430]) {
    await page.setViewportSize({ width, height: 667 });
    await settle(page);
    const sizes = await page.evaluate(() => {
      const date = document.createRange();
      date.selectNodeContents(document.querySelector(".daily-date")!);
      const badge = document.querySelector(".daily-difficulty")!.getBoundingClientRect();
      const keys = Array.from(
        document.querySelectorAll(
          "header.play-chrome :is(a,button), .puzzle-stage-tool, .answer-send, .tab-bar-item, .daily-hints"
        )
      );
      return {
        end: date.getBoundingClientRect().right,
        start: badge.left,
        overflow: document.documentElement.scrollWidth - innerWidth,
        small: keys
          .filter((key) => {
            const rect = key.getBoundingClientRect();
            return (
              rect.width &&
              (rect.width < 44 || rect.height < 44 || rect.left < 0 || rect.right > innerWidth)
            );
          })
          .map((key) => key.className),
        input: parseFloat(getComputedStyle(document.querySelector("textarea")!).fontSize),
      };
    });
    expect(sizes.overflow).toBeLessThanOrEqual(0);
    expect(sizes.end).toBeLessThanOrEqual(sizes.start);
    expect(sizes.small).toEqual([]);
    expect(sizes.input).toBeGreaterThanOrEqual(16);
  }
});

test("the account menu opens on the first keystroke and returns focus to the same key", async ({
  page,
}) => {
  await startDaily(page);
  const trigger = page.getByRole("button", { name: "Account menu", exact: true });
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.tap();
  await expect(menu).toBeVisible();
});

test("a first tap opens the account menu on a new visit", async ({ page }) => {
  await startDaily(page, { anonymous: true });
  await page.getByRole("button", { name: /account menu/i }).tap();
  await expect(page.getByRole("menu")).toBeVisible();
});

test("the whole answer row tracks a resizing layout without bouncing or losing the draft", async ({
  page,
}, info) => {
  await startDaily(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  const row = page.locator(".answer-bar");
  await field.fill("sun");
  await page.evaluate(() => document.fonts.ready);
  const initial = await box(row);
  const frames = [];
  for (const height of [812, 770, 718, 660, 615, 550, 498, 460]) {
    await page.setViewportSize({ width: 390, height });
    await settle(page);
    const actual = await box(row);
    frames.push({ viewport: height, ...actual });
    expect(actual.bottom).toBeLessThanOrEqual(height - 5);
    expect(actual.height).toBeCloseTo(initial.height, 0);
  }
  await info.attach("answer positions", {
    body: JSON.stringify(frames),
    contentType: "application/json",
  });
  await expect(page.getByRole("navigation", { name: "Game menu" })).toBeHidden();
  await expect(page.locator(".puzzle-stage-content")).toBeInViewport({ ratio: 0.95 });
  expect(frames.at(-1)!.bottom).toBeGreaterThanOrEqual(460 - 24);
  for (let i = 1; i < frames.length; i++) {
    const current = frames[i]!;
    const before = frames[i - 1]!;
    expect(current.bottom).toBeLessThanOrEqual(before.bottom + 1);
    expect(before.bottom - current.bottom).toBeLessThanOrEqual(
      before.viewport - current.viewport + 3
    );
  }
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("sun");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("navigation", { name: "Game menu" })).toBeVisible();
  await expect.poll(async () => Math.abs((await box(row)).bottom - initial.bottom)).toBeLessThan(2);
});

test("a panning keyboard keeps multiline answers and Check inside the visible band", async ({
  page,
}) => {
  await startDaily(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  await field.fill("one\ntwo\nthree\nfour\nfive\nsix");
  for (const [height, top] of [
    [478, 0],
    [390, 110],
    [260, 215],
    [312, 0],
  ] as const) {
    await visualBand(page, height, top);
    const row = await box(page.locator(".answer-bar"));
    expect(row.top).toBeGreaterThanOrEqual(top);
    expect(row.bottom).toBeLessThanOrEqual(top + height - 5);
    expect(row.bottom).toBeGreaterThanOrEqual(top + height - 24);
    const clue = page.locator(".puzzle-stage-content");
    await expect(clue).toBeInViewport();
    expect((await box(clue)).top).toBeLessThan(row.top);
    await expect(page.getByRole("button", { name: "Submit answer" })).toBeInViewport();
    await expect(field).toBeFocused();
  }
  await visualBand(page, 844);
  await expect(page.getByRole("navigation", { name: "Game menu" })).toBeVisible();
});

test("the next guess can be typed while a reply is pending, without resubmitting", async ({
  page,
}) => {
  await startDaily(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  const check = page.getByRole("button", { name: "Submit answer" });
  const { pending, release } = pauseRequest();
  const submitted: string[] = [];
  await page.route("**/api/puzzles/guess", async (route) => {
    submitted.push(route.request().postDataJSON().guess);
    await pending;
    await wrongGuess(route, "Look at the shapes.");
  });
  await field.fill("first");
  await visualBand(page, 480);
  try {
    // WebKit synthesizes the click after touchend. Mouse-only clicks cannot
    // catch the case where the focused field consumes the tap.
    await check.tap();
    await expect(check).toHaveAttribute("aria-busy", "true");
    expect(await field.isEditable()).toBe(true);
    await expect(field).toBeFocused();
    await field.fill("second");
    await field.press("Control+Enter");
    await expect(check).toBeDisabled();
  } finally {
    release();
  }
  await expect(check).toHaveAttribute("aria-busy", "false");
  await expect(page.getByText(/Look at the shapes/)).toBeInViewport();
  await expect(field).toHaveValue("second");
  await expect(field).toBeFocused();
  expect(submitted).toEqual(["first"]);
});

test("retyping the submitted text starts a fresh draft while the reply is pending", async ({
  page,
}) => {
  await startDaily(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  const check = page.getByRole("button", { name: "Submit answer" });
  const reply = pauseRequest();
  await page.route("**/api/puzzles/guess", async (route) => {
    await reply.pending;
    await wrongGuess(route, "Try looking at the gaps.");
  });
  await field.fill("two");
  try {
    await field.press("Control+Enter");
    await expect(check).toHaveAttribute("aria-busy", "true");
    await field.fill("two more");
    await field.fill("two");
  } finally {
    reply.release();
  }
  await expect(check).toHaveAttribute("aria-busy", "false");
  await expect(page.getByText("Try looking at the gaps.")).toBeVisible();
  await expect(field).toHaveValue("two");
  await expect(field).toBeFocused();
});

test("closing a thought returns focus unless the player has already moved to the answer", async ({
  page,
}) => {
  await startDaily(page, { anonymous: true });
  const open = page.getByRole("button", { name: "Save a thought" });
  const editor = page.getByRole("textbox", { name: "Private puzzle thought" });
  const done = page.getByRole("button", { name: "Done", exact: true });
  const answer = page.getByRole("textbox", { name: "Your answer" });

  await open.click();
  await editor.fill("Try reading it twice.");
  await done.click();
  await expect(open).toBeFocused();

  await open.click();
  // Move to the field at the first opportunity, before the dialog's deferred focus return.
  await editor.evaluate((thought) => {
    const field = document.querySelector<HTMLTextAreaElement>(".answer-bar textarea");
    if (!field) throw new Error("Missing answer field");
    const observer = new MutationObserver(() => {
      if (thought.isConnected) return;
      observer.disconnect();
      field.focus({ preventScroll: true });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  await done.click();
  await expect(editor).toBeHidden();
  await settle(page);
  await expect(answer).toBeFocused();
  await page.keyboard.type("first");
  await expect(answer).toHaveValue("first");
});

for (const isNewGuest of [true, false]) {
  test(`an anonymous thought ${isNewGuest ? "follows the first guess" : "stays out of another session"}`, async ({
    page,
  }) => {
    await startDaily(page, { anonymous: true });
    const user = { id: "guest-after-guess", username: "Player", isGuest: true };
    const thought = "What if the order matters?";
    const open = page.getByRole("button", { name: "Save a thought" });
    const editor = page.getByRole("textbox", { name: "Private puzzle thought" });
    await open.click();
    await editor.fill(thought);
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(editor).toBeHidden();
    const auth = { authenticated: true, user };
    await page.route("**/api/auth/guest/lazy", (route) =>
      route.fulfill({ json: { success: true, user, isNewGuest } })
    );
    await page.route("**/api/auth/session", (route) => route.fulfill({ json: auth }));
    await page.route("**/api/puzzles/guess", (route) => wrongGuess(route, "Check the shapes."));
    const field = page.getByRole("textbox", { name: "Your answer" });
    await field.fill("first");
    await field.press("Control+Enter");
    await expect(page.getByText(/Check the shapes/)).toBeVisible();
    await field.blur();
    await open.click();
    await expect(editor).toHaveValue(isNewGuest ? thought : "");
    const stored = await page.evaluate((id) => {
      const read = (owner: string) =>
        localStorage.getItem(`rebuzzle:daily-thought:${owner}:e2e-extended-daily`);
      return [read("guest"), read(id)];
    }, user.id);
    expect(stored).toEqual(isNewGuest ? [null, thought] : [thought, null]);
  });
}

test("a recovered guest gets previous turns without dropping the next draft", async ({ page }) => {
  await startDaily(page, { anonymous: true });
  const user = { id: "returning-guest", username: "Player", isGuest: true };
  const field = page.getByRole("textbox", { name: "Your answer" });
  const check = page.getByRole("button", { name: "Submit answer" });
  const guess = pauseRequest();
  await page.route("**/api/auth/guest/lazy", (route) =>
    route.fulfill({ json: { success: true, user, isNewGuest: false } })
  );
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({ json: { authenticated: true, user } })
  );
  const reaction = { tier: "cold", line: "Read from the other end." };
  await page.route("**/api/puzzles/guess", async (route) => {
    await guess.pending;
    await route.fulfill({
      json: {
        success: true,
        correct: false,
        gameOver: false,
        attemptNumber: 2,
        attemptsLeft: 1,
        reaction,
      },
    });
  });
  await page.route("**/api/puzzle/session?*", (route) =>
    route.fulfill({
      json: {
        success: true,
        puzzleId: "e2e-extended-daily",
        attempts: [
          {
            guess: "previous",
            correct: false,
            attemptNumber: 1,
            reaction: { tier: "warm", line: "The earlier turn." },
          },
          { guess: "second", correct: false, attemptNumber: 2, reaction },
        ],
        attemptsLeft: 1,
        gameOver: false,
        phase: "scored",
        playMode: "extended",
      },
    })
  );
  await field.fill("second");
  try {
    const pending = page.waitForRequest("**/api/puzzles/guess");
    await field.press("Control+Enter");
    await pending;
    await expect(check).toHaveAttribute("aria-busy", "true");
    await field.fill("third");
    await settle(page);
  } finally {
    guess.release();
  }
  await expect(page.getByText("The earlier turn.")).toBeVisible();
  await expect(page.getByText("Read from the other end.")).toBeVisible();
  await expect(check).toBeEnabled();
  await expect(field).toHaveValue("third");
  await expect(field).toBeFocused();
});

test("a guest's first guess keeps the keyboard while their game is created", async ({ page }) => {
  await startDaily(page, { anonymous: true });
  const field = page.getByRole("textbox", { name: "Your answer" });
  const check = page.getByRole("button", { name: "Submit answer" });
  const { pending, release } = pauseRequest();
  let created = false;
  const user = { id: "new-guest", username: "Player", isGuest: true };
  await page.route("**/api/auth/guest/lazy", async (route) => {
    await pending;
    created = true;
    await route.fulfill({ json: { success: true, user, isNewGuest: true } });
  });
  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({ json: { authenticated: created, user: created ? user : null } });
  });
  const submitted: string[] = [];
  await page.route("**/api/puzzles/guess", async (route) => {
    submitted.push(route.request().postDataJSON().guess);
    await wrongGuess(route, "Check the shapes.");
  });
  await field.fill("first");
  await visualBand(page, 465);
  try {
    await field.press("Control+Enter");
    await expect(check).toHaveAttribute("aria-busy", "true");
    await expect(field).toBeFocused();
    await expect(field).toBeEditable();
    await field.fill("second");
  } finally {
    release();
  }
  await expect(page.getByText(/Check the shapes/)).toBeInViewport();
  await expect(page.getByText("2 guesses left")).toBeVisible();
  expect(created).toBe(true);
  await expect(field).toHaveValue("second");
  await expect(field).toBeFocused();
  expect(submitted).toEqual(["first"]);
  await page.getByRole("button", { name: "Hide keyboard" }).click();
  await visualBand(page, 844);
  await expect(page.getByText("2 guesses left")).toBeVisible();
  await expect(field).toHaveValue("second");
});

test("a duplicate guest guess reconciles without dropping the keyboard or the next draft", async ({
  page,
}) => {
  await startDaily(page, { anonymous: true });
  const field = page.getByRole("textbox", { name: "Your answer" });
  const check = page.getByRole("button", { name: "Submit answer" });
  const user = { id: "guest-retry", username: "Player", isGuest: true };
  const { pending, release } = pauseRequest();
  const submitted: string[] = [];
  await page.route("**/api/auth/guest/lazy", (route) =>
    route.fulfill({ json: { success: true, user, isNewGuest: true } })
  );
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({ json: { authenticated: true, user } })
  );
  await page.route("**/api/puzzles/guess", async (route) => {
    submitted.push(route.request().postDataJSON().guess);
    await route.fulfill({ status: 409, json: { success: false, duplicateGuess: true } });
  });
  await page.route("**/api/puzzle/session?*", async (route) => {
    await pending;
    await route.fulfill({
      json: {
        success: true,
        puzzleId: "e2e-extended-daily",
        attempts: [{ guess: "first", correct: false, attemptNumber: 1 }],
        attemptsLeft: 2,
        maxAttempts: 3,
        gameOver: false,
        phase: "scored",
        playMode: "extended",
      },
    });
  });
  await field.fill("first");
  await visualBand(page, 465);
  try {
    const resync = page.waitForRequest("**/api/puzzle/session?*");
    await field.press("Control+Enter");
    await resync;
    await expect(page.getByText(/Already tried/)).toBeVisible();
    await settle(page);
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("first");
    await expect(field).toBeEditable();
    await field.fill("second");
    await expect(check).toBeDisabled();
    await field.press("Control+Enter");
  } finally {
    release();
  }
  await expect(page.getByText("2 guesses left")).toBeVisible();
  await expect(field).toHaveValue("second");
  await expect(field).toBeFocused();
  await expect(check).toBeEnabled();
  expect(submitted).toEqual(["first"]);
});

test("plain Return and IME composition cannot spend a turn", async ({ page }) => {
  await startDaily(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  let submitted = 0;
  await page.route("**/api/puzzles/guess", async (route) => {
    submitted += 1;
    await route.fulfill({ status: 503, json: { success: false, error: "Please try again." } });
  });
  await field.fill("に");
  await field.press("End");
  await field.press("Enter");
  await field.press("Shift+Enter");
  await expect(field).toHaveValue("に\n\n");
  await field.fill("に");
  await field.dispatchEvent("keydown", { key: "Enter", ctrlKey: true, isComposing: true });
  await field.dispatchEvent("keydown", { key: "Enter", metaKey: true, keyCode: 229 });
  await field.dispatchEvent("keydown", { key: "Enter", ctrlKey: true, repeat: true });
  await settle(page);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("に");
  expect(submitted).toBe(0);
  await field.press("Meta+Enter");
  await expect.poll(() => submitted).toBe(1);
});

test("signup keeps the focused field between the header and a panned keyboard", async ({
  page,
}) => {
  await page.goto("/signup");
  await live(page);
  const field = page.locator("#confirmPassword");
  await field.focus();
  await visualBand(page, 335, 60);
  await expect(page.getByRole("navigation", { name: "Game menu" })).toBeHidden();
  for (const id of ["confirmPassword", "username", "email", "password"]) {
    const next = page.locator("#" + id);
    await next.focus();
    await expect
      .poll(async () => {
        const header = await box(page.locator("header.play-chrome"));
        const rect = await box(next);
        return rect.top >= Math.max(header.bottom, 60) + 6 && rect.bottom <= 395 - 8;
      })
      .toBe(true);
  }
  await visualBand(page, 844);
  await expect(page.getByRole("navigation", { name: "Game menu" })).toBeVisible();
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
});

test("a reminder dialog keeps the email field in view over the game", async ({ page }) => {
  await startDaily(page);
  await page.getByRole("button", { name: /notifications.*email reminders/i }).click();
  await page.getByRole("button", { name: "Email me" }).click();
  const field = page.locator("#guest-email");
  await field.fill("somebody");
  const dialog = page.getByRole("dialog").filter({ has: field });
  for (const [height, top] of [
    [475, 0],
    [275, 105],
    [220, 185],
  ] as const) {
    await visualBand(page, height, top);
    await expect
      .poll(async () => {
        const modal = await box(dialog);
        const input = await box(field);
        return (
          modal.top >= top &&
          modal.bottom <= top + height &&
          input.top >= modal.top + 4 &&
          input.bottom <= modal.bottom - 4
        );
      })
      .toBe(true);
    await expect(field).toBeFocused();
  }
  await visualBand(page, 844);
  await field.press("Escape");
  await expect(field).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Game menu" })).toBeVisible();
});

test("hiding the keyboard during a failed request preserves the draft and focus choice", async ({
  page,
}) => {
  await startDaily(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  const check = page.getByRole("button", { name: "Submit answer" });
  await field.fill("still here");
  await visualBand(page, 415);
  const { pending, release } = pauseRequest();
  await page.route("**/api/puzzles/guess", async (route) => {
    await pending;
    await route.fulfill({ status: 503, json: { success: false, error: "Please try again." } });
  });
  try {
    await check.click();
    await expect(check).toHaveAttribute("aria-busy", "true");
    await expect(field).toBeFocused();
    await page.getByRole("button", { name: "Hide keyboard" }).click();
    await expect(field).not.toBeFocused();
    await visualBand(page, 844);
  } finally {
    release();
  }
  await expect(check).toHaveAttribute("aria-busy", "false");
  await expect(field).toHaveValue("still here");
  await expect(field).not.toBeFocused();
  await expect(page.getByRole("navigation", { name: "Game menu" })).toBeVisible();
});

test("zoom and ordinary resizing do not take away game navigation", async ({ page }) => {
  await startDaily(page);
  const menu = page.getByRole("navigation", { name: "Game menu" });
  await visualBand(page, 360, 90, 2);
  await expect(menu).toBeVisible();
  await visualBand(page, 844);
  await page.setViewportSize({ width: 390, height: 420 });
  await expect(menu).toBeVisible();
});

test("a long clue can scroll, and new feedback stays above the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await startDaily(page, { riddle: true });
  const field = page.getByRole("textbox", { name: "Your answer" });
  const stage = page.locator(".play-stage");
  await page.route("**/api/puzzles/guess", async (route) => {
    await wrongGuess(route, "What do the hands point to?");
  });
  await field.fill("compass");
  await page.evaluate(() => document.fonts.ready);
  await visualBand(page, 215, 50);
  await expect(page.getByText(/a face that never smiles/)).toBeVisible();
  await field.press("Control+Enter");
  const reply = page.getByText(/What do the hands point to/);
  await expect(reply).toBeInViewport({ ratio: 0.98, timeout: 4000 });
  expect(await stage.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  const replyRect = await box(reply);
  const answer = await box(page.locator(".answer-bar"));
  expect(replyRect.top).toBeGreaterThanOrEqual(50);
  expect(replyRect.bottom).toBeLessThanOrEqual(answer.top);
  await stage.evaluate((el) => {
    el.scrollTop = 0;
  });
  await field.fill("clock");
  await settle(page);
  expect(await stage.evaluate((el) => el.scrollTop)).toBe(0);
  await expect(field).toBeFocused();
});

test("a small change in browser controls leaves the tabs and answer in place", async ({ page }) => {
  await startDaily(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  const row = page.locator(".answer-bar");
  await field.fill("sun");
  const resting = await box(row);
  await visualBand(page, 798);
  expect(Math.abs((await box(row)).bottom - resting.bottom)).toBeLessThan(2);
  await expect(page.getByRole("navigation", { name: "Game menu" })).toBeVisible({ timeout: 2500 });
});

test("rotating a resized layout keeps the keyboard and the draft together", async ({ page }) => {
  await startDaily(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  const row = page.locator(".answer-bar");
  await field.fill("one\ntwo\nthree\nfour\nfive");
  for (const [width, height] of [
    [390, 470],
    [844, 184],
    [390, 470],
  ] as const) {
    await page.setViewportSize({ width, height });
    await settle(page);
    await expect(page.getByRole("navigation", { name: "Game menu" })).toBeHidden({ timeout: 2500 });
    const rect = await box(row);
    expect(rect.top).toBeGreaterThanOrEqual(0);
    expect(rect.bottom).toBeLessThanOrEqual(height - 5);
    expect(rect.bottom).toBeGreaterThanOrEqual(height - 24);
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("one\ntwo\nthree\nfour\nfive");
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("navigation", { name: "Game menu" })).toBeVisible();
});

test("an error can be dismissed above a multiline answer on the smallest phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await startDaily(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  const row = page.locator(".answer-bar");
  const alert = page.getByRole("alert").filter({ hasText: /Already tried/i });
  await page.route("**/api/puzzles/guess", async (route) => {
    await wrongGuess(route, "Try another sound.");
  });
  const draft = "one\ntwo\nthree\nfour\nfive";
  await field.fill(draft);
  await visualBand(page, 232, 76);
  await field.press("Control+Enter");
  await expect(field).toHaveValue("");
  await field.fill(draft);
  await field.press("Control+Enter");
  await expect(alert).toBeVisible();
  const answer = await box(row);
  expect(answer.bottom).toBeLessThanOrEqual(303);
  expect(answer.top).toBeGreaterThan(76);
  expect((await box(alert)).bottom).toBeLessThanOrEqual(answer.top);
  await expect(field).toBeFocused();
  await alert.getByRole("button", { name: "Dismiss" }).tap();
  await expect(alert).toBeHidden();
  await expect(field).toHaveValue(draft);
  await expect(field).toBeFocused();
});
