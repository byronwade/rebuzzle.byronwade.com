import { expect, type Page, test } from "@playwright/test";
import { live, zoneCookie } from "./live";

/** The page data the browser asks for itself, after the page has already arrived with its own. */
function watchLoads(page: Page): string[] {
  const loads: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (!pathname.startsWith("/_serverFn/")) return;
    const id = decodeURIComponent(pathname.split("/").pop() ?? "");
    loads.push(Buffer.from(id, "base64url").toString("utf8"));
  });
  return loads;
}

test.describe("Getting around", () => {
  test("the linked RSS feed parses as XML", async ({ page, request }) => {
    const response = await request.get("/feed.xml");
    expect(response.ok()).toBe(true);
    expect(response.headers()["content-type"]).toContain("application/rss+xml");
    const title = await page.evaluate(
      (xml) => {
        const doc = new DOMParser().parseFromString(xml, "application/xml");
        return doc.querySelector("rss > channel > title")?.textContent;
      },
      await response.text()
    );
    expect(title).toBe("Rebuzzle Blog - Puzzle Solutions & Tips");
  });

  test("a first visit loads a page's data once", async ({ page }) => {
    const loads = watchLoads(page);
    await page.goto("/terms");
    await live(page);
    await page.waitForLoadState("networkidle");
    expect(loads).toEqual([]);
  });

  test("a first visit from another calendar day is moved to it, once", async ({ browser }) => {
    // Without a database the home page takes several seconds to answer.
    test.slow();
    // Twenty-five hours apart, so the server can't be on the same day as both.
    const reloads = await Promise.all(
      ["Pacific/Kiritimati", "Pacific/Pago_Pago"].map(async (timezoneId) => {
        const context = await browser.newContext({ timezoneId });
        const page = await context.newPage();
        const loads = watchLoads(page);
        await page.goto("/");
        await expect
          .poll(async () => decodeURIComponent((await zoneCookie(page)) ?? ""))
          .toBe(timezoneId);
        // Long enough for a second round to start, if there were one. The network never
        // counts as idle here: the page doesn't read the replies to its analytics events.
        await page.waitForTimeout(3_000);
        await context.close();
        return loads.filter((name) => name.includes("homeLoader")).length;
      })
    );
    expect(Math.max(...reloads)).toBe(1);
  });

  for (const { width, height, clue } of [
    { width: 390, height: 664, clue: "" },
    { width: 375, height: 812, clue: "stack" },
    { width: 390, height: 844, clue: "stack" },
  ]) {
    test(`the daily puzzle is in place before the script starts at ${width}×${height}`, async ({
      browser,
    }) => {
      const places = async (javaScriptEnabled: boolean) => {
        const context = await browser.newContext({
          javaScriptEnabled,
          reducedMotion: "reduce",
          viewport: { width, height },
        });
        const page = await context.newPage();
        await page.goto(clue ? `/?test=extended-daily&clue=${clue}` : "/?test=extended-daily");
        if (javaScriptEnabled) await live(page);
        if (clue === "stack") {
          const board = page.locator(".daily-board .puzzle-visual-board");
          if (javaScriptEnabled) {
            await expect(board).not.toHaveAttribute("data-responsive-profile", "large");
          }
          await expect(board.locator(".puzzle-text-layer:visible")).toHaveCount(3);
        }
        await page.evaluate(() => document.fonts.ready);
        const boxes = await Promise.all([
          page.getByRole("textbox", { name: "Your answer" }).boundingBox(),
          page.locator(".tab-bar").boundingBox(),
          page.locator(".daily-hints").boundingBox(),
          page.locator(".daily-turns").boundingBox(),
        ]);
        await context.close();
        return boxes.map((box) => {
          expect(box).not.toBeNull();
          return Math.round(box!.y);
        });
      };
      const [answer, tabs, hint, marks] = await places(false);
      const [settledAnswer, settledTabs, settledHint, settledMarks] = await places(true);
      expect(tabs).toBe(settledTabs);
      expect(Math.abs(answer! - settledAnswer!)).toBeLessThanOrEqual(2);
      expect(Math.abs(hint! - settledHint!)).toBeLessThanOrEqual(2);
      expect(Math.abs(marks! - settledMarks!)).toBeLessThanOrEqual(2);
    });
  }

  test("the command menu loads when it is first asked for", async ({ page }) => {
    const scripts: string[] = [];
    page.on("request", (request) => scripts.push(new URL(request.url()).pathname));
    const loaded = () => scripts.some((path) => path.includes("command-palette"));
    await page.goto("/terms");
    await live(page);
    await page.waitForLoadState("networkidle");
    expect(loaded()).toBe(false);

    const menu = page.getByRole("dialog", { name: "Command menu" });
    await page.keyboard.press("Control+k");
    await expect(menu).toBeVisible();
    expect(loaded()).toBe(true);
    await page.keyboard.press("Control+k");
    await expect(menu).toBeHidden();

    await page.keyboard.press("Control+k");
    await menu.getByRole("combobox").fill("qqq");
    await expect(menu.getByText("No matching pages.")).toBeVisible();
    await menu.getByRole("combobox").fill("scoring");
    await expect(menu.getByRole("option")).toHaveText([/How to play/]);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/how-it-works");
    await expect(menu).toBeHidden();
  });

  test("a page that takes its time shows that it is on its way", async ({ page }) => {
    await page.goto("/terms");
    await live(page);
    const line = page.getByRole("progressbar", { name: "Loading page" });
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/_serverFn/**", async (route) => {
      await held;
      await route.continue();
    });
    await expect(line).toHaveCount(0);
    await page.getByRole("link", { name: "Community", exact: true }).first().click();
    await expect(line).toBeVisible();

    release();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Player puzzles.");
    await expect(line).toHaveCount(0);
  });

  test("a page that failed can be tried again, and lets go when the player moves on", async ({
    page,
  }) => {
    await page.goto("/terms");
    await live(page);
    const title = page.getByRole("heading", { level: 1 });
    const terms = await title.innerText();
    const again = page.getByRole("button", { name: "Try again" });
    const community = page.getByRole("link", { name: "Community", exact: true }).first();

    await page.route("**/_serverFn/**", (route) => route.abort());
    await community.click();
    await expect(title).toHaveText("This page didn’t load.");
    await expect(page.getByText("You seem to be offline.")).toBeVisible();

    await page.goBack();
    await expect(title).toHaveText(terms);

    // Back online, but with a reply the page can't draw.
    await page.unroute("**/_serverFn/**");
    await page.route("**/_serverFn/**", (route) =>
      route.fulfill({ json: { result: null, context: {} } })
    );
    await community.click();
    await expect(page.getByText("Something went wrong on our side.")).toBeVisible();
    await expect(community).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(again).toBeEnabled();
    await expect(again).toBeFocused();

    await page.unroute("**/_serverFn/**");
    await page.keyboard.press("Enter");
    await expect(title).toHaveText("Player puzzles.");
  });
});
