import type { PuzzleVisual } from "@/lib/gameSettings";

export interface LocalJournalEntry {
  puzzleId: string;
  puzzleDate: string;
  puzzleType: string;
  clue: string;
  answer: string;
  explanation: string;
  won: boolean;
  attempts: number;
  hintsUsed: number | null;
  visual?: PuzzleVisual;
  hints: string[];
  note: string;
  noteRevision: number;
  noteDirty?: boolean;
}

export interface JournalNoteConflict {
  puzzleId: string;
  localNote: string;
  accountNote: string;
  accountRevision: number;
}

export interface PendingJournalNoteUpload {
  puzzleId: string;
  note: string;
  expectedRevision: number;
}

const MAX_THOUGHT_LENGTH = 600;
export const JOURNAL_CACHE_LIMIT = 365;

export function journalStorageKey(userId: string | null | undefined): string {
  return `rebuzzle:journal:${userId || "guest"}`;
}

function thoughtStorageKey(userId: string | null | undefined, puzzleId: string): string {
  return `rebuzzle:daily-thought:${userId || "guest"}:${puzzleId}`;
}

/** Only remove data we can attribute to the account the server just deleted. */
export function removeLocalAccountData(userId: string): boolean {
  if (!userId || typeof window === "undefined") return false;
  try {
    const storage = window.localStorage;
    const prefix = thoughtStorageKey(userId, "");
    storage.removeItem(journalStorageKey(userId));
    // Snapshot keys first. Removing one can reorder the Storage key list.
    for (const key of Object.keys(storage)) {
      if (key.startsWith(prefix)) storage.removeItem(key);
    }
    if (storage.getItem("rebuzzle_guest_id") === userId) storage.removeItem("rebuzzle_guest_id");
    const legacyUser = storage.getItem("user");
    if (legacyUser && JSON.parse(legacyUser)?.id === userId) storage.removeItem("user");
    return true;
  } catch {
    // Private browsing or disabled storage must not turn a confirmed deletion into a retry.
    return false;
  }
}

export function readLocalJournal(userId: string | null | undefined): LocalJournalEntry[] {
  return readJournalStorage(userId) ?? [];
}

/** Editors must distinguish an empty journal from one they cannot safely replace. */
export function readJournalStorage(userId: string | null | undefined): LocalJournalEntry[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(journalStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(
      (item): item is LocalJournalEntry =>
        Boolean(item) &&
        typeof item.puzzleId === "string" &&
        typeof item.puzzleDate === "string" &&
        typeof item.answer === "string"
    );
  } catch {
    return null;
  }
}

export function recordLocalJournalEntry(
  userId: string | null | undefined,
  entry: Omit<LocalJournalEntry, "note" | "noteRevision" | "noteDirty"> & {
    note?: string;
    noteRevision?: number;
    noteDirty?: boolean;
  }
): void {
  if (typeof window === "undefined" || !entry.puzzleId || !entry.answer) return;
  try {
    const current = readJournalStorage(userId);
    if (!current) return;
    const existing = current.find((item) => item.puzzleId === entry.puzzleId);
    const merged: LocalJournalEntry = {
      ...entry,
      note: entry.note ?? existing?.note ?? "",
      noteRevision: entry.noteRevision ?? existing?.noteRevision ?? 0,
      noteDirty: entry.noteDirty ?? existing?.noteDirty ?? false,
    };
    writeLocalJournal(
      userId,
      [merged, ...current.filter((item) => item.puzzleId !== entry.puzzleId)].sort((a, b) =>
        b.puzzleDate.localeCompare(a.puzzleDate)
      )
    );
  } catch {
    // Storage quota or privacy mode must never interrupt gameplay.
  }
}

/** Keep all outstanding edits even when an account has more than a year of puzzles. */
export function writeLocalJournal(
  userId: string | null | undefined,
  entries: readonly LocalJournalEntry[]
): boolean {
  try {
    const recent = entries.filter((entry, index) => index < JOURNAL_CACHE_LIMIT || entry.noteDirty);
    window.localStorage.setItem(journalStorageKey(userId), JSON.stringify(recent));
    return true;
  } catch {
    return false;
  }
}

