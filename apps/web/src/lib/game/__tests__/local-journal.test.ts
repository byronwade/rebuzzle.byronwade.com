import {
  type LocalJournalEntry,
  moveAnonymousThoughtToGuest,
  readDailyThought,
  reconcileJournalEntries,
  writeDailyThought,
} from "../local-journal";

describe("first guest thought", () => {
  const store = new Map<string, string>();
  const setItem = jest.fn((key: string, value: string) => {
    store.set(key, value);
  });
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem,
          removeItem: (key: string) => store.delete(key),
        },
      },
    });
    writeDailyThought(null, "today", "the middle?");
  });

  afterEach(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  });

  it("moves just this puzzle once and leaves an existing guest edit alone", () => {
    writeDailyThought(null, "other", "yesterday");
    moveAnonymousThoughtToGuest("player", "today");
    expect(readDailyThought("player", "today")).toBe("the middle?");
    expect(readDailyThought(null, "today")).toBe("");
    expect(readDailyThought(null, "other")).toBe("yesterday");
    writeDailyThought(null, "today", "another hunch");
    moveAnonymousThoughtToGuest("player", "today");
    expect(readDailyThought("player", "today")).toBe("the middle?");
    expect(readDailyThought(null, "today")).toBe("another hunch");
  });

  it("keeps the anonymous copy if the new write fails", () => {
    setItem.mockImplementationOnce(() => {
      throw new Error("quota");
    });
    moveAnonymousThoughtToGuest("player", "today");
    expect(readDailyThought(null, "today")).toBe("the middle?");
    expect(readDailyThought("player", "today")).toBe("");
  });
});

function makeEntry(overrides: Partial<LocalJournalEntry> = {}): LocalJournalEntry {
  return {
    puzzleId: "puzzle-1",
    puzzleDate: "2026-12-29",
    puzzleType: "rebus",
    clue: "HEAD / HEELS",
    answer: "Head over heels",
    explanation: "HEAD sits above HEELS.",
    won: true,
    attempts: 2,
    hintsUsed: 0,
    hints: [],
    note: "",
    noteRevision: 0,
    ...overrides,
  };
}

describe("reconcileJournalEntries", () => {
  it("raises a conflict and preserves an unsynced local edit when cloud advanced", () => {
    const local = [makeEntry({ note: "Offline web edit", noteRevision: 3, noteDirty: true })];
    const cloud = [makeEntry({ note: "Newer iOS edit", noteRevision: 4 })];

    const result = reconcileJournalEntries(local, cloud);

    expect(result.pendingUploads).toEqual([]);
    expect(result.conflicts).toEqual([
      {
        puzzleId: "puzzle-1",
        localNote: "Offline web edit",
        accountNote: "Newer iOS edit",
        accountRevision: 4,
      },
    ]);
    expect(result.merged[0]).toMatchObject({
      note: "Offline web edit",
      noteRevision: 3,
      noteDirty: true,
    });
  });

  it("raises a conflict when a pre-Plus local note differs from an existing account note", () => {
    const local = [makeEntry({ note: "Local draft before Plus", noteRevision: 0 })];
    const cloud = [makeEntry({ note: "Existing account note", noteRevision: 1 })];

    const result = reconcileJournalEntries(local, cloud);

    expect(result.pendingUploads).toEqual([]);
    expect(result.conflicts).toEqual([
      {
        puzzleId: "puzzle-1",
        localNote: "Local draft before Plus",
        accountNote: "Existing account note",
        accountRevision: 1,
      },
    ]);
    expect(result.merged[0]).toMatchObject({
      note: "Local draft before Plus",
      noteRevision: 0,
      noteDirty: true,
    });
  });

  it("queues a fast-forward upload for an unsynced local edit against unchanged cloud revision", () => {
    const local = [makeEntry({ note: "Offline web edit", noteRevision: 3, noteDirty: true })];
    const cloud = [makeEntry({ note: "Original synced note", noteRevision: 3 })];

    const result = reconcileJournalEntries(local, cloud);

    expect(result.conflicts).toEqual([]);
    expect(result.pendingUploads).toEqual([
      {
        puzzleId: "puzzle-1",
        note: "Offline web edit",
        expectedRevision: 3,
      },
    ]);
    expect(result.merged[0]).toMatchObject({
      note: "Offline web edit",
      noteRevision: 3,
      noteDirty: true,
    });
  });

  it("queues an upload for a pre-Plus local note when cloud note is empty", () => {
    const local = [makeEntry({ note: "First thought", noteRevision: 0 })];
    const cloud = [makeEntry({ note: "", noteRevision: 0 })];

    const result = reconcileJournalEntries(local, cloud);

    expect(result.conflicts).toEqual([]);
    expect(result.pendingUploads).toEqual([
      {
        puzzleId: "puzzle-1",
        note: "First thought",
        expectedRevision: 0,
      },
    ]);
    expect(result.merged[0]).toMatchObject({
      note: "First thought",
      noteRevision: 0,
      noteDirty: true,
    });
  });

  it("clears dirty state when local and cloud text have converged", () => {
    const local = [makeEntry({ note: "Same text", noteRevision: 3, noteDirty: true })];
    const cloud = [makeEntry({ note: "Same text", noteRevision: 4 })];

    const result = reconcileJournalEntries(local, cloud);

    expect(result.conflicts).toEqual([]);
    expect(result.pendingUploads).toEqual([]);
    expect(result.merged[0]).toMatchObject({
      note: "Same text",
      noteRevision: 4,
      noteDirty: false,
    });
  });

  it("adopts a newer cloud deletion tombstone when local copy is clean", () => {
    const local = [makeEntry({ note: "Old note", noteRevision: 2, noteDirty: false })];
    const cloud = [makeEntry({ note: "", noteRevision: 3 })];

    const result = reconcileJournalEntries(local, cloud);

    expect(result.conflicts).toEqual([]);
    expect(result.pendingUploads).toEqual([]);
    expect(result.merged[0]).toMatchObject({
      note: "",
      noteRevision: 3,
      noteDirty: false,
    });
  });
});
