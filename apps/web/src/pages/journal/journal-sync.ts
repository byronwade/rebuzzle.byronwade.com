import {
  JOURNAL_CACHE_LIMIT,
  type JournalNoteConflict,
  journalStorageKey,
  type LocalJournalEntry,
  readJournalStorage,
  readLocalJournal,
  reconcileJournalEntries,
  writeLocalJournal,
} from "@/lib/game/local-journal";

export type JournalSnapshot = {
  entries: LocalJournalEntry[];
  hasPlus: boolean;
  syncState: "local" | "syncing" | "synced" | "offline";
  conflicts: Map<string, JournalNoteConflict>;
  storageFailed: boolean;
};

export const emptyJournal: JournalSnapshot = {
  entries: [],
  hasPlus: false,
  syncState: "local",
  conflicts: new Map(),
  storageFailed: false,
};

export function combineNotes(browser: string, account: string) {
  return [browser, account].filter((note) => note.trim()).join("\n\n");
}

/** One editor per signed-in identity. A late response can only update its own editor. */
export function createJournalSync(
  userId: string | null,
  isGuest: boolean,
  render: (snapshot: JournalSnapshot) => void
) {
  const controller = new AbortController();
  const { signal } = controller;
  const pending = new Set<string>();
  const unwritten = new Set<string>();
  const storageKey = journalStorageKey(userId);
  let readable = true;
  let loading = false;
  let saving = false;
  let state = { ...emptyJournal, entries: readLocalJournal(userId) };

  function update(changes: Partial<JournalSnapshot>) {
    if (signal.aborted) return;
    state = { ...state, ...changes };
    render(state);
  }

  // A storage event can arrive after the next keystroke. Read again at each
  // edit or network response, keeping drafts that did not fit on this device.
  function refresh() {
    const stored = readJournalStorage(userId);
    readable = stored !== null;
    if (!stored) return;
    const byId = new Map(stored.map((entry) => [entry.puzzleId, entry]));
    if (unwritten.size || state.storageFailed || state.entries.length > JOURNAL_CACHE_LIMIT) {
      state.entries.forEach((entry, index) => {
        const outsideCache =
          index >= JOURNAL_CACHE_LIMIT && !entry.noteDirty && stored.length >= JOURNAL_CACHE_LIMIT;
        if (
          unwritten.has(entry.puzzleId) ||
          ((state.storageFailed || outsideCache) && !byId.has(entry.puzzleId))
        ) {
          byId.set(entry.puzzleId, entry);
        }
      });
    }
    const conflicts = new Map(state.conflicts);
    for (const [id, conflict] of conflicts) {
      const entry = byId.get(id);
      // Older accounts can have two different notes at revision zero.
      if (
        !entry?.noteDirty ||
        (entry.noteRevision > 0 && entry.noteRevision >= conflict.accountRevision)
      )
        conflicts.delete(id);
      else if (conflict.localNote !== entry.note)
        conflicts.set(id, { ...conflict, localNote: entry.note });
    }
    state = { ...state, entries: [...byId.values()], conflicts };
  }

  function onStorage(event: StorageEvent) {
    if (signal.aborted || (event.key !== null && event.key !== storageKey)) return;
    refresh();
    render(state);
  }
  window.addEventListener("storage", onStorage, { signal });

  function publish(entries: LocalJournalEntry[], conflicts = state.conflicts, changedId?: string) {
    if (signal.aborted) return;
    const storageFailed = !readable || !writeLocalJournal(userId, entries);
    if (!storageFailed) unwritten.clear();
    else if (changedId) unwritten.add(changedId);
    update({ entries, conflicts, storageFailed });
  }

  function find(id: string) {
    return state.entries.find((item) => item.puzzleId === id);
  }

  function setNote(
    id: string,
    note: string,
    revision: number,
    dirty: boolean,
    conflicts = state.conflicts
  ) {
    const entries = state.entries.map((item) =>
      item.puzzleId === id ? { ...item, note, noteRevision: revision, noteDirty: dirty } : item
    );
    publish(entries, conflicts, id);
  }

  function edit(id: string, draft: string) {
    if (signal.aborted) return;
    refresh();
    const current = find(id);
    if (!current) return;
    setNote(id, draft.slice(0, 10_000), current.noteRevision, true);
  }

  async function flush() {
    if (signal.aborted || saving || loading || !state.hasPlus || state.syncState === "offline")
      return;
    saving = true;
    try {
      // Queue IDs instead of text. Blur, debounce and reconnect all share this writer.
      while (pending.size && !signal.aborted) {
        const id = pending.values().next().value!;
        pending.delete(id);
        refresh();
        const sent = find(id);
        if (!sent?.noteDirty || state.conflicts.has(id)) continue;
        update({ syncState: "syncing" });
        const res = await fetch("/api/user/journal/note", {
          method: "PUT",
          credentials: "include",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            puzzleId: id,
            note: sent.note,
            expectedRevision: sent.noteRevision,
          }),
        });
        if (!res.ok && res.status !== 409) throw new Error("Save failed");
        const data = await res.json();
        if (signal.aborted) return;
        refresh();
        const current = find(id);
        if (!current || current.noteRevision > sent.noteRevision) continue;
        const conflict = res.status === 409;
        const note = conflict ? data.currentNote : data.note;
        const revision = conflict ? data.currentRevision : data.revision;
        if (typeof note !== "string" || !Number.isSafeInteger(revision) || revision < 0) {
          throw new Error("Invalid journal revision");
        }
        if (conflict && note !== current.note) {
          const conflicts = new Map(state.conflicts);
          conflicts.set(id, {
            puzzleId: id,
            localNote: current.note,
            accountNote: note,
            accountRevision: revision,
          });
          update({ conflicts });
          continue;
        }
        // Acknowledging A must advance the base revision without replacing a newer AB.
        const edited = current.note !== sent.note && current.note !== note;
        setNote(id, edited ? current.note : note, revision, edited);
        if (edited) pending.add(id);
      }
      update({ syncState: "synced" });
    } catch {
      update({ syncState: "offline" });
    } finally {
      saving = false;
    }
  }

  function commit(id: string) {
    if (signal.aborted || !userId || isGuest || state.conflicts.has(id) || !find(id)?.noteDirty)
      return;
    pending.add(id);
    void flush();
  }

  function resolve(id: string, choice: "account" | "device" | "combine") {
    if (signal.aborted) return;
    refresh();
    const conflict = state.conflicts.get(id);
    const current = find(id);
    if (!conflict || !current) return;
    const note =
      choice === "account"
        ? conflict.accountNote
        : choice === "combine"
          ? combineNotes(current.note, conflict.accountNote)
          : current.note;
    if (choice === "combine" && note.length > 10_000) return;
    const conflicts = new Map(state.conflicts);
    conflicts.delete(id);
    const dirty = choice !== "account" && note !== conflict.accountNote;
    setNote(id, note, conflict.accountRevision, dirty, conflicts);
    if (dirty) commit(id);
  }

  async function load() {
    if (signal.aborted || loading || saving) return;
    if (!userId || isGuest) {
      update({ syncState: "local" });
      return;
    }
    loading = true;
    update({ syncState: "syncing" });
    const options = { credentials: "include", cache: "no-store", signal } as const;
    try {
      const plus = await fetch("/api/user/plus", options);
      if (!plus.ok) throw new Error("Could not check Plus");
      const { hasPlus } = await plus.json();
      if (signal.aborted) return;
      if (hasPlus !== true) {
        update({ hasPlus: false, syncState: "local" });
        return;
      }

      update({ hasPlus: true });
      const cloud: LocalJournalEntry[] = [];
      const seen = new Set<string>();
      let cursor: string | null = null;
      do {
        const params = new URLSearchParams({ limit: "100" });
        if (cursor) params.set("before", cursor);
        const res = await fetch(`/api/user/journal?${params}`, options);
        if (!res.ok) throw new Error("Could not load journal");
        const data = await res.json();
        if (signal.aborted) return;
        if (!Array.isArray(data.entries)) throw new Error("Invalid journal page");
        cloud.push(...data.entries);
        cursor = data.nextCursor ?? null;
        if (cursor && seen.has(cursor)) throw new Error("Repeated journal page");
        if (cursor) seen.add(cursor);
      } while (cursor);

      // Editing stays available while Plus and all pages load. Re-read at the merge boundary.
      refresh();
      const { merged, conflicts, pendingUploads } = reconcileJournalEntries(state.entries, cloud);
      publish(merged, new Map(conflicts.map((item) => [item.puzzleId, item])));
      for (const item of pendingUploads) pending.add(item.puzzleId);
    } catch {
      update({ syncState: "offline" });
    } finally {
      loading = false;
    }
    await flush();
  }

  return { load, edit, commit, resolve, dispose: () => controller.abort() };
}