export function reconcileJournalEntries(
  local: readonly LocalJournalEntry[],
  cloud: readonly LocalJournalEntry[]
): {
  merged: LocalJournalEntry[];
  pendingUploads: PendingJournalNoteUpload[];
  conflicts: JournalNoteConflict[];
} {
  const byId = new Map<string, LocalJournalEntry>();
  for (const item of local) byId.set(item.puzzleId, item);
  const pendingUploads: PendingJournalNoteUpload[] = [];
  const conflicts: JournalNoteConflict[] = [];

  for (const item of cloud) {
    const prev = byId.get(item.puzzleId);
    const cloudNote = item.note ?? "";
    const cloudRev = item.noteRevision ?? 0;

    if (!prev) {
      byId.set(item.puzzleId, {
        ...item,
        note: cloudNote,
        noteRevision: cloudRev,
        noteDirty: false,
      });
      continue;
    }

    const localNote = prev.note ?? "";
    const localRev = prev.noteRevision ?? 0;
    const localDirty = Boolean(prev.noteDirty || (localRev === 0 && localNote.trim().length > 0));

    if (localDirty && localNote !== cloudNote) {
      if (cloudRev > localRev || (localRev === 0 && cloudNote.trim().length > 0)) {
        conflicts.push({
          puzzleId: item.puzzleId,
          localNote,
          accountNote: cloudNote,
          accountRevision: cloudRev,
        });
        byId.set(item.puzzleId, {
          ...item,
          note: localNote,
          noteRevision: localRev,
          noteDirty: true,
        });
      } else {
        pendingUploads.push({
          puzzleId: item.puzzleId,
          note: localNote,
          expectedRevision: localRev,
        });
        byId.set(item.puzzleId, {
          ...item,
          note: localNote,
          noteRevision: localRev,
          noteDirty: true,
        });
      }
    } else if (localDirty && localNote === cloudNote) {
      byId.set(item.puzzleId, {
        ...item,
        note: cloudNote,
        noteRevision: Math.max(cloudRev, localRev),
        noteDirty: false,
      });
    } else if (cloudRev >= localRev) {
      byId.set(item.puzzleId, {
        ...item,
        note: cloudNote,
        noteRevision: cloudRev,
        noteDirty: false,
      });
    } else {
      byId.set(item.puzzleId, {
        ...item,
        note: localNote,
        noteRevision: localRev,
        noteDirty: false,
      });
    }
  }

  return {
    merged: [...byId.values()].sort((a, b) => b.puzzleDate.localeCompare(a.puzzleDate)),
    pendingUploads,
    conflicts,
  };
}

export function exportJournalText(entries: readonly LocalJournalEntry[]): string {
  if (entries.length === 0) return "Rebuzzle Journal\n\nNo completed puzzles saved yet.";
  const lines = ["Rebuzzle Journal", "================", ""];
  for (const entry of entries) {
    const outcome = entry.won
      ? `Solved in ${entry.attempts} ${entry.attempts === 1 ? "guess" : "guesses"}`
      : "Revealed";
    lines.push(`${entry.puzzleDate} · ${entry.puzzleType.toUpperCase()} · ${outcome}`);
    if (entry.clue) lines.push(`Clue: ${entry.clue}`);
    lines.push(`Answer: ${entry.answer}`);
    if (entry.explanation) lines.push(`Why: ${entry.explanation}`);
    if (entry.note.trim()) lines.push(`Note: ${entry.note.trim()}`);
    lines.push("");
  }
  return lines.join("\n");
}

export function readDailyThought(
  userId: string | null | undefined,
  puzzleId: string | null | undefined,
  expiresAt?: Date | string | null
): string {
  if (typeof window === "undefined" || !puzzleId) return "";
  if (expiresAt) {
    const expiryMs = typeof expiresAt === "string" ? Date.parse(expiresAt) : expiresAt.getTime();
    if (Number.isFinite(expiryMs) && expiryMs <= Date.now()) {
      clearDailyThought(userId, puzzleId);
      return "";
    }
  }
  try {
    return (window.localStorage.getItem(thoughtStorageKey(userId, puzzleId)) ?? "").slice(
      0,
      MAX_THOUGHT_LENGTH
    );
  } catch {
    return "";
  }
}

export function writeDailyThought(
  userId: string | null | undefined,
  puzzleId: string | null | undefined,
  thought: string
): string {
  const clipped = thought.slice(0, MAX_THOUGHT_LENGTH);
  if (typeof window === "undefined" || !puzzleId) return clipped;
  try {
    if (!clipped.trim()) {
      window.localStorage.removeItem(thoughtStorageKey(userId, puzzleId));
    } else {
      window.localStorage.setItem(thoughtStorageKey(userId, puzzleId), clipped);
    }
  } catch {}
  return clipped;
}

/** Only the newly issued guest owns the anonymous thought on this board. */
export function moveAnonymousThoughtToGuest(guestId: string, puzzleId: string): void {
  if (typeof window === "undefined" || !guestId || !puzzleId) return;
  const anonymous = thoughtStorageKey(null, puzzleId);
  const destination = thoughtStorageKey(guestId, puzzleId);
  try {
    const storage = window.localStorage;
    const thought = storage.getItem(anonymous);
    if (!thought || storage.getItem(destination) !== null) return;
    storage.setItem(destination, thought.slice(0, MAX_THOUGHT_LENGTH));
    // Quota errors or a newer edit in another tab must leave the original intact.
    if (storage.getItem(anonymous) === thought) storage.removeItem(anonymous);
  } catch {
    // Storage can be unavailable in private browsing. Never block the guess.
  }
}

export function clearDailyThought(
  userId: string | null | undefined,
  puzzleId: string | null | undefined
): void {
  if (typeof window === "undefined" || !puzzleId) return;
  try {
    window.localStorage.removeItem(thoughtStorageKey(userId, puzzleId));
  } catch {}
}
