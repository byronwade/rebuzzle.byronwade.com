"use client";

import { BarChart3, ChevronDown, Maximize2, NotebookPen } from "lucide-react";
import { useEffect, useState } from "react";
import { DifficultyBadge } from "@/components/DifficultyBadge";
import { PuzzleDisplay } from "@/components/PuzzleDisplay";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { clearDailyThought, readDailyThought, writeDailyThought } from "@/lib/game/local-journal";
import type { PuzzleVisual } from "@/lib/gameSettings";
import { cn } from "@/lib/utils";

export function PuzzleStudyButton({
  puzzle,
  puzzleTypeLabel,
  difficulty,
  visual,
}: {
  puzzle: string;
  puzzleTypeLabel: string;
  difficulty?: number;
  visual?: PuzzleVisual;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <button
          aria-label="Study puzzle"
          className="puzzle-stage-tool focus-ring inline-flex size-11 items-center justify-center rounded-xl transition-colors"
          data-testid="studyPuzzle"
          title="Study puzzle"
          type="button"
        >
          <Maximize2 aria-hidden className="size-4" />
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{puzzleTypeLabel}</DialogTitle>
            <DifficultyBadge difficulty={difficulty} size="sm" />
          </div>
          <DialogDescription>
            Take a closer look at every clue element without leaving your current draft.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex min-h-60 items-center justify-center rounded-xl border border-border bg-inset p-6">
          <PuzzleDisplay puzzle={puzzle} size="large" visual={visual} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DailyThoughtButton({
  userId,
  puzzleId,
  expiresAt,
  disabled,
}: {
  userId: string | null | undefined;
  puzzleId: string | null | undefined;
  expiresAt?: Date | string | null;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [thought, setThought] = useState("");

  useEffect(() => {
    if (!puzzleId) return;
    if (disabled) {
      clearDailyThought(userId, puzzleId);
      setThought("");
      return;
    }
    setThought(readDailyThought(userId, puzzleId, expiresAt));
  }, [disabled, expiresAt, puzzleId, userId]);

  if (disabled || !puzzleId) return null;

  const hasSavedThought = thought.trim().length > 0;

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <button
          aria-label="Save a thought"
          className="puzzle-stage-tool focus-ring relative inline-flex size-11 items-center justify-center rounded-xl transition-colors"
          data-testid="saveDailyThought"
          title={hasSavedThought ? "Edit your saved thought" : "Save a private thought"}
          type="button"
        >
          <NotebookPen aria-hidden className="size-4" />
          {hasSavedThought ? (
            <span
              aria-hidden
              className="absolute top-2.5 right-2.5 size-1.5 rounded-full bg-brand"
            />
          ) : null}
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Save a thought</DialogTitle>
          <DialogDescription>
            Jot down clues or angles you’re testing. Kept strictly on this device and cleared when
            today’s puzzle ends.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <textarea
            aria-label="Private puzzle thought"
            className="min-h-32 w-full rounded-lg border border-border bg-inset p-3 text-base text-foreground focus-ring md:text-sm"
            data-testid="dailyThoughtEditor"
            maxLength={600}
            onChange={(event) => {
              const next = writeDailyThought(userId, puzzleId, event.target.value);
              setThought(next);
            }}
            placeholder="Write a private clue or hunch for later…"
            value={thought}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-muted-foreground text-xs tabular-nums">
              {thought.length}/600
            </span>
            <div className="flex items-center gap-2">
              {hasSavedThought ? (
                <Button
                  onClick={() => {
                    clearDailyThought(userId, puzzleId);
                    setThought("");
                  }}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  Clear thought
                </Button>
              ) : null}
              <Button onClick={() => setOpen(false)} size="sm" type="button">
                Done
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface SolveDistributionPayload {
  available: boolean;
  minimumSolvers?: number;
  buckets?: {
    oneGuess: number;
    twoGuesses: number;
    threeGuesses: number;
    fourPlus: number;
  };
}

export function DailySolvePulseCard({
  puzzleId,
  solved,
  attempts,
  className,
}: {
  puzzleId: string | undefined;
  solved: boolean;
  attempts: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<SolveDistributionPayload | null>(null);

  const load = async () => {
    if (!puzzleId || loading) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/puzzles/solve-distribution?puzzleId=${encodeURIComponent(puzzleId)}`,
        { credentials: "include" }
      );
      if (!response.ok) throw new Error("Could not load today’s solving mix.");
      const json = (await response.json()) as SolveDistributionPayload;
      setData(json);
    } catch {
      setError("Today’s solving mix didn’t load.");
    } finally {
      setLoading(false);
    }
  };

  if (!puzzleId) return null;

  const myBucket = !solved
    ? null
    : attempts <= 1
      ? "oneGuess"
      : attempts === 2
        ? "twoGuesses"
        : attempts === 3
          ? "threeGuesses"
          : "fourPlus";

  const rows: { key: keyof NonNullable<SolveDistributionPayload["buckets"]>; label: string }[] = [
    { key: "oneGuess", label: "1 guess" },
    { key: "twoGuesses", label: "2 guesses" },
    { key: "threeGuesses", label: "3 guesses" },
    { key: "fourPlus", label: "4+ guesses" },
  ];

  return (
    <div
      className={cn("rounded-xl border border-border/70 bg-background/50 px-3.5 py-2.5", className)}
      data-testid="dailySolvePulse"
    >
      <button
        aria-expanded={open}
        className="focus-ring flex min-h-11 w-full items-center justify-between gap-2 text-left font-medium text-foreground text-sm"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next && !data && !loading) void load();
        }}
        type="button"
      >
        <span className="inline-flex items-center gap-2">
          <BarChart3 aria-hidden className="size-4 text-subtle" />
          Today’s solving mix
        </span>
        <ChevronDown
          aria-hidden
          className={cn("size-4 text-subtle transition-transform", open && "rotate-180")}
        />
      </button>

      {open ? (
        <div className="mt-2.5 border-border/60 border-t pt-3">
          {loading ? (
            <p className="text-muted-foreground text-xs">Loading today’s distribution…</p>
          ) : error ? (
            <div className="flex items-center justify-between gap-2">
              <p className="text-muted-foreground text-xs">{error}</p>
              <Button onClick={() => void load()} size="sm" type="button" variant="outline">
                Try again
              </Button>
            </div>
          ) : !data?.available || !data.buckets ? (
            <p className="text-muted-foreground text-xs leading-relaxed">
              Today’s community breakdown unlocks once at least {data?.minimumSolvers ?? 20} players
              solve this puzzle.
            </p>
          ) : (
            <ul className="space-y-2">
              {rows.map(({ key, label }) => {
                const pct = data.buckets?.[key] ?? 0;
                const isMine = myBucket === key;
                return (
                  <li className="space-y-1" key={key}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={cn(
                          "font-medium",
                          isMine ? "text-foreground" : "text-muted-foreground"
                        )}
                      >
                        {label}
                        {isMine ? (
                          <span className="ml-1.5 rounded-full bg-brand/15 px-1.5 py-0.5 font-semibold text-[11px] text-brand">
                            You
                          </span>
                        ) : null}
                      </span>
                      <span className="font-mono text-foreground tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-inset">
                      <div
                        className={cn(
                          "h-full rounded-full transition-[width]",
                          isMine ? "bg-brand" : "bg-foreground/35"
                        )}
                        style={{ width: `${Math.max(pct, pct > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
