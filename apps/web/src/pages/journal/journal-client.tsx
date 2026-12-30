"use client";

import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Cloud,
  Download,
  Eye,
  Lightbulb,
  RefreshCw,
  Smartphone,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { useAuth } from "@/components/AuthProvider";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { PuzzleDisplay } from "@/components/PuzzleDisplay";
import { Button } from "@/components/ui/button";
import {
  exportJournalText,
  type JournalNoteConflict,
  type LocalJournalEntry,
  readLocalJournal,
  reconcileJournalEntries,
  recordLocalJournalEntry,
  updateLocalJournalNote,
} from "@/lib/game/local-journal";
import { getPuzzleTypeName } from "@/lib/puzzleUtils";

export default function JournalClient() {
  const { userId, isGuest, isLoading: authLoading } = useAuth();
  const [entries, setEntries] = useState<LocalJournalEntry[]>([]);
  const [hasPlus, setHasPlus] = useState(false);
  const [syncState, setSyncState] = useState<"local" | "syncing" | "synced" | "offline">("local");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [conflictsById, setConflictsById] = useState<Record<string, JournalNoteConflict>>({});

  const loadJournal = useCallback(async () => {
    const local = readLocalJournal(userId);
    setEntries(local);

    if (!userId || isGuest) {
      setHasPlus(false);
      setSyncState("local");
      return;
    }

    try {
      const plusRes = await fetch("/api/user/plus", {
        credentials: "include",
        cache: "no-store",
      });
      const plusJson = plusRes.ok
        ? ((await plusRes.json()) as { hasPlus?: boolean })
        : { hasPlus: false };
      const plusActive = Boolean(plusJson.hasPlus);
      setHasPlus(plusActive);

      if (!plusActive) {
        setSyncState("local");
        return;
      }

      setSyncState("syncing");
      const cloud: LocalJournalEntry[] = [];
      const seenCursors = new Set<string>();
      let cursor: string | null = null;
      while (true) {
        const params = new URLSearchParams({ limit: "100" });
        if (cursor) params.set("before", cursor);
        const journalRes = await fetch(`/api/user/journal?${params.toString()}`, {
          credentials: "include",
          cache: "no-store",
        });
        if (!journalRes.ok) {
          setSyncState("offline");
          return;
        }
        const journalJson = (await journalRes.json()) as {
          success?: boolean;
          entries?: LocalJournalEntry[];
          nextCursor?: string | null;
        };
        if (Array.isArray(journalJson.entries)) {
          cloud.push(...journalJson.entries);
        }
        const next = journalJson.nextCursor ?? null;
        if (!next || seenCursors.has(next)) break;
        seenCursors.add(next);
        cursor = next;
      }

      const { merged, pendingUploads, conflicts } = reconcileJournalEntries(local, cloud);
      for (const item of merged) {
        recordLocalJournalEntry(userId, { ...item, noteDirty: item.noteDirty });
      }
      const nextConflicts: Record<string, JournalNoteConflict> = {};
      for (const item of conflicts) nextConflicts[item.puzzleId] = item;
      setConflictsById(nextConflicts);
      setEntries(merged);
      setSyncState("synced");

      for (const upload of pendingUploads) {
        try {
          const res = await fetch("/api/user/journal/note", {
            method: "PUT",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(upload),
          });
          if (res.status === 409) {
            const data = (await res.json()) as {
              currentNote?: string;
              currentRevision?: number;
            };
            setConflictsById((prev) => ({
              ...prev,
              [upload.puzzleId]: {
                puzzleId: upload.puzzleId,
                localNote: upload.note,
                accountNote: data.currentNote ?? "",
                accountRevision: data.currentRevision ?? 0,
              },
            }));
            continue;
          }
          if (!res.ok) {
            setSyncState("offline");
            continue;
          }
          const saved = (await res.json()) as { note: string; revision: number };
          setEntries(
            updateLocalJournalNote(userId, upload.puzzleId, saved.note, saved.revision, {
              dirty: false,
            })
          );
          setConflictsById((prev) => {
            if (!(upload.puzzleId in prev)) return prev;
            const next = { ...prev };
            delete next[upload.puzzleId];
            return next;
          });
        } catch {
          setSyncState("offline");
        }
      }
    } catch {
      setSyncState("offline");
    }
  }, [isGuest, userId]);

  useEffect(() => {
    if (authLoading) return;
    void loadJournal();
  }, [authLoading, loadJournal]);

  const handleExport = () => {
    const text = exportJournalText(entries);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `rebuzzle-journal-${new Date().toISOString().slice(0, 10)}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const saveNoteToServer = useCallback(
    async (puzzleId: string, note: string, expectedRevision: number) => {
      if (!hasPlus || !userId || isGuest) return;
      try {
        const res = await fetch("/api/user/journal/note", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ puzzleId, note, expectedRevision }),
        });
        if (res.status === 409) {
          const data = (await res.json()) as {
            currentNote?: string;
            currentRevision?: number;
          };
          setConflictsById((prev) => ({
            ...prev,
            [puzzleId]: {
              puzzleId,
              localNote: note,
              accountNote: data.currentNote ?? "",
              accountRevision: data.currentRevision ?? 0,
            },
          }));
          return;
        }
        if (!res.ok) {
          setSyncState("offline");
          return;
        }
        const saved = (await res.json()) as { note: string; revision: number };
        const updated = updateLocalJournalNote(userId, puzzleId, saved.note, saved.revision, {
          dirty: false,
        });
        setEntries(updated);
        setConflictsById((prev) => {
          if (!(puzzleId in prev)) return prev;
          const next = { ...prev };
          delete next[puzzleId];
          return next;
        });
        setSyncState("synced");
      } catch {
        setSyncState("offline");
      }
    },
    [hasPlus, isGuest, userId]
  );

  const selectedEntry = entries.find((item) => item.puzzleId === selectedId) ?? null;

  if (selectedEntry) {
    return (
      <Layout>
        <JournalStudyView
          conflict={conflictsById[selectedEntry.puzzleId] ?? null}
          entry={selectedEntry}
          hasPlus={hasPlus && !isGuest}
          onBack={() => setSelectedId(null)}
          onNoteChange={(nextNote) => {
            const clipped = nextNote.slice(0, 10_000);
            const updated = updateLocalJournalNote(
              userId,
              selectedEntry.puzzleId,
              clipped,
              selectedEntry.noteRevision,
              { dirty: true }
            );
            setEntries(updated);
          }}
          onNoteCommit={(nextNote) => {
            if (conflictsById[selectedEntry.puzzleId]) return;
            void saveNoteToServer(
              selectedEntry.puzzleId,
              nextNote.slice(0, 10_000),
              selectedEntry.noteRevision
            );
          }}
          onResolveConflict={(choice) => {
            const activeConflict = conflictsById[selectedEntry.puzzleId];
            if (!activeConflict) return;
            setConflictsById((prev) => {
              const next = { ...prev };
              delete next[activeConflict.puzzleId];
              return next;
            });
            if (choice === "account") {
              setEntries(
                updateLocalJournalNote(
                  userId,
                  activeConflict.puzzleId,
                  activeConflict.accountNote,
                  activeConflict.accountRevision,
                  { dirty: false }
                )
              );
              return;
            }
            const resolvedNote =
              choice === "combine"
                ? [activeConflict.localNote, activeConflict.accountNote]
                    .filter((part) => part.trim().length > 0)
                    .join("\n\n")
                    .slice(0, 10_000)
                : activeConflict.localNote;
            const baseRev = activeConflict.accountRevision;
            setEntries(
              updateLocalJournalNote(userId, activeConflict.puzzleId, resolvedNote, baseRev, {
                dirty: true,
              })
            );
            void saveNoteToServer(activeConflict.puzzleId, resolvedNote, baseRev);
          }}
        />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-8 px-4 py-12 md:px-6 md:py-16">
        <PageHeader
          description="Keep the moments when it clicked. Study completed boards without spoilers and jot down how you solved them."
          eyebrow="Your Aha Collection"
          title="Journal."
        />

        {/* Sync & Export toolbar sheet */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5"
          data-testid="journalSyncStatus"
        >
          <div className="flex items-center gap-2.5 text-muted-foreground text-xs">
            {syncState === "synced" ? (
              <>
                <Cloud aria-hidden className="size-4 shrink-0 text-success" />
                <span>Synced with your Rebuzzle Plus account across Web and iOS.</span>
              </>
            ) : syncState === "offline" ? (
              <>
                <RefreshCw aria-hidden className="size-4 shrink-0 text-warning" />
                <span>Notes are safe on this browser. Reconnect to sync with your account.</span>
              </>
            ) : (
              <>
                <Smartphone aria-hidden className="size-4 shrink-0 text-subtle" />
                <span>
                  Completed puzzles save locally on this browser. Cloud journal sync unlocks with
                  account-linked Rebuzzle Plus.
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {syncState === "offline" ? (
              <Button
                data-testid="retryJournalSync"
                onClick={() => void loadJournal()}
                size="sm"
                type="button"
                variant="outline"
              >
                Retry sync
              </Button>
            ) : null}
            {entries.length > 0 ? (
              <Button
                data-testid="exportJournalButton"
                onClick={handleExport}
                size="sm"
                type="button"
                variant="outline"
              >
                <Download aria-hidden className="mr-1.5 size-4" />
                Export journal
              </Button>
            ) : null}
          </div>
        </div>

        {entries.length === 0 ? (
          <div className="rounded-xl border border-border border-dashed bg-card px-6 py-12 text-center">
            <BookOpen aria-hidden className="mx-auto size-7 text-subtle" />
            <h2 className="mt-3 font-semibold text-base text-foreground">
              Your first page is waiting
            </h2>
            <p className="mx-auto mt-1 max-w-md text-muted-foreground text-sm">
              Complete today’s puzzle to start your journal. Every connection has a place here,
              solved or revealed.
            </p>
            <Button asChild className="mt-5" size="sm">
              <Link href="/">Play today’s puzzle</Link>
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {entries.map((entry) => {
              const typeLabel =
                entry.puzzleType === "rebus" || !entry.puzzleType
                  ? "Rebus"
                  : getPuzzleTypeName(entry.puzzleType);
              return (
                <button
                  className="focus-ring flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-inset/60"
                  data-testid="journalEntry"
                  key={entry.puzzleId}
                  onClick={() => setSelectedId(entry.puzzleId)}
                  type="button"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-mono text-muted-foreground text-xs">
                      {entry.puzzleDate} · {typeLabel}
                    </p>
                    <p className="font-semibold text-base text-foreground">
                      {entry.won ? "Solved" : "Solution revealed"}
                    </p>
                    <p className="truncate text-muted-foreground text-xs">
                      {entry.attempts} {entry.attempts === 1 ? "guess" : "guesses"} · Study again
                      {entry.note.trim() ? " · Note saved" : ""}
                      {conflictsById[entry.puzzleId] ? (
                        <span className="text-warning"> · Sync conflict</span>
                      ) : null}
                    </p>
                  </div>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-subtle" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}

function JournalStudyView({
  entry,
  hasPlus,
  conflict,
  onBack,
  onNoteChange,
  onNoteCommit,
  onResolveConflict,
}: {
  entry: LocalJournalEntry;
  hasPlus: boolean;
  conflict: JournalNoteConflict | null;
  onBack: () => void;
  onNoteChange: (note: string) => void;
  onNoteCommit: (note: string) => void;
  onResolveConflict: (choice: "device" | "account" | "combine") => void;
}) {
  const [revealedHintCount, setRevealedHintCount] = useState(0);
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const debounceTimer = useRef<number | null>(null);
  const hints = (entry.hints ?? []).filter((hint) => hint.trim().length > 0);

  useEffect(() => {
    return () => {
      if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current);
    };
  }, []);

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 md:px-6 md:py-14">
      <div>
        <button
          className="focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 font-medium text-muted-foreground text-sm transition-colors hover:bg-inset hover:text-foreground"
          onClick={onBack}
          type="button"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Back to journal
        </button>
      </div>

      <header className="space-y-1">
        <p className="eyebrow">{entry.puzzleDate}</p>
        <h1 className="font-semibold text-2xl text-foreground tracking-[-0.03em]">Study puzzle</h1>
        <p className="text-muted-foreground text-xs">
          Unscored study · revisiting this clue never changes your daily streak or rewards.
        </p>
      </header>

      <div className="flex min-h-56 items-center justify-center rounded-2xl border border-border bg-card p-6">
        <PuzzleDisplay
          puzzle={entry.clue}
          puzzleType={entry.puzzleType}
          size="large"
          visual={entry.visual}
        />
      </div>

      {/* Hints */}
      <section className="space-y-3">
        <h2 className="font-semibold text-foreground text-sm">Your hints</h2>
        {hints.length === 0 ? (
          <p className="text-muted-foreground text-xs" data-testid="journalStudyNoHints">
            Original hints weren’t saved for this puzzle. You can still reveal the answer and
            explanation below.
          </p>
        ) : (
          <>
            {revealedHintCount > 0 ? (
              <ol className="space-y-2">
                {hints.slice(0, revealedHintCount).map((hint, idx) => (
                  <li
                    className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3.5 text-sm"
                    data-testid={`journalStudyHint.${idx + 1}`}
                    key={`${idx + 1}-${hint}`}
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-inset font-mono font-semibold text-foreground text-xs">
                      {idx + 1}
                    </span>
                    <span className="text-foreground">{hint}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-muted-foreground text-xs">
                Give the clue a fresh read before revealing a hint.
              </p>
            )}
            {revealedHintCount < hints.length ? (
              <Button
                className="w-full"
                data-testid="revealJournalHint"
                onClick={() => setRevealedHintCount((count) => Math.min(hints.length, count + 1))}
                type="button"
                variant="outline"
              >
                <Lightbulb aria-hidden className="mr-1.5 size-4" />
                Reveal hint {revealedHintCount + 1}
              </Button>
            ) : null}
          </>
        )}
      </section>

      {answerRevealed ? (
        <div className="space-y-6">
          <section className="rounded-xl border border-border bg-card p-5">
            <p className="eyebrow">The answer</p>
            <p
              className="mt-1.5 font-semibold text-2xl text-foreground tracking-[-0.03em]"
              data-testid="journalStudyAnswer"
            >
              {entry.answer}
            </p>
            {entry.explanation ? (
              <p
                className="mt-2 text-muted-foreground text-sm leading-relaxed"
                data-testid="journalStudyExplanation"
              >
                {entry.explanation}
              </p>
            ) : null}
          </section>

          <section className="space-y-2.5">
            <label className="block font-semibold text-foreground text-sm" htmlFor="journal-note">
              What made it click?
            </label>
            <textarea
              className="min-h-32 w-full rounded-xl border border-border bg-card p-3.5 text-base text-foreground focus-ring md:text-sm"
              data-testid="journalNote"
              id="journal-note"
              maxLength={10_000}
              onBlur={(event) => {
                if (debounceTimer.current !== null) {
                  window.clearTimeout(debounceTimer.current);
                  debounceTimer.current = null;
                }
                onNoteCommit(event.target.value);
              }}
              onChange={(event) => {
                const value = event.target.value;
                onNoteChange(value);
                if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current);
                debounceTimer.current = window.setTimeout(() => onNoteCommit(value), 900);
              }}
              placeholder="A thought to keep…"
              value={entry.note}
            />
            <p className="text-muted-foreground text-xs">
              {hasPlus
                ? "Saved on this browser and synced with your Rebuzzle Plus account."
                : "Saved on this browser. Unlock account-linked Rebuzzle Plus to sync notes across devices."}
            </p>
          </section>

          {conflict ? (
            <section
              className="space-y-3 rounded-xl border border-warning/40 bg-card p-5"
              data-testid={`journalConflict.${conflict.puzzleId}`}
            >
              <h3 className="font-semibold text-foreground text-sm">
                This note changed on another device
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-inset p-3">
                  <p className="eyebrow">This browser</p>
                  <p className="mt-1 line-clamp-4 text-muted-foreground text-xs">
                    {conflict.localNote || "No note"}
                  </p>
                </div>
                <div className="rounded-lg bg-inset p-3">
                  <p className="eyebrow">Your account</p>
                  <p className="mt-1 line-clamp-4 text-muted-foreground text-xs">
                    {conflict.accountNote || "No note"}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => onResolveConflict("device")}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Keep this browser
                </Button>
                <Button
                  onClick={() => onResolveConflict("account")}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Use account version
                </Button>
                <Button onClick={() => onResolveConflict("combine")} size="sm" type="button">
                  Combine both notes
                </Button>
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <Button
          data-testid="revealJournalAnswer"
          onClick={() => setAnswerRevealed(true)}
          type="button"
        >
          <Eye aria-hidden className="mr-1.5 size-4" />
          Reveal answer and explanation
        </Button>
      )}
    </div>
  );
}
