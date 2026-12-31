import {
  type LocalJournalEntry,
  readLocalJournal,
  writeLocalJournal,
} from "@/lib/game/local-journal";
import { createJournalSync, type JournalSnapshot } from "../journal-sync";

const tab = new EventTarget();
const store = new Map<string, string>();
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalFetch = globalThis.fetch;
const setItem = jest.fn((key: string, value: string) => store.set(key, value));
const editors: ReturnType<typeof createJournalSync>[] = [];

function entry(puzzleId: string, note = ""): LocalJournalEntry {
  return {
    puzzleId,
    puzzleDate: "2026-12-26",
    puzzleType: "rebus",
    clue: "X",
    answer: "X",
    explanation: "",
    won: true,
    attempts: 1,
    hintsUsed: 0,
    hints: [],
    note,
    noteRevision: 0,
    noteDirty: false,
  };
}

function openJournal(id: string | null, render = jest.fn()) {
  const editor = createJournalSync(id, !id, render);
  editors.push(editor);
  return editor;
}

function changed(key: string | null) {
  tab.dispatchEvent(Object.assign(new Event("storage"), { key, newValue: key && store.get(key) }));
}

beforeEach(() => {
  store.clear();
  setItem.mockClear();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(tab, {
      localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem },
    }),
  });
});
afterEach(() => {
  for (const editor of editors.splice(0)) editor.dispose();
  globalThis.fetch = originalFetch;
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

describe("Journal on more than one tab", () => {
  it.each([null, "free-player"])("merges edits before a storage event for %s", (id) => {
    writeLocalJournal(id, [entry("a"), entry("b")]);
    const first = openJournal(id);
    const second = openJournal(id);
    first.edit("a", "First note");
    second.edit("b", "Second note");
    expect(readLocalJournal(id).map((e) => e.note)).toEqual(["First note", "Second note"]);
    first.edit("a", "");
    expect(readLocalJournal(id).map((e) => e.note)).toEqual(["", "Second note"]);
  });

  it("refreshes the right editor without writing back or rendering after disposal", () => {
    const render = jest.fn<void, [JournalSnapshot]>();
    writeLocalJournal("me", [entry("a")]);
    const first = openJournal("me", render);
    writeLocalJournal("me", [entry("b"), entry("a", "Typed elsewhere")]);
    changed("rebuzzle:journal:other");
    expect(render).not.toHaveBeenCalled();
    changed("rebuzzle:journal:me");
    expect(render.mock.calls.at(-1)?.[0].entries).toEqual(readLocalJournal("me"));
    store.clear();
    changed(null);
    expect(render.mock.calls.at(-1)?.[0].entries).toEqual([]);
    first.edit("a", "Must not restore cleared notes");
    first.dispose();
    changed("rebuzzle:journal:me");
    expect(render).toHaveBeenCalledTimes(2);
    expect(setItem).toHaveBeenCalledTimes(2);
  });

  it("keeps only the unsaved change when storage recovers after another tab edits", () => {
    writeLocalJournal(null, [entry("a"), entry("b")]);
    const first = openJournal(null);
    const second = openJournal(null);
    setItem.mockImplementationOnce(() => {
      throw new Error("quota");
    });
    first.edit("a", "In memory");
    second.edit("b", "Another tab");
    changed("rebuzzle:journal:guest");
    first.edit("a", "In memory too");
    expect(readLocalJournal(null).map((e) => e.note)).toEqual(["In memory too", "Another tab"]);
  });

  it("a late acknowledgment preserves a newer edit and an unrelated note", async () => {
    const id = "plus";
    const entries = [entry("a"), entry("b")];
    writeLocalJournal(id, entries);
    let finish!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    const network = jest
      .fn()
      .mockResolvedValueOnce(Response.json({ hasPlus: true }))
      .mockResolvedValueOnce(Response.json({ entries }))
      .mockReturnValueOnce(pending)
      .mockResolvedValueOnce(Response.json({ note: "Newer", revision: 2 }));
    globalThis.fetch = network;
    const first = openJournal(id);
    const second = openJournal(id);
    await first.load();
    first.edit("a", "One");
    first.commit("a");
    second.edit("a", "Newer");
    second.edit("b", "Unrelated");
    finish(Response.json({ note: "One", revision: 1 }));
    await new Promise((done) => setImmediate(done));
    expect(readLocalJournal(id)).toMatchObject([
      { note: "Newer", noteRevision: 2, noteDirty: false },
      { note: "Unrelated", noteDirty: true },
    ]);
    expect(network).toHaveBeenCalledTimes(4);
  });

  it("does not replace unreadable storage with a stale copy of the other notes", () => {
    writeLocalJournal(null, [entry("a"), entry("b")]);
    const render = jest.fn<void, [JournalSnapshot]>();
    const editor = openJournal(null, render);
    const key = "rebuzzle:journal:guest";
    store.set(key, "unreadable");
    editor.edit("a", "New");
    expect(store.get(key)).toBe("unreadable");
    expect(render.mock.calls.at(-1)?.[0]).toMatchObject({ storageFailed: true });
    writeLocalJournal(null, [entry("a"), entry("b", "From elsewhere")]);
    editor.edit("a", "Newer");
    expect(readLocalJournal(null).map((e) => e.note)).toEqual(["Newer", "From elsewhere"]);
  });

  it("keeps an unversioned conflict until the player decides, even after another keypress", async () => {
    writeLocalJournal("me", [{ ...entry("a", "Browser"), noteDirty: true }]);
    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce(Response.json({ hasPlus: true }))
      .mockResolvedValueOnce(Response.json({ entries: [entry("a", "Phone")] }));
    const render = jest.fn<void, [JournalSnapshot]>();
    const editor = openJournal("me", render);
    await editor.load();
    editor.edit("a", "Browser edited");
    expect(render.mock.calls.at(-1)?.[0].conflicts.has("a")).toBe(true);
    editor.resolve("a", "account");
    expect(readLocalJournal("me")[0]?.note).toBe("Phone");
  });

  it("keeps older cloud entries in view when only recent notes are cached", async () => {
    const entries = Array.from({ length: 370 }, (_, i) => entry(String(i)));
    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce(Response.json({ hasPlus: true }))
      .mockResolvedValueOnce(Response.json({ entries }));
    const render = jest.fn<void, [JournalSnapshot]>();
    const editor = openJournal("me", render);
    await editor.load();
    expect(readLocalJournal("me")).toHaveLength(365);
    editor.edit("368", "Old puzzle");
    editor.edit("1", "Recent puzzle");
    expect(render.mock.calls.at(-1)?.[0].entries).toHaveLength(370);
    expect(readLocalJournal("me").find((row) => row.puzzleId === "368")?.note).toBe("Old puzzle");
  });
});
