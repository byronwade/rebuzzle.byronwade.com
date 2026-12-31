import { expect, type Page, test } from "@playwright/test";
import { signIn } from "./sign-in";

const key = "rebuzzle:journal:e2e-player";
const entry = {
  puzzleId: "journal-1",
  puzzleDate: "2026-12-29",
  puzzleType: "rebus",
  clue: "HEAD / HEELS",
  answer: "Head over heels",
  explanation: "Read the positions.",
  won: true,
  attempts: 1,
  hintsUsed: 0,
  hints: [],
  note: "Before",
  noteRevision: 3,
  noteDirty: false,
};

function gate() {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { release, wait };
}

async function openEntry(page: Page, local = entry) {
  await page.addInitScript(
    ({ key, local }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify([local]));
    },
    { key, local }
  );
  await page.goto("/journal");
  await page.getByTestId("journalEntry").first().click();
  await page.getByTestId("revealJournalAnswer").click();
  const note = page.getByTestId("journalNote");
  await expect(note).toBeVisible();
  return note;
}

const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "[]")[0], key);

test.beforeEach(async ({ page, context, baseURL }) => {
  await signIn(context, baseURL);
  await page.route("**/api/user/plus", (route) => route.fulfill({ json: { hasPlus: true } }));
  await page.route("**/api/user/journal?*", (route) =>
    route.fulfill({ json: { entries: [entry] } })
  );
});

test("free players can edit different puzzles in two open tabs", async ({ page, context }) => {
  const second = await context.newPage();
  try {
    await page.addInitScript(
      ({ key, entries }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(entries));
      },
      { key, entries: [entry, { ...entry, puzzleId: "journal-2", puzzleDate: "2026-12-28" }] }
    );
    for (const [index, tab] of [page, second].entries()) {
      await tab.route("**/api/user/plus", (route) => route.fulfill({ json: { hasPlus: false } }));
      await tab.goto("/journal");
      await tab.getByTestId("journalEntry").nth(index).click();
      await tab.getByTestId("revealJournalAnswer").click();
      await expect(tab.getByTestId("journalNote")).toHaveValue("Before");
    }
    await page.getByTestId("journalNote").fill("First tab");
    await second.getByTestId("journalNote").fill("Second tab");
    await expect.poll(() => saved(page)).toMatchObject({ note: "First tab" });
    await page.getByRole("button", { name: "Back to journal" }).click();
    await page.getByTestId("journalEntry").nth(1).click();
    await page.getByTestId("revealJournalAnswer").click();
    await expect(page.getByTestId("journalNote")).toHaveValue("Second tab");
    await second.reload();
    await second.getByTestId("journalEntry").first().click();
    await second.getByTestId("revealJournalAnswer").click();
    await expect(second.getByTestId("journalNote")).toHaveValue("First tab");
  } finally {
    await second.close();
  }
});

for (const choice of ["Keep this browser", "Combine both notes"]) {
  test(`${choice} includes edits made while a conflict is open`, async ({ page }) => {
    const writes: unknown[] = [];
    await page.route("**/api/user/journal?*", (route) =>
      route.fulfill({ json: { entries: [{ ...entry, note: "Phone", noteRevision: 4 }] } })
    );
    await page.route("**/api/user/journal/note", async (route) => {
      const body = route.request().postDataJSON();
      writes.push(body);
      await route.fulfill({ json: { note: body.note, revision: 5 } });
    });
    const note = await openEntry(page, { ...entry, noteDirty: true });
    await expect(page.getByTestId("journalConflict.journal-1")).toBeVisible();
    await note.fill("Latest");
    await page.getByRole("button", { name: choice }).click();
    const expected = choice === "Keep this browser" ? "Latest" : "Latest\n\nPhone";
    await expect
      .poll(() => saved(page))
      .toMatchObject({ note: expected, noteRevision: 5, noteDirty: false });
    await expect(note).toHaveValue(expected);
    expect(writes).toEqual([{ puzzleId: entry.puzzleId, note: expected, expectedRevision: 4 }]);
    await page.reload();
    await page.getByTestId("journalEntry").first().click();
    await page.getByTestId("revealJournalAnswer").click();
    await expect(note).toHaveValue(expected);
    await expect(page.getByTestId("journalConflict.journal-1")).toHaveCount(0);
  });
}

for (const source of ["debounce", "offline draft"]) {
  test(`a slow ${source} save preserves later typing and serializes blur`, async ({ page }) => {
    const first = gate();
    const second = gate();
    const writes: Array<{ note: string; expectedRevision: number }> = [];
    await page.route("**/api/user/journal/note", async (route) => {
      const body = route.request().postDataJSON();
      const index = writes.push(body);
      await (index === 1 ? first : second).wait;
      await route.fulfill({ json: { note: body.note, revision: 3 + index } });
    });
    const note = await openEntry(
      page,
      source === "debounce" ? entry : { ...entry, note: "A", noteDirty: true }
    );
    try {
      if (source === "debounce") await note.fill("A");
      await expect.poll(() => writes.length).toBe(1);
      await note.fill("AB");
      await note.blur();
      first.release();
      await expect.poll(() => writes.length).toBe(2);
      await expect(note).toHaveValue("AB");
      expect(await saved(page)).toMatchObject({ note: "AB", noteRevision: 4, noteDirty: true });
      expect(writes[1]).toMatchObject({ note: "AB", expectedRevision: 4 });
    } finally {
      first.release();
      second.release();
    }
    await expect
      .poll(() => saved(page))
      .toMatchObject({ note: "AB", noteRevision: 5, noteDirty: false });
    await expect(page.getByTestId("journalConflict.journal-1")).toHaveCount(0);
  });
}

test("a delayed journal page reconciles with the draft typed during sync", async ({ page }) => {
  const slowPage = gate();
  const nextPage = gate();
  await page.route("**/api/user/journal?*", async (route) => {
    if (!new URL(route.request().url()).searchParams.has("before")) {
      return route.fulfill({ json: { entries: [], nextCursor: "older" } });
    }
    nextPage.release();
    await slowPage.wait;
    return route.fulfill({ json: { entries: [{ ...entry, note: "Phone", noteRevision: 4 }] } });
  });
  const writes: unknown[] = [];
  await page.route("**/api/user/journal/note", (route) => {
    writes.push(route.request().postDataJSON());
    return route.fulfill({ status: 409, json: { currentNote: "Phone", currentRevision: 4 } });
  });
  const note = await openEntry(page);
  try {
    await nextPage.wait;
    await note.fill("Typed while opening");
    await note.blur();
  } finally {
    slowPage.release();
  }
  await expect(page.getByTestId("journalConflict.journal-1")).toBeVisible();
  await expect(note).toHaveValue("Typed while opening");
  expect(await saved(page)).toMatchObject({ note: "Typed while opening", noteDirty: true });
  expect(writes).toEqual([]);
});
