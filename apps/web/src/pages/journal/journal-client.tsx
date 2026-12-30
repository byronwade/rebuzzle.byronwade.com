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
import { useEffect, useRef, useState } from "react";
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
} from "@/lib/game/local-journal";
import { getPuzzleTypeName } from "@/lib/puzzleUtils";
import { combineNotes, createJournalSync, emptyJournal } from "./journal-sync";

export default function JournalClient() {
  const { userId, isGuest, isLoading: authLoading } = useAuth();
  if (authLoading)
    return (
      <Layout>
        <p role="status" className="mx-auto max-w-3xl p-6">
          Loading journal…
        </p>
      </Layout>
    );
  return (
    <PlayerJournal key={JSON.stringify([userId, isGuest])} userId={userId} isGuest={isGuest} />
  );
}

function PlayerJournal({ userId, isGuest }: { userId: string | null; isGuest: boolean }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [{ entries, hasPlus, syncState, conflicts, storageFailed }, setJournal] =
    useState(emptyJournal);
  const journal = useRef<ReturnType<typeof createJournalSync> | null>(null);
  useEffect(() => {
    const editor = createJournalSync(userId, isGuest, setJournal);
    journal.current = editor;
    void editor.load();
    return () => {
      editor.dispose();
      journal.current = null;
    };
  }, [userId, isGuest]);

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

  const selectedEntry = entries.find((item) => item.puzzleId === selectedId) ?? null;

  if (selectedEntry) {
    return (
      <Layout>
        <JournalStudyView
          conflict={conflicts.get(selectedEntry.puzzleId) ?? null}
          entry={selectedEntry}
          hasPlus={hasPlus && !isGuest}
          storageFailed={storageFailed}
          offline={syncState === "offline"}
          onBack={() => {
            journal.current?.commit(selectedEntry.puzzleId);
            setSelectedId(null);
          }}
          onNoteChange={(value) => journal.current?.edit(selectedEntry.puzzleId, value)}
          onNoteCommit={() => journal.current?.commit(selectedEntry.puzzleId)}
          onResolveConflict={(choice) => journal.current?.resolve(selectedEntry.puzzleId, choice)}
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
            {storageFailed ? (
              <span>Browser storage is unavailable. Export your journal before leaving.</span>
            ) : syncState === "syncing" ? (
              <span>Syncing notes…</span>
            ) : conflicts.size ? (
              <span>Open notes marked “Sync conflict” to choose which version to keep.</span>
            ) : syncState === "synced" ? (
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
                onClick={() => void journal.current?.load()}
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
            <Button asChild className="mt-5" variant="brand">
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
                      {conflicts.has(entry.puzzleId) ? (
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
  storageFailed,
  offline,
  onBack,
  onNoteChange,
  onNoteCommit,
  onResolveConflict,
}: {
  entry: LocalJournalEntry;
  hasPlus: boolean;
  conflict: JournalNoteConflict | null;
  storageFailed: boolean;
  offline: boolean;
  onBack: () => void;
  onNoteChange: (note: string) => void;
  onNoteCommit: () => void;
  onResolveConflict: (choice: "device" | "account" | "combine") => void;
}) {
  const [revealedHintCount, setRevealedHintCount] = useState(0);
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const debounceTimer = useRef<number | null>(null);
  const combinedTooLong =
    conflict && combineNotes(entry.note, conflict.accountNote).length > 10_000;
  const hints = (entry.hints ?? []).filter((hint) => hint.trim().length > 0);

  useEffect(() => {
    return () => {
      if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current);
    };
  }, []);

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-5 md:space-y-6 md:px-6 md:py-14">
      <div>
        <button
          className="focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 font-medium text-muted-foreground text-sm transition-colors hover:bg-inset hover:text-foreground"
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

      <div className="flex min-h-44 items-center justify-center rounded-2xl border border-border bg-card p-4 md:min-h-56 md:p-6">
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
              onBlur={() => {
                if (debounceTimer.current !== null) {
                  window.clearTimeout(debounceTimer.current);
                  debounceTimer.current = null;
                }
                onNoteCommit();
              }}
              onChange={(event) => {
                const value = event.target.value;
                onNoteChange(value);
                if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current);
                debounceTimer.current = window.setTimeout(onNoteCommit, 900);
              }}
              placeholder="A thought to keep…"
              value={entry.note}
            />
            <p className="text-muted-foreground text-xs">
              {storageFailed && (entry.noteDirty || !hasPlus)
                ? "Browser storage is unavailable. Copy this draft before leaving."
                : conflict
                  ? "Choose which version to keep below."
                  : offline
                    ? "Saved in this browser. Retry sync from the journal."
                    : hasPlus && entry.noteDirty
                      ? "Saving changes…"
                      : hasPlus
                        ? "Synced with your Rebuzzle Plus account."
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
                    {entry.note || "No note"}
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
                <Button
                  disabled={Boolean(combinedTooLong)}
                  onClick={() => onResolveConflict("combine")}
                  size="sm"
                  type="button"
                >
                  Combine both notes
                </Button>
                {combinedTooLong && (
                  <p className="text-sm">
                    The combined note is over 10,000 characters. Shorten your draft to combine both
                    notes.
                  </p>
                )}
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <Button
          className="min-h-11 w-full whitespace-normal py-2 sm:w-auto"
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
