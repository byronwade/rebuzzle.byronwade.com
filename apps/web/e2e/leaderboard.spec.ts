import { expect, type Page, type Route, test } from "@playwright/test";
import { live } from "./live";

const LISTS = ["today", "week", "month", "streak"];
const OWN = { id: "own", name: "Player", level: 7, points: 5904, streak: 9 };
const PLAYERS = [
  { id: "maren", name: "MarenMarsh", level: 41, points: 9120, streak: 12 },
  { id: "otto", name: "OttoQuill", level: 27, points: 7300, streak: 58 },
  { id: "ines", name: "InesVale", level: 18, points: 6100, streak: 3 },
  OWN,
];

/** Opens the leaderboard from another page, so the browser asks for its list over the route below. */
async function openLeaders(page: Page, answer: (list: string, route: Route) => Promise<void>) {
  await page.route("**/_serverFn/**", (route) => {
    const asked = new URL(route.request().url()).searchParams.get("payload") ?? "";
    return answer(LISTS.find((list) => asked.includes(`"${list}"`)) ?? "allTime", route);
  });
  await page.goto("/terms");
  await live(page);
  await page.getByRole("link", { name: "Leaders", exact: true }).first().click();
}

function fulfill(list: string, route: Route) {
  const players = PLAYERS.toSorted((a, b) =>
    list === "streak" ? b.streak - a.streak : b.points - a.points
  );
  const you = { ...OWN, rank: players.indexOf(OWN) + 1 };
  return route.fulfill({ json: { result: { board: list, players, you }, context: {} } });
}

test.describe("Leaderboard", () => {
  test("the old list stays until the picked one is here", async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await openLeaders(page, async (list, route) => {
      if (list === "streak") await held;
      await fulfill(list, route);
    });

    const own = page.getByRole("region", { name: "Your place" });
    await expect(own).toContainText("You’re 4th");
    await expect(own).toContainText("196 points behind InesVale.");
    const allTime = page.getByRole("radio", { name: "All time" });
    await expect(allTime).toBeChecked();

    // The group picks a list only while the key is down, so hold it as long as a finger would.
    await allTime.press("ArrowRight", { delay: 100 });
    const streaks = page.getByRole("radio", { name: "Streaks" });
    await expect(streaks).toBeChecked();
    await expect(streaks).toBeFocused();
    await expect(page).toHaveURL("/leaderboard?list=streak");
    await expect(page.getByText("9,120 points")).toBeVisible();

    release();
    await expect(page.getByText("58 days")).toBeVisible();
    await expect(page.getByText("9,120 points")).toHaveCount(0);
    await expect(own).toContainText("You’re 3rd");
    await expect(own).toContainText("3 days behind MarenMarsh.");
    await expect(streaks).toBeFocused();
  });

  test("a list that fails can be tried again", async ({ page }) => {
    let offline = true;
    await openLeaders(page, (list, route) => (offline ? route.abort() : fulfill(list, route)));
    await expect(page.getByText("This list didn’t load.")).toBeVisible();
    await expect(page.getByText("No one is here yet")).toHaveCount(0);

    offline = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("9,120 points")).toBeVisible();
    await expect(page.getByText("This list didn’t load.")).toHaveCount(0);
  });

  test("every list has its own address", async ({ page }) => {
    await page.goto("/leaderboard?list=week");
    await expect(page.getByRole("radio", { name: "Week" })).toBeChecked();
    await expect(page.getByText("Played in the last 7 days")).toBeVisible();
  });
});
