"use client";

import { Check, Flame, Lock, Trophy } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { useAuth } from "@/components/AuthProvider";
import { DailySolvePulseCard } from "@/components/daily-parity-controls-client";
import { EnhancedShareButton } from "@/components/EnhancedShareButton";
import lazyComponent from "@/components/LazyComponent";
import { RewardsPlaceholder, RewardsUnavailable } from "@/components/progression/rewards-states";
import { Button } from "@/components/ui/button";
import { WordleStatsPanel } from "@/components/WordleStatsPanel";
import { getStreakTease } from "@/lib/game/streak-tease";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";

const loadRewards = () => import("./progression/day-rewards-client");

/** Fetches the rewards code while a day is being played, so it is there at the end. */
export function preloadRewards() {
  loadRewards().catch(() => {});
}

const DayRewards = lazyComponent(
  () =>
    loadRewards().catch(() => ({
      // The code itself didn't arrive, and only a fresh page can ask for it again.
      default: () => <RewardsUnavailable onRetry={() => window.location.reload()} />,
    })),
  { ssr: false, loading: () => <RewardsPlaceholder /> }
);

type PerceptionChoice = "too_easy" | "just_right" | "too_hard";

const PERCEPTION_OPTIONS: { id: PerceptionChoice; label: string }[] = [
  { id: "too_easy", label: "Too easy" },
  { id: "just_right", label: "Just right" },
  { id: "too_hard", label: "Too hard" },
];

export interface SolveResultCardProps {
  success: boolean;
  score: number | null;
  streak: number;
  attempts: number;
  maxAttempts: number;
  resultsHref: string;
  answer?: string | null;
  explanation?: string | null;
  lateSolve?: boolean;
  revealed?: boolean;
  nearMiss?: boolean;
  isLucky?: boolean;
  dayBonusMultiplier?: number | null;
  closestSimilarity?: number | null;
  maxStreak?: number;
  dayRank?: number | null;
  hintsUsed?: number;
  noHintStreak?: number;
  puzzleId?: string;
  /** The day this puzzle belongs to, as YYYY-MM-DD. */
  puzzleDate?: string;
  /** The day ended on this screen, rather than being opened again later. */
  finishedNow?: boolean;
  timeTakenSeconds?: number;
  /** Previous best solve time in seconds (before this win). */
  previousBestSeconds?: number | null;
  /** Pace label from today's percentiles. */
  paceLabel?: string | null;
  showGuestSave?: boolean;
  streakFrozen?: boolean;
  streakFreezes?: number;
  guessDistribution?: number[];
  recentPlayDates?: string[];
  totalGames?: number;
  wins?: number;
  className?: string;
}

function subscribeReducedMotion(onStoreChange: () => void) {
  const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
}

function useCountUp(
  target: number,
  enabled: boolean,
  durationMs = 700
): { value: number; done: boolean } {
  const reduceMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false
  );
  const shouldAnimate = enabled && target > 0 && !reduceMotion;
  const [value, setValue] = useState(shouldAnimate ? 0 : target);
  const [done, setDone] = useState(!shouldAnimate);

  useEffect(() => {
    if (!shouldAnimate) return;

    // react-doctor-disable-next-line react-doctor/set-state-in-effect, react-hooks-js/set-state-in-effect -- animation frame loop needs an initial done=false reset
    setDone(false);
    let frame = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / durationMs);
      const eased = 1 - (1 - t) ** 3;
      setValue(Math.round(target * eased));
      if (t < 1) {
        frame = window.requestAnimationFrame(tick);
      } else {
        setDone(true);
      }
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [target, shouldAnimate, durationMs]);

  if (!shouldAnimate) {
    return { value: target, done: true };
  }

  return { value, done };
}

