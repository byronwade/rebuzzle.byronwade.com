"use client";

import { useState } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { haptics } from "@/lib/haptics";
import { playInterfaceSound } from "@/lib/interface-sounds";
import { cn } from "@/lib/utils";

export function CommunityPuzzlePlay({
  puzzleId,
  hints,
  techniqueLabel,
}: {
  puzzleId: string;
  hints: string[];
  techniqueLabel: string;
}) {
  const { isAuthenticated, isGuest } = useAuth();
  const [guess, setGuess] = useState("");
  const [hintsUsed, setHintsUsed] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<"solved" | "missed" | null>(null);
  const [openedAt] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);

  async function submitGuess() {
    if (!guess.trim() || busy || result) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/puzzles/guess", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          puzzleId,
          guess: guess.trim(),
          hintsUsed,
          timeSpentSeconds: Math.round((Date.now() - openedAt) / 1000),
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        correct?: boolean;
        wasSuccessful?: boolean;
        answer?: string;
        explanation?: string;
        gameOver?: boolean;
        attemptsLeft?: number;
      };
      if (typeof data.attemptsLeft === "number") setAttemptsLeft(data.attemptsLeft);
      if (!response.ok) {
        if (data.gameOver) setResult(data.wasSuccessful ? "solved" : "missed");
        setMessage(
          data.gameOver ? "You’ve already played this puzzle." : data.error || "Guess failed"
        );
        return;
      }
      if (data.correct) {
        setResult("solved");
        setMessage(["You got it!", data.explanation].filter(Boolean).join(" "));
        haptics.celebration();
        void playInterfaceSound("success");
      } else if (data.gameOver) {
        setResult("missed");
        setMessage(
          ["Out of guesses.", data.answer && `The answer was “${data.answer}.”`, data.explanation]
            .filter(Boolean)
            .join(" ")
        );
        haptics.error();
        void playInterfaceSound("failure");
      } else {
        setMessage("Not quite — try another angle.");
        setGuess("");
        haptics.error();
        void playInterfaceSound("incorrect");
      }
    } catch {
      setMessage("Network error — try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!isAuthenticated || isGuest) {
    return (
      <div className="mt-8 rounded-lg border border-border bg-card p-5 text-muted-foreground text-sm leading-6">
        <Link
          className="font-medium text-foreground underline-offset-4 hover:underline"
          href="/login"
        >
          Log in
        </Link>{" "}
        to guess. Technique: {techniqueLabel}.
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-4 rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-xs text-subtle">Technique · {techniqueLabel}</p>
        {attemptsLeft !== null && !result ? (
          <p className="font-mono text-subtle text-xs tabular-nums">
            {attemptsLeft} {attemptsLeft === 1 ? "attempt" : "attempts"} left
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          aria-label="Your answer"
          className="rounded-md border border-border bg-card px-3 py-2.5 text-base focus-ring transition-[border-color,box-shadow] focus-visible:border-ring sm:flex-1 md:text-sm"
          disabled={Boolean(result)}
          onChange={(e) => setGuess(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void submitGuess();
          }}
          placeholder="Type your answer…"
          // Read-only rather than disabled while checking, so focus stays put for the next guess.
          readOnly={busy}
          value={guess}
        />
        <Button
          disabled={busy || Boolean(result) || !guess.trim()}
          onClick={() => void submitGuess()}
          type="button"
        >
          Guess
        </Button>
        <Button
          disabled={hintsUsed >= hints.length || Boolean(result)}
          onClick={() => setHintsUsed((n) => Math.min(hints.length, n + 1))}
          type="button"
          variant="outline"
        >
          Hint {hintsUsed < hints.length ? `(${hintsUsed}/${hints.length})` : ""}
        </Button>
      </div>
      {hintsUsed > 0 ? (
        <ul className="space-y-1.5 text-sm leading-6">
          {hints.slice(0, hintsUsed).map((hint, index) => (
            <li key={`${index}-${hint}`}>
              <span className="mr-2 font-medium text-xs text-subtle">Hint {index + 1}</span>
              {hint}
            </li>
          ))}
        </ul>
      ) : null}
      <p
        aria-live="polite"
        className={cn(
          "text-sm leading-6 empty:hidden",
          result === "solved" && "font-medium text-success"
        )}
        role="status"
      >
        {message}
      </p>
    </div>
  );
}
