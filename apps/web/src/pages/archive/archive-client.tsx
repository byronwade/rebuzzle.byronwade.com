"use client";

import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Eye,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { useAuth } from "@/components/AuthProvider";
import { DifficultyBadge } from "@/components/DifficultyBadge";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { PuzzleDisplay } from "@/components/PuzzleDisplay";
import { Button } from "@/components/ui/button";
import type { GuessReaction } from "@/lib/game/reactions";
import type { PuzzleVisual } from "@/lib/gameSettings";
import { useLazyGuest } from "@/lib/hooks/useLazyGuest";
import { getPuzzleTypeName } from "@/lib/puzzleUtils";
import { cn } from "@/lib/utils";

interface ArchivePuzzle {
  id: string;
  puzzle: string;
  rebusPuzzle?: string;
  puzzleType?: string;
  difficulty?: number;
  hints?: string[];
  date?: string;
  visual?: PuzzleVisual;
}

interface PracticeGuessTurn {
  attemptNumber: number;
  text: string;
  correct: boolean;
  reaction?: GuessReaction;
  eveReply?: string;
}

export default function ArchiveClient() {
  const { userId, isGuest, isLoading: authLoading } = useAuth();
  const { ensureGuest } = useLazyGuest();
  const [hasPlus, setHasPlus] = useState(false);
  const [plusChecked, setPlusChecked] = useState(false);
  const [freeSample, setFreeSample] = useState<ArchivePuzzle | null>(null);
  const [puzzles, setPuzzles] = useState<ArchivePuzzle[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Each replay owns its answers, reveal and streaming replies. A delayed
  // response can only update the instance that requested it.
  const [roundNumber, setRoundNumber] = useState(0);
  const [activePuzzle, setActivePuzzle] = useState<{
    puzzle: ArchivePuzzle;
    isFreeSample: boolean;
  } | null>(null);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let activeUser = userId;
      if (!activeUser) {
        const created = await ensureGuest().catch(() => null);
        activeUser = created?.userId ?? null;
      }

      let plusActive = false;
      if (activeUser) {
        const plusRes = await fetch("/api/user/plus", {
          credentials: "include",
          cache: "no-store",
        });
        if (plusRes.ok) {
          const plusJson = (await plusRes.json()) as { hasPlus?: boolean };
          plusActive = Boolean(plusJson.hasPlus);
        }
      }
      setHasPlus(plusActive);
      setPlusChecked(true);

      if (plusActive) {
        const archiveRes = await fetch("/api/puzzles/archive", {
          credentials: "include",
          cache: "no-store",
        });
        if (!archiveRes.ok) throw new Error("Unable to load puzzle archive.");
        const archiveJson = (await archiveRes.json()) as {
          items?: ArchivePuzzle[];
          nextCursor?: string | null;
        };
        setPuzzles(Array.isArray(archiveJson.items) ? archiveJson.items : []);
        setNextCursor(archiveJson.nextCursor ?? null);
      } else {
        const sampleRes = await fetch("/api/puzzles/practice/sample", {
          credentials: "include",
          cache: "no-store",
        });
        if (sampleRes.status === 404 || sampleRes.status === 401) {
          setFreeSample(null);
        } else if (!sampleRes.ok) {
          throw new Error("Unable to load the sample puzzle.");
        } else {
          const sampleJson = (await sampleRes.json()) as ArchivePuzzle;
          setFreeSample(sampleJson);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the puzzle archive.");
    } finally {
      setLoading(false);
    }
  }, [ensureGuest, userId]);

  useEffect(() => {
    if (authLoading) return;
    void bootstrap();
  }, [authLoading, bootstrap]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(`/api/puzzles/archive?cursor=${encodeURIComponent(nextCursor)}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Could not load more puzzles.");
      const json = (await res.json()) as { items?: ArchivePuzzle[]; nextCursor?: string | null };
      const incoming = Array.isArray(json.items) ? json.items : [];
      setPuzzles((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...incoming.filter((item) => !seen.has(item.id))];
      });
      setNextCursor(json.nextCursor ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more puzzles.");
    } finally {
      setLoadingMore(false);
    }
  };

  if (activePuzzle) {
    return (
      <Layout>
        <PracticeRoundView
          hasPlus={hasPlus}
          isFreeSample={activePuzzle.isFreeSample}
          key={roundNumber}
          onBack={() => setActivePuzzle(null)}
          onRestart={() => setRoundNumber((round) => round + 1)}
          puzzle={activePuzzle.puzzle}
        />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-8 px-4 py-12 md:px-6 md:py-16">
        <PageHeader
          description="Replay past daily boards with three fresh guesses and progressive hints. Your daily result, streak, and medals stay untouched."
          eyebrow="The Rebuzzle Archive"
          title="Take another look."
        />

        <div className="flex items-center gap-2 rounded-xl border border-border bg-inset/70 px-4 py-3 text-xs text-muted-foreground">
          <Sparkles aria-hidden className="size-4 shrink-0 text-warning" />
          <span>Unscored practice · three fresh guesses on every past daily board.</span>
        </div>

        {loading && !plusChecked ? (
          <div
            className="flex min-h-40 items-center justify-center rounded-xl border border-border bg-card p-8 text-muted-foreground text-sm"
            data-testid="archiveLoading"
          >
            <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />
            Finding past puzzles…
          </div>
        ) : error ? (
          <div className="space-y-3 rounded-xl border border-border bg-card p-5">
            <p className="text-foreground text-sm">{error}</p>
            <Button onClick={() => void bootstrap()} size="sm" type="button" variant="outline">
              Try again
            </Button>
          </div>
        ) : hasPlus ? (
          puzzles.length === 0 ? (
            <div
              className="rounded-xl border border-border border-dashed bg-card p-8 text-center"
              data-testid="archiveEmpty"
            >
              <p className="font-medium text-foreground text-base">The archive is warming up</p>
              <p className="mt-1 text-muted-foreground text-sm">
                Earlier daily puzzles appear here as soon as a new day begins.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                {puzzles.map((puzzle) => {
                  const typeLabel =
                    puzzle.puzzleType === "rebus" || !puzzle.puzzleType
                      ? "Rebus"
                      : getPuzzleTypeName(puzzle.puzzleType);
                  return (
                    <button
                      className="focus-ring flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-inset/60"
                      data-testid={`archivePuzzle.${puzzle.id}`}
                      key={puzzle.id}
                      onClick={() => setActivePuzzle({ puzzle, isFreeSample: false })}
                      type="button"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="font-mono text-muted-foreground text-xs">
                          {puzzle.date ?? "Past daily"}
                        </p>
                        <p className="font-semibold text-base text-foreground">{typeLabel}</p>
                        <p className="text-muted-foreground text-xs">
                          Difficulty {puzzle.difficulty ?? 5} of 10 · Three fresh guesses
                        </p>
                      </div>
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-inset text-foreground">
                        <ArrowUpRight aria-hidden className="size-4" />
                      </span>
                    </button>
                  );
                })}
              </div>

              {nextCursor ? (
                <Button
                  className="w-full"
                  data-testid="loadMoreArchive"
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                  type="button"
                  variant="outline"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />
                      Loading more puzzles…
                    </>
                  ) : (
                    "Load more puzzles"
                  )}
                </Button>
              ) : null}
            </div>
          )
        ) : (
          <div className="space-y-6">
            <section
              aria-labelledby="free-sample-heading"
              className="rounded-xl border border-border bg-card p-5 sm:p-6"
            >
              <div className="flex items-center gap-1.5 font-medium text-warning text-xs">
                <Sparkles aria-hidden className="size-3.5" />
                <span id="free-sample-heading">One free sample</span>
              </div>
              <p className="mt-1.5 text-muted-foreground text-sm">
                Take a fresh look at a past daily. Three guesses, progressive hints, and no effect
                on today’s score.
              </p>

              {freeSample ? (
                <button
                  className="focus-ring mt-4 flex w-full items-center justify-between gap-4 rounded-xl border border-border bg-inset/60 p-4 text-left transition-colors hover:bg-inset"
                  data-testid="archiveFreeSample"
                  onClick={() => setActivePuzzle({ puzzle: freeSample, isFreeSample: true })}
                  type="button"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-mono text-muted-foreground text-xs">
                      {freeSample.date ?? "Past daily"}
                    </p>
                    <p className="font-semibold text-foreground text-lg">
                      {freeSample.puzzleType === "rebus" || !freeSample.puzzleType
                        ? "Rebus"
                        : getPuzzleTypeName(freeSample.puzzleType)}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      Difficulty {freeSample.difficulty ?? 5} of 10 · Play free
                    </p>
                  </div>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-2xs">
                    <ArrowRight aria-hidden className="size-4" />
                  </span>
                </button>
              ) : (
                <div
                  className="mt-4 rounded-xl border border-border border-dashed p-5 text-muted-foreground text-sm"
                  data-testid="archiveSampleEmpty"
                >
                  No sample puzzle is ready yet. Check back once an earlier daily puzzle has been
                  published.
                </div>
              )}
            </section>

            <section
              aria-labelledby="plus-archive-heading"
              className="rounded-xl border border-border bg-card p-5 sm:p-6"
              data-testid="archivePlusUpsell"
            >
              <h2 className="font-semibold text-base text-foreground" id="plus-archive-heading">
                The rest is yours with Rebuzzle Plus
              </h2>
              <p className="mt-1.5 text-muted-foreground text-sm leading-relaxed">
                Unlock Rebuzzle Plus once in the iOS app while signed into your Rebuzzle account and
                your full puzzle archive and synced journal unlock automatically on the web too.
              </p>
              {isGuest || !userId ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <Link href="/login">Sign in to linked account</Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/signup">Create free account</Link>
                  </Button>
                </div>
              ) : (
                <p className="mt-3 font-mono text-muted-foreground text-xs">
                  Signed in · Restore purchases in Rebuzzle for iOS to sync Plus to this account.
                </p>
              )}
            </section>
          </div>
        )}
      </div>
    </Layout>
  );
}

function PracticeRoundView({
  puzzle,
  isFreeSample,
  hasPlus,
  onBack,
  onRestart,
}: {
  puzzle: ArchivePuzzle;
  isFreeSample: boolean;
  hasPlus: boolean;
  onBack: () => void;
  onRestart: () => void;
}) {
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const draftRevision = useRef(0);
  const [turns, setTurns] = useState<PracticeGuessTurn[]>([]);
  const [roundToken, setRoundToken] = useState<string | undefined>(undefined);
  const [revealedHintCount, setRevealedHintCount] = useState(0);
  const [state, setState] = useState<"playing" | "solved" | "outOfGuesses" | "revealed">("playing");
  const [solution, setSolution] = useState<{ answer: string; explanation: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [outOfSync, setOutOfSync] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hints = (puzzle.hints ?? []).filter((hint) => hint.trim().length > 0);
  const attemptsLeft = Math.max(0, 3 - turns.length);
  const typeLabel =
    puzzle.puzzleType === "rebus" || !puzzle.puzzleType
      ? "Rebus"
      : getPuzzleTypeName(puzzle.puzzleType);

  const streamPracticeQuip = async (attemptNumber: number, guess: string, tier: string) => {
    if (!hasPlus) return;
    try {
      const response = await fetch("/api/puzzles/quip", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          puzzleId: puzzle.id,
          guess,
          tier,
          mode: "practice",
        }),
      });
      if (!response.ok || !response.body) return;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
      }
      const complete = (text + decoder.decode()).trim();
      if (complete) {
        setTurns((prev) =>
          prev.map((turn) =>
            turn.attemptNumber === attemptNumber ? { ...turn, eveReply: complete } : turn
          )
        );
      }
    } catch {
      // Optional practice riff.
    }
  };

  const submitGuess = async () => {
    const guess = draft.trim();
    if (busy || outOfSync || state !== "playing") return;
    if (!guess) {
      setError("Write your answer first, then check it.");
      return;
    }
    if (guess.length > 200) {
      setError("Keep your answer to 200 characters or fewer.");
      return;
    }

    const attemptNumber = turns.length + 1;
    const submittedRevision = draftRevision.current;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/puzzles/practice/guess", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          puzzleId: puzzle.id,
          guess,
          attemptNumber,
          ...(roundToken ? { roundToken } : {}),
        }),
      });
      if (res.status === 409) {
        setOutOfSync(true);
        setError(
          "This practice round fell out of sync. Start the round again to continue practicing."
        );
        return;
      }
      const json = (await res.json()) as {
        success?: boolean;
        correct?: boolean;
        attemptNumber?: number;
        gameOver?: boolean;
        reaction?: GuessReaction;
        roundToken?: string;
        answer?: string;
        explanation?: string;
        error?: string;
      };
      if (!res.ok || !json.success) {
        setError(json.error || "Unable to check this guess.");
        return;
      }

      const confirmedAttempt = json.attemptNumber ?? attemptNumber;
      setTurns((prev) => [
        ...prev,
        {
          attemptNumber: confirmedAttempt,
          text: guess,
          correct: Boolean(json.correct),
          reaction: json.reaction,
        },
      ]);
      if (draftRevision.current === submittedRevision) setDraft("");
      setRoundToken(json.roundToken);

      if (json.correct) {
        setState("solved");
        setSolution({
          answer: json.answer ?? guess,
          explanation: json.explanation ?? "",
        });
      } else if (json.gameOver || confirmedAttempt >= 3) {
        setState("outOfGuesses");
      }

      if (json.reaction?.tier) {
        void streamPracticeQuip(confirmedAttempt, guess, json.reaction.tier);
      }
    } catch {
      setError("Network error while checking your practice guess.");
    } finally {
      setBusy(false);
    }
  };

  const revealSolution = async () => {
    if (busy || state !== "outOfGuesses" || !roundToken) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/puzzles/practice/reveal", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ puzzleId: puzzle.id, roundToken }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        answer?: string;
        explanation?: string;
        error?: string;
      };
      if (!res.ok || !json.success || !json.answer) {
        setError(json.error || "Unable to reveal this solution.");
        return;
      }
      setSolution({ answer: json.answer, explanation: json.explanation ?? "" });
      setState("revealed");
      setRoundToken(undefined);
    } catch {
      setError("Network error while revealing the solution.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 md:px-6 md:py-14">
      <div>
        <button
          className="focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 font-medium text-muted-foreground text-sm transition-colors hover:bg-inset hover:text-foreground"
          onClick={onBack}
          type="button"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Back to archive
        </button>
      </div>

      <header className="space-y-2">
        <p className="eyebrow">
          {isFreeSample ? "FREE ARCHIVE SAMPLE" : (puzzle.date ?? "PAST DAILY")}
        </p>
        <h1 className="font-semibold text-3xl text-foreground tracking-[-0.04em]">
          {state === "solved" ? "Aha, again." : "A fresh look."}
        </h1>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-medium text-foreground text-sm">{typeLabel}</span>
          <DifficultyBadge difficulty={puzzle.difficulty} size="sm" />
          <span
            className="rounded-full bg-inset px-2.5 py-0.5 font-medium text-muted-foreground text-xs"
            data-testid="practiceUnscored"
          >
            {isFreeSample ? "Sample · unscored" : "Practice · unscored"}
          </span>
        </div>
      </header>

      <div className="flex min-h-56 items-center justify-center rounded-2xl border border-border bg-card p-6">
        <PuzzleDisplay
          puzzle={puzzle.puzzle || puzzle.rebusPuzzle || ""}
          puzzleType={puzzle.puzzleType}
          size="large"
          visual={puzzle.visual}
        />
      </div>

      {solution ? (
        <section
          aria-label="Practice solution"
          className="rounded-xl border border-border bg-card p-5"
          data-testid="practiceSolutionCard"
        >
          <p className="eyebrow">{state === "solved" ? "YOU FOUND IT" : "THE SOLUTION"}</p>
          <p
            className="mt-1.5 font-semibold text-2xl text-foreground tracking-[-0.03em]"
            data-testid="practiceSolutionAnswer"
          >
            {solution.answer}
          </p>
          {solution.explanation ? (
            <p className="mt-2 text-muted-foreground text-sm leading-relaxed">
              {solution.explanation}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Guesses */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-foreground text-sm">Your guesses</h2>
          {state === "playing" ? (
            <span
              className="font-mono text-muted-foreground text-xs tabular-nums"
              data-testid="practiceAttemptsRemaining"
            >
              {attemptsLeft} left
            </span>
          ) : null}
        </div>

        {turns.length > 0 ? (
          <ul className="space-y-2">
            {turns.map((turn) => (
              <li
                className={cn(
                  "rounded-xl border px-4 py-3",
                  turn.correct ? "border-success/35 bg-success/[0.06]" : "border-border bg-card"
                )}
                key={turn.attemptNumber}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground text-sm">{turn.text}</span>
                  <span
                    className={cn(
                      "font-mono text-xs",
                      turn.correct ? "font-semibold text-success" : "text-muted-foreground"
                    )}
                  >
                    {turn.correct ? "Aha" : `Guess ${turn.attemptNumber} of 3`}
                  </span>
                </div>
                <p className="mt-1 text-muted-foreground text-xs">
                  {turn.correct
                    ? "You found the connection."
                    : (turn.reaction?.line ?? "Try looking at the clue from a fresh angle.")}
                </p>
                {turn.eveReply ? (
                  <p className="mt-1.5 font-medium text-brand text-xs">Eve · {turn.eveReply}</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-xs">
            Three fresh guesses. Your daily streak and points never change in practice.
          </p>
        )}

        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}

        {state === "playing" && !outOfSync ? (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void submitGuess();
            }}
          >
            <input
              aria-label="Practice answer"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-card px-3.5 text-base text-foreground focus-ring md:text-sm"
              data-testid="practiceAnswerField"
              maxLength={200}
              onChange={(event) => {
                draftRevision.current++;
                setDraft(event.target.value);
              }}
              placeholder="Write your guess…"
              ref={input}
              type="text"
              value={draft}
            />
            <Button
              aria-busy={busy}
              aria-label="Check"
              className="min-h-11 min-w-24 px-5"
              data-testid="checkPracticeAnswer"
              disabled={busy}
              onMouseDown={(event) => {
                if (document.activeElement === input.current) event.preventDefault();
              }}
              type="submit"
            >
              {busy ? (
                <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
              ) : (
                "Check"
              )}
            </Button>
          </form>
        ) : null}

        {outOfSync ? (
          <Button
            data-testid="restartOutOfSyncPracticeRound"
            onClick={onRestart}
            size="sm"
            type="button"
          >
            <RotateCcw aria-hidden className="mr-1.5 size-4" />
            Start this round again
          </Button>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {state === "outOfGuesses" ? (
            <Button
              aria-busy={busy}
              data-testid="revealPracticeSolution"
              disabled={busy}
              onClick={() => void revealSolution()}
              type="button"
            >
              {busy ? (
                <Loader2
                  aria-hidden
                  className="mr-1.5 size-4 animate-spin motion-reduce:animate-none"
                />
              ) : (
                <Eye aria-hidden className="mr-1.5 size-4" />
              )}
              Show the solution
            </Button>
          ) : null}
          {state !== "playing" ? (
            <Button
              data-testid="restartPracticeRound"
              onClick={onRestart}
              type="button"
              variant="outline"
            >
              <RotateCcw aria-hidden className="mr-1.5 size-4" />
              Play this clue again
            </Button>
          ) : null}
        </div>
      </section>

      {/* Progressive Hints */}
      <section className="space-y-3 border-border border-t pt-5">
        <h2 className="font-semibold text-foreground text-sm">A gentle nudge</h2>
        {hints.length === 0 ? (
          <p className="text-muted-foreground text-xs">
            No hints were saved for this puzzle. You can still play or reveal the solution.
          </p>
        ) : (
          <>
            {revealedHintCount > 0 ? (
              <ol className="space-y-2">
                {hints.slice(0, revealedHintCount).map((hint, idx) => (
                  <li
                    className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3.5 text-sm"
                    data-testid={`practiceHint.${idx + 1}`}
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
                Give the clue a fresh read before revealing your first hint.
              </p>
            )}

            {revealedHintCount < hints.length ? (
              <Button
                className="w-full"
                data-testid="revealPracticeHint"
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
    </div>
  );
}