function pbLabel(
  success: boolean,
  timeTakenSeconds: number,
  previousBestSeconds: number | null | undefined
): string | null {
  if (!success || timeTakenSeconds <= 0) return null;
  if (previousBestSeconds == null || previousBestSeconds <= 0) return "PB";
  if (timeTakenSeconds < previousBestSeconds) {
    const delta = previousBestSeconds - timeTakenSeconds;
    return `−${delta}s vs best`;
  }
  if (timeTakenSeconds === previousBestSeconds) return "PB tied";
  return null;
}

/**
 * In-thread result panel after the day locks — keeps the win/loss moment
 * inside the chat instead of hard-cutting to a separate page.
 */
export function SolveResultCard({
  success,
  score,
  streak,
  attempts,
  maxAttempts,
  resultsHref,
  answer = null,
  explanation = null,
  lateSolve = false,
  revealed = false,
  nearMiss = false,
  isLucky = false,
  dayBonusMultiplier = null,
  closestSimilarity = null,
  maxStreak = 0,
  dayRank = null,
  hintsUsed = 0,
  noHintStreak = 0,
  puzzleId,
  puzzleDate,
  finishedNow = false,
  timeTakenSeconds = 0,
  previousBestSeconds = null,
  paceLabel = null,
  showGuestSave = false,
  streakFrozen = false,
  streakFreezes = 0,
  guessDistribution,
  recentPlayDates,
  totalGames = 0,
  wins = 0,
  className,
}: SolveResultCardProps) {
  const { isGuest, userId } = useAuth();
  const { value: displayScore, done: scoreDone } = useCountUp(
    success ? (score ?? 0) : 0,
    success && score !== null && score > 0
  );
  const streakTease = getStreakTease(streak, success, {
    streakFrozen,
    freezesLeft: streakFreezes,
  });
  const played = Math.max(totalGames, 0);
  const winCount = Math.max(wins, 0);
  const winRate = played > 0 ? Math.round((winCount / played) * 100) : 0;
  const showAnswer = Boolean(answer);
  const [showStats, setShowStats] = useState(false);
  const [perceptionOverride, setPerceptionOverride] = useState<PerceptionChoice | null>(null);
  const [ratingFailed, setRatingFailed] = useState(false);
  const [perceptionSaving, setPerceptionSaving] = useState(false);
  const storedPerception = useSyncExternalStore(
    () => () => {},
    () => {
      if (!puzzleId) return null;
      try {
        const stored = localStorage.getItem(`difficultyPerception:${puzzleId}`);
        if (stored === "too_easy" || stored === "just_right" || stored === "too_hard") {
          return stored as PerceptionChoice;
        }
      } catch {}
      return null;
    },
    () => null
  );
  const perception = perceptionOverride ?? storedPerception;
  const streakLocked = Boolean(scoreDone && success && streak > 0);
  const isMilestone = success && [3, 7, 14, 30, 100].includes(streak);
  const cleanSolve = success && hintsUsed === 0;
  const clutchSolve = success && attempts >= maxAttempts && !lateSolve;
  const showBestGhost = !success && maxStreak > 0;
  const personalBest = pbLabel(success, timeTakenSeconds, previousBestSeconds);

  async function submitPerception(choice: PerceptionChoice) {
    if (!puzzleId || perceptionSaving || perception) return;
    setRatingFailed(false);
    setPerceptionSaving(true);
    setPerceptionOverride(choice);
    haptics.tap();
    try {
      const response = await fetch("/api/puzzles/difficulty-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          puzzleId,
          perception: choice,
          solved: success,
          timeSpentSeconds: timeTakenSeconds,
          hintsUsed,
          attemptNumber: attempts,
        }),
      });
      if (!response.ok) throw new Error("Rating not saved");
      try {
        localStorage.setItem(`difficultyPerception:${puzzleId}`, choice);
      } catch {
        // The server accepted the rating even if device storage is unavailable.
      }
    } catch {
      setRatingFailed(true);
      setPerceptionOverride(null);
    } finally {
      setPerceptionSaving(false);
    }
  }

  return (
    <div
      className={cn(
        "solve-result-card w-full rounded-2xl border px-4 py-4",
        success ? "border-success/30 bg-success/[0.06]" : "border-border bg-card",
        className
      )}
      aria-label="Daily result"
      role="region"
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
            success ? "bg-success text-background" : "bg-muted text-muted-foreground"
          )}
        >
          {success ? <Check className="h-5 w-5" strokeWidth={2.5} /> : <Lock className="h-4 w-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-foreground text-xl tracking-tight" role="status">
            {success ? "Solved" : revealed ? "Answer revealed" : "Out of guesses"}
          </p>
          <p
            className={cn(
              "mt-0.5 text-muted-foreground text-sm transition-opacity duration-200",
              scoreDone ? "opacity-100" : "opacity-0"
            )}
          >
            {streakTease}
          </p>
          {lateSolve ? (
            <p className="mt-1 font-medium text-xs text-subtle">
              The scored round ended after three guesses. This solve still counts toward your
              streak.
            </p>
          ) : null}
        </div>
      </div>

      {showAnswer ? (
        <div className="mt-4 rounded-xl border border-border/70 bg-background/70 px-3.5 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-medium text-xs text-subtle">
              {success ? "The connection" : "Answer"}
            </p>
            {!success && typeof closestSimilarity === "number" && closestSimilarity > 0 ? (
              <p className="font-medium text-xs text-subtle">Closest · {closestSimilarity}%</p>
            ) : null}
          </div>
          <p className="mt-1 font-semibold text-foreground text-lg tracking-tight">{answer}</p>
          {explanation ? (
            <p className="mt-1.5 text-muted-foreground text-sm leading-relaxed">{explanation}</p>
          ) : null}
        </div>
      ) : null}

      <DayRewards live={finishedNow} puzzleDate={puzzleDate} />

      <div className="mt-4 overflow-hidden rounded-xl border border-border/70 bg-background/60">
        <div className="grid grid-cols-3 divide-x divide-border/80 py-3 text-center">
          <div>
            <p className="font-semibold text-foreground text-xl tabular-nums tracking-tight">
              {attempts}
            </p>
            <p className="mt-0.5 font-medium text-xs text-subtle">
              {attempts === 1 ? "Guess" : "Guesses"}
            </p>
            {cleanSolve && scoreDone ? (
              <p className="rb-enter mt-1 font-medium text-xs text-success">
                {noHintStreak > 1 ? `No hints · ${noHintStreak}` : "No hints"}
              </p>
            ) : null}
            {clutchSolve && scoreDone ? (
              <p className="rb-enter mt-1 font-medium text-xs text-warning">Clutch</p>
            ) : null}
          </div>
          <div>
            <p className="font-semibold text-foreground text-xl tabular-nums tracking-tight">
              {score === null ? hintsUsed : displayScore}
            </p>
            <p className="mt-0.5 font-medium text-xs text-subtle">
              {score === null ? "Hints used" : "Points"}
            </p>
            {isLucky && scoreDone ? (
              <p className="mt-1 font-medium text-xs text-subtle">×2</p>
            ) : null}
            {!isLucky && dayBonusMultiplier && dayBonusMultiplier > 1 && scoreDone ? (
              <p className="mt-1 font-medium text-xs text-subtle">×{dayBonusMultiplier}</p>
            ) : null}
            {success && typeof dayRank === "number" && dayRank > 0 && scoreDone ? (
              <p className="rb-enter mt-1 font-medium text-xs text-subtle">#{dayRank} today</p>
            ) : null}
          </div>
          <div>
            <p
              className={cn(
                "flex items-center justify-center gap-1 font-semibold text-foreground text-xl tabular-nums tracking-tight",
                streakLocked && "streak-lock-in"
              )}
            >
              {streak > 0 ? (
                <>
                  <span className="text-warning">{streak}</span>
                  <Flame
                    className={cn(
                      "h-3.5 w-3.5 text-warning",
                      isMilestone && streakLocked && "opacity-100"
                    )}
                  />
                </>
              ) : (
                "0"
              )}
            </p>
            <p className="mt-0.5 font-medium text-xs text-subtle">Streak</p>
            {showBestGhost ? (
              <p className="mt-1 font-medium text-xs text-subtle">Best {maxStreak}</p>
            ) : null}
            {personalBest && scoreDone ? (
              <p className="rb-enter mt-1 font-medium text-xs text-success">{personalBest}</p>
            ) : null}
            {paceLabel && scoreDone ? (
              <p className="rb-enter mt-1 font-medium text-xs text-subtle">{paceLabel}</p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <EnhancedShareButton
          className="flex-1"
          success={success}
          attempts={attempts}
          maxAttempts={maxAttempts}
          lateSolve={lateSolve}
          streak={streak}
          puzzleDate={puzzleDate}
          nearMiss={nearMiss}
        />
        <Button
          asChild
          className="h-11 sm:flex-1"
          size="sm"
          variant={success || showAnswer ? "outline" : "default"}
        >
          <Link href={resultsHref}>
            {success || showAnswer ? "Full results" : "See the answer"}
          </Link>
        </Button>
      </div>

      <DailySolvePulseCard
        attempts={attempts}
        className="mt-3"
        puzzleId={puzzleId}
        solved={success}
      />

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/50 px-3.5 py-2.5 text-xs">
        <span className="text-muted-foreground">Want another clue while today resets?</span>
        <Link
          className="focus-ring inline-flex min-h-9 items-center font-semibold text-foreground underline-offset-4 hover:underline"
          data-testid="practicePastPuzzleLink"
          href="/archive"
        >
          Practice a past puzzle →
        </Link>
      </div>

      {puzzleId ? (
        <div className="mt-3">
          <p className="mb-1.5 font-medium text-xs text-subtle">How was it?</p>
          <div className="flex gap-1.5">
            {PERCEPTION_OPTIONS.map((option) => {
              const selected = perception === option.id;
              return (
                <button
                  className={cn(
                    "min-h-11 flex-1 rounded-lg border px-2 py-1.5 font-medium text-xs transition-colors",
                    selected
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                  )}
                  disabled={Boolean(perception) || perceptionSaving}
                  key={option.id}
                  onClick={() => void submitPerception(option.id)}
                  type="button"
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          {ratingFailed || perception ? (
            <p className="mt-1.5 text-center text-muted-foreground text-xs" role="status">
              {ratingFailed
                ? "Rating couldn’t be saved. Tap to try again."
                : perceptionSaving
                  ? "Saving…"
                  : "Thanks for rating this puzzle."}
            </p>
          ) : null}
        </div>
      ) : null}

      {scoreDone && (guessDistribution || played > 0) ? (
        <div className="mt-3">
          <button
            aria-expanded={showStats}
            className="inline-flex min-h-11 items-center font-medium text-xs text-subtle underline-offset-2 hover:text-foreground hover:underline"
            onClick={() => setShowStats((open) => !open)}
            type="button"
          >
            {showStats ? "Hide stats" : "Stats"}
          </button>
          {showStats ? (
            <div className="mt-2 rounded-xl border border-border/50 bg-background/40 px-3 py-3">
              <WordleStatsPanel
                compact
                stats={{
                  played,
                  winRate,
                  currentStreak: streak,
                  maxStreak: Math.max(maxStreak, streak),
                  guessDistribution: guessDistribution ?? [0, 0, 0],
                  recentPlayDates,
                  streakFreezes,
                }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {showGuestSave && (isGuest || !userId) && success ? (
        <div className="mt-3 rounded-xl border border-border/70 bg-background/50 px-3 py-3">
          <p className="flex items-center gap-1.5 font-medium text-foreground text-sm">
            <Trophy className="h-3.5 w-3.5 text-muted-foreground" />
            Keep your streak
          </p>
          <p className="mt-1 text-muted-foreground text-xs leading-relaxed">
            Create a free account so today’s win and streak stick around.
          </p>
          <Button asChild className="mt-2.5 w-full" size="sm" variant="secondary">
            <Link href="/signup">Create a free account</Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
