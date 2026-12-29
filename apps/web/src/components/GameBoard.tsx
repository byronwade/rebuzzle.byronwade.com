"use client";

import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import {
  analyticsEvents,
  trackEvent,
  trackPuzzleAbandon,
  trackPuzzleCompletion,
  trackPuzzleStart,
} from "@/lib/analytics";
import { fireConfetti } from "@/lib/confetti";
import { fail } from "@/lib/fail";
import {
  getLocalPuzzleDate,
  getNextLocalMidnight,
  isValidIanaTimeZone,
} from "@/lib/game/daily-lock";
import { buildGameOverHref, markJustSolvedInSession } from "@/lib/game/game-over-href";
import { guessKey } from "@/lib/game/guess-key";
import { classifyGuessResponse } from "@/lib/game/guess-response-outcome";
import { isComebackVisit, recordPlayDay, shouldPromptGuestSave } from "@/lib/game/play-days";
import type { GuessReaction, ReactionTier } from "@/lib/game/reactions";
import { parseBeatMeChallenge, shouldReportShareArrival } from "@/lib/game/share-challenge";
import { createSubmissionTracker } from "@/lib/game/submission-tracker";
import type { GameData } from "@/lib/gameSettings";
import {
  calculateGamePoints,
  calculateLevel,
  checkStreakGracePeriod,
  engagementConfig,
  gameSettings,
} from "@/lib/gameSettings";
import { haptics } from "@/lib/haptics";
import { writeLocalStorage } from "@/lib/hooks/use-local-storage";
import { useLazyGuest } from "@/lib/hooks/useLazyGuest";
import { useIsNarrowViewport } from "@/lib/hooks/useMediaQuery";
import { playInterfaceSound } from "@/lib/interface-sounds";
import { isPlayStageScrollable } from "@/lib/play-stage-layout";
import { publishPlayerStats } from "@/lib/player-hud";
import { getPuzzleQuestion } from "@/lib/puzzle-questions";
import { getPuzzleTypeName } from "@/lib/puzzleUtils";
import { isReturningUser } from "@/lib/session-tracker";
import { cn } from "@/lib/utils";
import { useAuth } from "./AuthProvider";
import { ChatLockedDock } from "./ChatLockedDock";
import { CreatorAttribution } from "./CreatorAttribution";
import { DifficultyBadge } from "./DifficultyBadge";
import { DailyTurns, usePlayPreferences } from "./daily-play-client";
import { useGameContext } from "./GameContext";
import { GuessThread, type ThreadTurn } from "./GuessThread";
import { HintBadge } from "./HintBadge";
import { KeyboardAwareLayout } from "./KeyboardAwareLayout";
import { PuzzleStage } from "./PuzzleStage";
import { SmartAnswerInput } from "./SmartAnswerInput";
import { SolveResultCard } from "./SolveResultCard";

interface UserStats {
  points: number;
  streak: number;
  maxStreak: number;
  totalGames: number;
  wins: number;
  achievements: string[];
  level: number;
  lastPlayDate: string | null;
  dailyChallengeStreak: number;
  noHintStreak: number;
  fastestSolveSeconds: number | null;
  streakFreezes: number;
  guessDistribution: number[];
  recentPlayDates: string[];
}

interface GameBoardProps {
  gameData: GameData;
}

// Guess history types
interface WordResult {
  word: string;
  correct: boolean;
  similarity?: number;
}

interface GuessAttempt {
  text: string;
  timestamp: Date;
  wordResults: WordResult[];
  attemptNumber: number;
}

interface GameState {
  gameOver: boolean;
  nextPlayTime: Date | null;
  attemptsLeft: number;
  lastSubmittedGuess: string | null;
  finalGuess: string | null;
  wasSuccessful: boolean;
  finalAttempts: number;
  finalScore: number;
  timeTakenSeconds: number;
  isSubmitting: boolean;
  guessHistory: GuessAttempt[];
  startTime: number;
  hintsUsed: number;
  currentHintIndex: number;
  phase: string;
  scoreLocked: boolean;
  playMode: string;
}

type GameAction =
  | { type: "SET_ATTEMPTS_LEFT"; payload: number }
  | { type: "SET_LAST_SUBMITTED_GUESS"; payload: string | null }
  | {
      type: "SET_COMPLETION";
      payload: {
        finalGuess: string;
        wasSuccessful: boolean;
        attempts: number;
        nextPlayTime: Date;
        score: number;
        timeTakenSeconds: number;
      };
    }
  | { type: "SET_IS_SUBMITTING"; payload: boolean }
  | { type: "ADD_GUESS_HISTORY"; payload: GuessAttempt }
  | {
      type: "SET_DAILY_PLAY_STATE";
      payload: { phase?: string; scoreLocked?: boolean; playMode?: string };
    }
  | { type: "RESTORE_SESSION"; payload: Partial<GameState> }
  | { type: "REVEAL_HINT" };

const gameReducer = (state: GameState, action: GameAction): GameState => {
  switch (action.type) {
    case "SET_ATTEMPTS_LEFT":
      return { ...state, attemptsLeft: action.payload };
    case "SET_LAST_SUBMITTED_GUESS":
      return { ...state, lastSubmittedGuess: action.payload };
    case "SET_COMPLETION":
      return {
        ...state,
        gameOver: true,
        finalGuess: action.payload.finalGuess,
        wasSuccessful: action.payload.wasSuccessful,
        finalAttempts: action.payload.attempts,
        nextPlayTime: action.payload.nextPlayTime,
        finalScore: action.payload.score,
        timeTakenSeconds: action.payload.timeTakenSeconds,
      };
    case "SET_IS_SUBMITTING":
      return { ...state, isSubmitting: action.payload };
    case "ADD_GUESS_HISTORY":
      return {
        ...state,
        guessHistory: [...state.guessHistory, action.payload],
      };
    case "SET_DAILY_PLAY_STATE":
      return {
        ...state,
        phase: action.payload.phase ?? state.phase,
        scoreLocked: action.payload.scoreLocked ?? state.scoreLocked,
        playMode: action.payload.playMode ?? state.playMode,
      };
    case "RESTORE_SESSION":
      return { ...state, ...action.payload, isSubmitting: false };
    case "REVEAL_HINT":
      return {
        ...state,
        hintsUsed: state.hintsUsed + 1,
        currentHintIndex: state.currentHintIndex + 1,
      };
    default:
      return state;
  }
};

const createInitialGameState = (): GameState => ({
  gameOver: false,
  nextPlayTime: null,
  attemptsLeft: gameSettings.maxAttempts,
  lastSubmittedGuess: null,
  finalGuess: null,
  wasSuccessful: false,
  finalAttempts: 0,
  finalScore: 0,
  timeTakenSeconds: 0,
  isSubmitting: false,
  guessHistory: [],
  startTime: Date.now(),
  hintsUsed: 0,
  currentHintIndex: 0,
  phase: "scored",
  scoreLocked: false,
  playMode: "extended",
});

const emptySubscribe = () => () => {};

export default function GameBoard({ gameData }: GameBoardProps) {
  // Consolidated game state using reducer
  const [gameState, dispatch] = useReducer(gameReducer, undefined, createInitialGameState);

  // Get puzzle display - support both new (puzzle) and legacy (rebusPuzzle) fields
  const puzzleDisplay = gameData.puzzle || gameData.rebusPuzzle || "";
  const puzzleType = gameData.puzzleType || "rebus";
  const currentEventPuzzle = gameData;
  const dailyDate = gameData.metadata?.publishedAt?.slice(0, 10);
  const dateLabel = useMemo(() => {
    if (!dailyDate || !/^\d{4}-\d{2}-\d{2}$/.test(dailyDate)) return "";
    const day = new Date(`${dailyDate}T00:00:00Z`);
    if (!Number.isFinite(day.getTime())) return "";
    return day.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  }, [dailyDate]);
  const [userStats, setUserStats] = useState<UserStats>({
    points: 0,
    streak: 0,
    maxStreak: 0,
    totalGames: 0,
    wins: 0,
    achievements: [],
    level: 1,
    lastPlayDate: null,
    dailyChallengeStreak: 0,
    noHintStreak: 0,
    fastestSolveSeconds: null,
    streakFreezes: 1,
    guessDistribution: [0, 0, 0],
    recentPlayDates: [],
  });
  const [error, setError] = useState<{
    message: string;
    details?: string;
  } | null>(null);

  /**
   * The conversation. Kept out of the reducer because it's presentation only —
   * the persisted `guessHistory` still drives scoring and the game-over page.
   */
  const [turns, setTurns] = useState<ThreadTurn[]>([]);
  const turnSeq = useRef(0);
  const submissions = useRef(createSubmissionTracker());
  /** Account journey zone from the session restore; the server resets dailies on it. */
  const journeyTimeZone = useRef<string | undefined>(undefined);
  const nextDailyReset = () => getNextLocalMidnight(new Date(), journeyTimeZone.current);
  const hasThread = turns.length > 0;
  /** Mobile: expand the docked puzzle after the first guess; desktop stays hero-sized. */
  const isNarrowViewport = useIsNarrowViewport();
  const [stageExpanded, setStageExpanded] = useState(false);
  /** Answer revealed after a loss (and stored for revisit). */
  const [revealedAnswer, setRevealedAnswer] = useState<string | null>(null);
  const [revealedExplanation, setRevealedExplanation] = useState<string | null>(null);
  const [expiredReview, setExpiredReview] = useState<{
    puzzleId: string;
    puzzleDate: string;
    answer: string;
    explanation: string;
  } | null>(null);
  const [showExpiredReview, setShowExpiredReview] = useState(false);
  const [dismissedExpiredReviewId, setDismissedExpiredReviewId] = useState<string | null>(null);
  const [continuedScoreLock, setContinuedScoreLock] = useState(false);
  const [refresh, setRefresh] = useState<{ board: string; owner: string | null } | null>(null);
  const [sessionRestored, setSessionRestored] = useState(false);
  const [sessionRestoreSucceeded, setSessionRestoreSucceeded] = useState(false);
  /** Brushed a close miss — fuels share copy + Zeigarnik. */
  const [hadNearMiss, setHadNearMiss] = useState(false);
  /** Variable-reward lucky solve (client roll when server points absent). */
  const [isLuckySolve, setIsLuckySolve] = useState(false);
  const [streakFrozen, setStreakFrozen] = useState(false);
  const [closestSimilarity, setClosestSimilarity] = useState(0);
  const [unlockedAchievementName, setUnlockedAchievementName] = useState<string | null>(null);
  const [dayRank, setDayRank] = useState<number | null>(null);
  const [showGuestSave, setShowGuestSave] = useState(false);
  const [dayBonusMultiplier, setDayBonusMultiplier] = useState<number | null>(null);
  const [paceLabel, setPaceLabel] = useState<string | null>(null);
  const [previousBestSeconds, setPreviousBestSeconds] = useState<number | null>(null);
  const consecutiveColdRef = useRef(0);
  const shareArrivalReportedRef = useRef(false);
  const isReturner = useSyncExternalStore(emptySubscribe, isReturningUser, () => false);
  const isComeback = useSyncExternalStore(emptySubscribe, isComebackVisit, () => false);
  /** Celebrate when the locked dock + result card land — not at guess submit. */
  const pendingCelebrationRef = useRef(false);
  const [acceptedTurn, setAcceptedTurn] = useState<number | null>(null);
  const preferences = usePlayPreferences();
  const { userId, isLoading: authLoading } = useAuth();
  const quipRequests = useRef(new Set<AbortController>());
  useEffect(() => {
    const requests = quipRequests.current;
    return () => {
      for (const request of requests) request.abort();
      requests.clear();
    };
  }, [gameData.id, userId]);

  useEffect(() => {
    if (!hasThread && !gameState.gameOver) {
      setStageExpanded(false);
    }
  }, [hasThread, gameState.gameOver]);

  const patchTurn = (id: number, patch: Partial<ThreadTurn>) => {
    setTurns((previous) => previous.map((turn) => (turn.id === id ? { ...turn, ...patch } : turn)));
  };

  /**
   * Ask Eve for a riff on a guess and type it into a second bubble.
   *
   * Never blocks feedback: the instant line is already on screen by the time
   * this is called, and if the stream fails the riff bubble simply never
   * appears. The route is not given the answer, so it can't leak one.
   *
   * Final win/loss tiers are allowed so Eve can still close the conversation
   * before the chat dock locks. A short timeout keeps a slow model from
   * holding the input open forever.
   */
  const streamQuip = async (id: number, guess: string, tier: ReactionTier) => {
    patchTurn(id, { quipPending: true });
    const controller = new AbortController();
    const requests = quipRequests.current;
    requests.add(controller);
    const timeoutId = window.setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch("/api/puzzles/quip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ puzzleId: gameData.id, guess, tier }),
        signal: controller.signal,
      });

      if (!(response.ok && response.body)) {
        patchTurn(id, { quipPending: false });
        window.clearTimeout(timeoutId);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      let paintedAt = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (!requests.has(controller)) return;
        if (done) break;
        text += decoder.decode(value, { stream: true });
        const now = performance.now();
        if (text.trim() && (!paintedAt || now - paintedAt >= 80)) {
          patchTurn(id, { quip: text.trim(), quipPending: false });
          paintedAt = now;
        }
      }
      const complete = (text + decoder.decode()).trim();
      if (complete) {
        patchTurn(id, { quip: complete, quipPending: false });
        if (tier === "correct" || tier === "out") writeLocalStorage("lastEveClosingLine", complete);
      }
    } catch {
      // The server's instant response remains useful even if Eve is unavailable.
    } finally {
      window.clearTimeout(timeoutId);
      if (requests.delete(controller)) patchTurn(id, { quipPending: false });
    }
  };

  const { ensureGuest, isCreating: isCreatingGuest } = useLazyGuest();
  // Board is interactive without a guest session; guest is created on first guess.
  const guestReady = !authLoading;
  const { startGame, endGame, setGameState: setContextGameState } = useGameContext();

  // Restore today's server-owned attempt history before treating the board as new.
  useEffect(() => {
    if (!userId || !gameData.id) return;
    // A guest's first guess creates the session (and this userId) while it is being
    // scored; that guess owns the board state, and the new session had nothing to restore.
    const restoreSnapshot = submissions.current.snapshot();
    const reconciling = refresh?.board === gameData.id && refresh.owner === userId;
    if (!reconciling && restoreSnapshot.busy) {
      setSessionRestored(true);
      return;
    }
    const controller = new AbortController();
    setSessionRestored(false);
    setSessionRestoreSucceeded(false);
    if (!reconciling) setTurns([]);
    setAcceptedTurn(null);
    setRevealedAnswer(null);
    setRevealedExplanation(null);
    setExpiredReview(null);
    setShowExpiredReview(false);
    setDismissedExpiredReviewId(null);
    setContinuedScoreLock(false);
    turnSeq.current = 0;
    if (!reconciling) dispatch({ type: "RESTORE_SESSION", payload: createInitialGameState() });

    void (async () => {
      try {
        const response = await fetch(
          `/api/puzzle/session?puzzleId=${encodeURIComponent(gameData.id)}`,
          {
            credentials: "include",
            headers: { "X-Rebuzzle-Daily-Only": "true" },
            signal: controller.signal,
          }
        );
        const session = (await response.json()) as {
          success?: boolean;
          puzzleId?: string;
          attempts?: Array<{
            guess: string;
            correct: boolean;
            attemptNumber: number;
            reaction?: GuessReaction;
            similarity?: number;
            wordResults?: WordResult[];
          }>;
          hintsUsed?: number;
          attemptsLeft?: number;
          maxAttempts?: number;
          gameOver?: boolean;
          wasSuccessful?: boolean;
          answer?: string;
          explanation?: string;
          phase?: string;
          scoreLocked?: boolean;
          playMode?: string;
          timeZone?: string;
          expiredReview?: {
            puzzleId: string;
            puzzleDate: string;
            answer: string;
            explanation: string;
          };
        };
        if (!response.ok || session.success !== true || session.puzzleId !== gameData.id) {
          if (response.status === 409) {
            toast({
              title: "Today’s puzzle changed",
              description: "Refresh the page to open the current daily puzzle.",
            });
          }
          return;
        }
        // A guess submitted since this restore began is newer than this snapshot.
        if (controller.signal.aborted || submissions.current.isStale(restoreSnapshot)) return;
        if (typeof session.timeZone === "string" && isValidIanaTimeZone(session.timeZone)) {
          journeyTimeZone.current = session.timeZone;
        }
        const attempts = Array.isArray(session.attempts) ? session.attempts : [];
        const guessHistory: GuessAttempt[] = attempts.map((attempt) => ({
          text: attempt.guess,
          timestamp: new Date(),
          wordResults: attempt.wordResults ?? [],
          attemptNumber: attempt.attemptNumber,
        }));
        const restoredTurns: ThreadTurn[] = attempts.map((attempt) => ({
          id: attempt.attemptNumber,
          text: attempt.guess,
          attemptNumber: attempt.attemptNumber,
          tier:
            attempt.reaction?.tier ??
            (attempt.correct
              ? "correct"
              : (attempt.similarity ?? 0) >= 70
                ? "close"
                : (attempt.similarity ?? 0) >= 40
                  ? "warm"
                  : "cold"),
          line:
            attempt.reaction?.line ??
            (attempt.correct ? "You found the connection." : "Take another look at the clues."),
          wordResults: (attempt.wordResults ?? []).map((word) => ({
            word: word.word,
            correct: word.correct,
            similarity: word.similarity ?? 0,
          })),
        }));
        setTurns(restoredTurns);
        setHadNearMiss(restoredTurns.some((turn) => turn.tier === "close"));
        consecutiveColdRef.current = 0;
        for (let i = restoredTurns.length - 1; i >= 0 && restoredTurns[i]?.tier === "cold"; i--)
          consecutiveColdRef.current++;
        turnSeq.current = attempts.reduce(
          (largest, attempt) => Math.max(largest, attempt.attemptNumber),
          0
        );
        setExpiredReview(session.expiredReview ?? null);
        setRevealedAnswer(session.gameOver ? (session.answer ?? null) : null);
        setRevealedExplanation(session.gameOver ? (session.explanation ?? null) : null);
        dispatch({
          type: "RESTORE_SESSION",
          payload: {
            gameOver: Boolean(session.gameOver),
            nextPlayTime: session.gameOver ? nextDailyReset() : null,
            attemptsLeft: session.attemptsLeft ?? gameSettings.maxAttempts,
            lastSubmittedGuess: attempts.at(-1)?.guess ?? null,
            finalGuess: attempts.at(-1)?.guess ?? null,
            wasSuccessful: Boolean(session.wasSuccessful),
            finalAttempts: attempts.length,
            finalScore: 0,
            timeTakenSeconds: 0,
            guessHistory,
            hintsUsed: session.hintsUsed ?? 0,
            currentHintIndex: session.hintsUsed ?? 0,
            phase: session.phase ?? "scored",
            scoreLocked: Boolean(session.scoreLocked),
            playMode: session.playMode ?? "classic",
          },
        });
        setSessionRestoreSucceeded(true);
      } catch (restoreError) {
        if (!controller.signal.aborted) {
          console.error("Could not restore today's puzzle session:", restoreError);
        }
      } finally {
        if (!controller.signal.aborted) setSessionRestored(true);
      }
    })();

    return () => controller.abort();
  }, [gameData.id, userId, refresh]);

  // Load stats after auth — cookie identity, no userId query param.
  // Defer until idle so cold Mongo isn't shared with the first paint path.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const loadUserStats = async () => {
      try {
        const response = await fetch("/api/user/stats");
        if (!response.ok || cancelled) return;
        const data = await response.json();
        if (cancelled || !data.stats) return;
        setUserStats({
          points: data.stats.points || 0,
          streak: data.stats.streak || 0,
          maxStreak: data.stats.maxStreak || 0,
          totalGames: data.stats.totalGames || 0,
          wins: data.stats.wins || 0,
          achievements: [],
          level: data.stats.level || 1,
          lastPlayDate: data.stats.lastPlayDate || null,
          dailyChallengeStreak: data.stats.dailyChallengeStreak || 0,
          noHintStreak: data.stats.noHintStreak || 0,
          fastestSolveSeconds:
            typeof data.stats.fastestSolveSeconds === "number"
              ? data.stats.fastestSolveSeconds
              : null,
          streakFreezes:
            typeof data.stats.streakFreezes === "number" ? data.stats.streakFreezes : 1,
          guessDistribution: Array.isArray(data.stats.guessDistribution)
            ? data.stats.guessDistribution
            : [0, 0, 0],
          recentPlayDates: Array.isArray(data.stats.recentPlayDates)
            ? data.stats.recentPlayDates
            : [],
        });
      } catch (err) {
        console.error("Failed to load user stats:", err);
      }
    };

    const run = () => {
      void loadUserStats();
    };
    if (typeof globalThis !== "undefined" && "requestIdleCallback" in globalThis) {
      idleId = (globalThis as Window & typeof globalThis).requestIdleCallback(run, {
        timeout: 4000,
      });
    } else {
      timeoutId = setTimeout(run, 1500);
    }

    return () => {
      cancelled = true;
      if (idleId !== undefined && "cancelIdleCallback" in globalThis) {
        (globalThis as Window & typeof globalThis).cancelIdleCallback(idleId);
      }
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    };
  }, [userId]);

  // Sync game state with context for header display.
  // Stop (and don't restart) once the day is locked in-thread.
  useEffect(() => {
    if (!(gameData.isCompleted || gameState.gameOver)) {
      startGame(typeof gameData.difficulty === "number" ? gameData.difficulty : 5);
    }
    return () => {
      endGame();
    };
  }, [gameData.difficulty, gameData.isCompleted, gameState.gameOver, startGame, endGame]);

  // Sync attempts with context
  useEffect(() => {
    setContextGameState({
      currentAttempts: gameSettings.maxAttempts - gameState.attemptsLeft,
    });
  }, [gameState.attemptsLeft, setContextGameState]);

  // Server already marked today complete (e.g. revisit) — lock the board in place
  useEffect(() => {
    if (!gameData.isCompleted || gameState.gameOver || !sessionRestored) return;
    dispatch({
      type: "SET_COMPLETION",
      payload: {
        finalGuess: "",
        wasSuccessful: false,
        attempts: gameSettings.maxAttempts,
        nextPlayTime: nextDailyReset(),
        score: 0,
        timeTakenSeconds: 0,
      },
    });
    endGame();
  }, [gameData.isCompleted, gameState.gameOver, sessionRestored, endGame]);

  // Track puzzle start after auth settles — defer so it doesn't contend with TTFB.
  useEffect(() => {
    if (!guestReady) return;

    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      trackPuzzleStart({
        puzzleId: gameData.id || "unknown",
        puzzleType,
        difficulty:
          typeof gameData.difficulty === "number"
            ? gameData.difficulty.toString()
            : gameData.difficulty || "medium",
      });
      trackEvent(analyticsEvents.GAME_START, {
        puzzleId: gameData.id,
        puzzleType,
      });
    };

    if (typeof globalThis !== "undefined" && "requestIdleCallback" in globalThis) {
      idleId = (globalThis as Window & typeof globalThis).requestIdleCallback(run, {
        timeout: 3500,
      });
    } else {
      timeoutId = setTimeout(run, 1200);
    }

    return () => {
      if (idleId !== undefined && "cancelIdleCallback" in globalThis) {
        (globalThis as Window & typeof globalThis).cancelIdleCallback(idleId);
      }
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    };
  }, [gameData.id, gameData.difficulty, puzzleType, guestReady]);

  const dismissKeyboard = () => {
    if (typeof document !== "undefined") {
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
  };

  const setCompletionState = (
    success: boolean,
    finalGuess: string,
    attempts: number,
    opts?: {
      serverScore?: number;
      scoreLocked?: boolean;
      celebrate?: boolean;
      revealed?: boolean;
      isLucky?: boolean;
      dailyBonusMultiplier?: number;
    }
  ) => {
    const tomorrow = nextDailyReset();
    const timeTakenSeconds = Math.max(0, Math.floor((Date.now() - gameState.startTime) / 1000));
    const difficultyLevel = typeof gameData.difficulty === "number" ? gameData.difficulty : 5;
    const serverScore = opts?.serverScore;

    // Prefer authoritative server points; fall back to local estimate for UX only
    const score = opts?.scoreLocked
      ? 0
      : typeof serverScore === "number" && serverScore >= 0
        ? serverScore
        : success
          ? calculateGamePoints(
              attempts,
              timeTakenSeconds,
              userStats.streak,
              difficultyLevel,
              gameState.hintsUsed
            )
          : 0;

    // The server owns bonus rolls, including a deliberately zero-point late solve.
    if (success && !opts?.scoreLocked) {
      setIsLuckySolve(Boolean(opts?.isLucky));
      if (opts?.dailyBonusMultiplier && opts.dailyBonusMultiplier > 1) {
        setDayBonusMultiplier(opts.dailyBonusMultiplier);
      }
    }

    dispatch({
      type: "SET_COMPLETION",
      payload: {
        finalGuess,
        wasSuccessful: success,
        attempts,
        nextPlayTime: tomorrow,
        score,
        timeTakenSeconds,
      },
    });

    // Clear header difficulty / attempts rail — stay-in-thread solve used to leave them up.
    endGame();
    dismissKeyboard();
    if (success && opts?.celebrate) {
      pendingCelebrationRef.current = true;
      markJustSolvedInSession();
    } else if (!success && !opts?.revealed) {
      haptics.error();
    }
  };

  const handleIncorrectGuess = (
    _attemptsLeft: number,
    similarity?: number,
    tier?: ReactionTier
  ) => {
    const resolvedTier =
      tier ??
      (similarity !== undefined && similarity >= engagementConfig.nearMissThreshold
        ? "close"
        : similarity !== undefined && similarity >= 40
          ? "warm"
          : "cold");

    if (resolvedTier === "close") {
      haptics.warning();
      void playInterfaceSound("near-miss");
    } else if (resolvedTier === "warm") {
      haptics.warm();
      void playInterfaceSound("incorrect", { playbackRate: 1.02 });
    } else {
      haptics.error();
      void playInterfaceSound("incorrect", { playbackRate: 0.94 });
    }
  };

  const handleGuess = async (guessValue?: string) => {
    if (submissions.current.snapshot().busy) return false;
    const endSubmission = submissions.current.begin();
    setError(null);
    try {
      return await submitGuess(guessValue);
    } finally {
      endSubmission();
    }
  };

  const submitGuess = async (guessValue?: string): Promise<boolean> => {
    const guess = guessValue?.trim() ?? "";

    if (gameState.gameOver || !currentEventPuzzle || !guess || gameState.isSubmitting) {
      return false;
    }

    const key = guessKey(guess);
    if (gameState.guessHistory.some((prior) => guessKey(prior.text) === key)) {
      setError({ message: "Already tried. Your turns are unchanged." });
      return false;
    }

    // Start audio while the browser still considers this a direct user gesture.
    void playInterfaceSound("submit");

    // Must have a session cookie before scoring. ensureGuest sets cookies even
    // if React auth state hasn't re-rendered yet — continue after success.
    if (!userId) {
      const created = await ensureGuest().catch(() => null);
      if (!created) {
        toast({
          title: "Session error",
          description:
            "Couldn’t start your guest session. Check your connection, then refresh and try again.",
          variant: "destructive",
        });
        void playInterfaceSound("failure");
        return false;
      }
    }

    dispatch({ type: "SET_IS_SUBMITTING", payload: true });
    const previousAttemptsLeft = gameState.attemptsLeft;
    const previousLastSubmittedGuess = gameState.lastSubmittedGuess;
    const guessToCheck = guess;
    const timeTaken = Math.floor((Date.now() - gameState.startTime) / 1000);
    const difficultyLevel = typeof gameData.difficulty === "number" ? gameData.difficulty : 5;

    try {
      const response = await fetch("/api/puzzles/guess", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Rebuzzle-Daily-Only": "true",
        },
        body: JSON.stringify({
          puzzleId: gameData.id,
          guess: guessToCheck,
          playMode: "extended",
          timeSpentSeconds: timeTaken,
          hintsUsed: gameState.hintsUsed,
          consecutiveCold: consecutiveColdRef.current,
        }),
      });

      let result: {
        duplicateGuess?: boolean;
        success?: boolean;
        correct?: boolean;
        similarity?: number;
        attemptNumber?: number;
        attemptsLeft?: number;
        gameOver?: boolean;
        phase?: string;
        scoreLocked?: boolean;
        playMode?: string;
        locked?: boolean;
        wasSuccessful?: boolean;
        wordResults?: WordResult[];
        answer?: string;
        explanation?: string;
        pointsEarned?: number;
        reaction?: GuessReaction;
        unlockedAchievement?: { name?: string };
        isLucky?: boolean;
        hasDailyBonus?: boolean;
        dailyBonusMultiplier?: number;
        streak?: number;
        maxStreak?: number;
        streakFreezes?: number;
        streakFrozen?: boolean;
        guessDistribution?: number[];
        recentPlayDates?: string[];
        reloadDaily?: boolean;
        error?: string;
      };
      if (response.ok || response.status === 409) {
        result = (await response.json()) as typeof result;
      } else {
        fail(`Guess failed (${response.status})`);
      }

      if (response.status === 409 && result.duplicateGuess) {
        // The server may have accepted a prior submission whose response was lost.
        setError({ message: "Already tried. Your turns are unchanged." });
        setRefresh({ board: gameData.id, owner: userId ?? null });
        return false;
      }
      const outcome = classifyGuessResponse(response.status, result);

      // The player's day rolled over while this board was open: nothing was
      // recorded, so load today's puzzle instead of rendering a terminal result.
      if (outcome === "reload-daily") {
        toast({
          title: "A new puzzle is ready",
          description: "Your day rolled over. Loading today's puzzle…",
        });
        dispatch({ type: "SET_IS_SUBMITTING", payload: false });
        window.location.reload();
        return false;
      }

      // Already locked / replay blocked — stay in-thread, don't hard-cut away.
      // A winning or final guess also reports `locked: true` (the day is now
      // closed) but with `success: true`; that must fall through to the
      // celebration path with the real attempt count, streak and points.
      if (outcome === "locked") {
        // Another client may have finished on any turn. Fetch the real history
        // and result instead of inventing a final guess or replaying feedback.
        setRefresh({ board: gameData.id, owner: userId ?? null });
        toast({
          title: "This daily is complete",
          description: "Refreshing your saved result…",
        });
        dispatch({ type: "SET_IS_SUBMITTING", payload: false });
        return false;
      }

      if (!response.ok || !result.success) {
        fail(result.error || "Failed to process guess");
      }

      const scoreLockedAfterGuess =
        result.scoreLocked ?? (result.phase === "score_locked" || result.phase === "continuing");

      dispatch({
        type: "SET_DAILY_PLAY_STATE",
        payload: {
          phase: result.phase,
          scoreLocked: scoreLockedAfterGuess,
          playMode: result.playMode ?? "extended",
        },
      });

      const wordResults: WordResult[] = result.wordResults || [];
      const attemptNumber =
        result.attemptNumber ?? gameSettings.maxAttempts - previousAttemptsLeft + 1;

      if (typeof result.similarity === "number") {
        setClosestSimilarity((prev) => Math.max(prev, result.similarity ?? 0));
      }

      // Post the turn the moment the server answers. The reaction is derived
      // from the similarity score server-side, so this is instant.
      const reaction = result.reaction;
      setAcceptedTurn(attemptNumber);
      const turnId = ++turnSeq.current;
      if (!reaction) {
        setTurns((previous) => [
          ...previous,
          {
            id: turnId,
            attemptNumber,
            text: guessToCheck,
            tier: result.correct
              ? "correct"
              : (result.similarity ?? 0) >= 70
                ? "close"
                : (result.similarity ?? 0) >= 40
                  ? "warm"
                  : "cold",
            line: result.correct ? "You found the connection." : "Take another look at the clues.",
            wordResults: wordResults.map((word) => ({ ...word, similarity: word.similarity ?? 0 })),
          },
        ]);
      }
      if (reaction) {
        if (reaction.tier === "close") {
          setHadNearMiss(true);
        }
        if (reaction.tier === "cold") {
          consecutiveColdRef.current += 1;
        } else {
          consecutiveColdRef.current = 0;
        }
        setTurns((prev) => [
          ...prev,
          {
            id: turnId,
            text: guessToCheck,
            attemptNumber,
            tier: reaction.tier,
            line: reaction.line,
            wordResults: wordResults.map((w) => ({
              word: w.word,
              correct: w.correct,
              similarity: w.similarity ?? 0,
            })),
          },
        ]);
      }

      if (result.correct) {
        void playInterfaceSound("success");
        const attempts = attemptNumber;
        const earnedPoints =
          scoreLockedAfterGuess && attemptNumber > gameSettings.maxAttempts
            ? 0
            : (result.pointsEarned ??
              calculateGamePoints(attempts, timeTaken, userStats.streak + 1, difficultyLevel));

        const winningHistory = [
          ...gameState.guessHistory,
          {
            text: guessToCheck,
            timestamp: new Date(),
            wordResults,
            attemptNumber: attempts,
          },
        ];

        dispatch({
          type: "ADD_GUESS_HISTORY",
          payload: {
            text: guessToCheck,
            timestamp: new Date(),
            wordResults,
            attemptNumber: attempts,
          },
        });

        if (typeof result.answer === "string" && result.answer.trim()) {
          setRevealedAnswer(result.answer.trim());
          setRevealedExplanation(result.explanation?.trim() || null);
        }
        if (result.unlockedAchievement?.name) {
          setUnlockedAchievementName(result.unlockedAchievement.name);
        }
        recordPlayDay();
        setShowGuestSave(shouldPromptGuestSave());

        // Let Eve finish in parallel with the result.
        if (reaction) {
          try {
            writeLocalStorage("lastEveClosingLine", reaction.line);
          } catch {
            // Ignore quota / private mode.
          }
          void streamQuip(turnId, guessToCheck, reaction.tier);
        }

        const previousBest = userStats.fastestSolveSeconds;
        setPreviousBestSeconds(
          typeof previousBest === "number" && previousBest > 0 ? previousBest : null
        );

        setCompletionState(true, guessToCheck, attempts, {
          serverScore: earnedPoints,
          scoreLocked: scoreLockedAfterGuess && attemptNumber > gameSettings.maxAttempts,
          celebrate: true,
          isLucky: Boolean(result.isLucky),
          dailyBonusMultiplier:
            typeof result.dailyBonusMultiplier === "number"
              ? result.dailyBonusMultiplier
              : undefined,
        });

        const cleanWin = gameState.hintsUsed === 0;
        const serverStreak =
          typeof result.streak === "number" ? result.streak : userStats.streak + 1;
        setStreakFrozen(Boolean(result.streakFrozen));
        const newStats = { ...userStats };
        newStats.totalGames += 1;
        newStats.wins += 1;
        newStats.streak = serverStreak;
        newStats.maxStreak = Math.max(
          newStats.maxStreak,
          typeof result.maxStreak === "number" ? result.maxStreak : serverStreak
        );
        newStats.points += earnedPoints;
        newStats.level = calculateLevel(newStats.points);
        newStats.lastPlayDate = new Date().toISOString();
        newStats.noHintStreak = cleanWin ? (userStats.noHintStreak || 0) + 1 : 0;
        if (typeof result.streakFreezes === "number") {
          newStats.streakFreezes = result.streakFreezes;
        }
        if (Array.isArray(result.guessDistribution)) {
          newStats.guessDistribution = result.guessDistribution;
        }
        if (Array.isArray(result.recentPlayDates)) {
          newStats.recentPlayDates = result.recentPlayDates;
        }
        if (previousBest == null || previousBest <= 0 || timeTaken < previousBest) {
          newStats.fastestSolveSeconds = timeTaken;
        }
        setUserStats(newStats);
        publishPlayerStats(newStats);

        trackPuzzleCompletion({
          puzzleId: gameData.id || "unknown",
          puzzleType,
          difficulty:
            typeof gameData.difficulty === "number"
              ? gameData.difficulty.toString()
              : gameData.difficulty || "medium",
          attempts,
          hintsUsed: gameState.hintsUsed,
          completionTime: timeTaken * 1000,
          score: earnedPoints,
        });
        trackEvent(analyticsEvents.GAME_COMPLETE, {
          puzzleId: gameData.id,
          puzzleType,
          attempts,
          hintsUsed: gameState.hintsUsed,
          score: earnedPoints,
        });

        // Persist solution + completion for game-over (server reveals only after lock)
        if (result.answer || result.explanation) {
          writeLocalStorage(
            "lastGameSolution:v1",
            JSON.stringify({
              answer: result.answer,
              explanation: result.explanation,
              puzzleId: gameData.id,
              puzzleDate: getLocalPuzzleDate(),
            })
          );
        }
        writeLocalStorage(
          "lastGameCompletion:v1",
          JSON.stringify({
            guessHistory: winningHistory,
            timeTaken,
            usedHints: gameState.hintsUsed,
            streak: serverStreak,
            score: earnedPoints,
          })
        );

        return true;
      }

      // Incorrect guess
      const newAttemptsLeft = result.attemptsLeft ?? previousAttemptsLeft - 1;
      dispatch({ type: "SET_ATTEMPTS_LEFT", payload: newAttemptsLeft });
      dispatch({ type: "SET_LAST_SUBMITTED_GUESS", payload: guessToCheck });

      dispatch({
        type: "ADD_GUESS_HISTORY",
        payload: {
          text: guessToCheck,
          timestamp: new Date(),
          wordResults,
          attemptNumber,
        },
      });

      if (result.gameOver || (newAttemptsLeft <= 0 && !scoreLockedAfterGuess)) {
        void playInterfaceSound("failure");

        if (typeof result.answer === "string" && result.answer.trim()) {
          setRevealedAnswer(result.answer.trim());
          setRevealedExplanation(result.explanation?.trim() || null);
        }
        recordPlayDay();
        setShowGuestSave(shouldPromptGuestSave());

        // Let Eve finish in parallel with the result.
        if (reaction) {
          try {
            writeLocalStorage("lastEveClosingLine", reaction.line);
          } catch {
            // Ignore quota / private mode.
          }
          void streamQuip(turnId, guessToCheck, reaction.tier);
        }

        setCompletionState(false, guessToCheck, gameSettings.maxAttempts);
        setStreakFrozen(Boolean(result.streakFrozen));

        const newStats = { ...userStats };
        newStats.totalGames += 1;
        // A loss keeps the streak; only a missed day can break it.
        newStats.streak = typeof result.streak === "number" ? result.streak : userStats.streak;
        newStats.maxStreak = Math.max(
          newStats.maxStreak,
          typeof result.maxStreak === "number" ? result.maxStreak : newStats.maxStreak
        );
        newStats.noHintStreak = 0;
        newStats.lastPlayDate = new Date().toISOString();
        if (typeof result.streakFreezes === "number") {
          newStats.streakFreezes = result.streakFreezes;
        }
        if (Array.isArray(result.guessDistribution)) {
          newStats.guessDistribution = result.guessDistribution;
        }
        if (Array.isArray(result.recentPlayDates)) {
          newStats.recentPlayDates = result.recentPlayDates;
        }
        setUserStats(newStats);
        publishPlayerStats(newStats);

        trackPuzzleAbandon({
          puzzleId: gameData.id || "unknown",
          puzzleType,
          attempts: gameSettings.maxAttempts,
          hintsUsed: gameState.hintsUsed,
        });
        trackEvent(analyticsEvents.PUZZLE_ABANDON, {
          puzzleId: gameData.id,
          puzzleType,
          attempts: gameSettings.maxAttempts,
          hintsUsed: gameState.hintsUsed,
        });

        if (result.answer || result.explanation) {
          writeLocalStorage(
            "lastGameSolution:v1",
            JSON.stringify({
              answer: result.answer,
              explanation: result.explanation,
              puzzleId: gameData.id,
              puzzleDate: getLocalPuzzleDate(),
            })
          );
        }

        const completionData = {
          guessHistory: [
            ...gameState.guessHistory,
            {
              text: guessToCheck,
              timestamp: new Date(),
              wordResults,
              attemptNumber: gameSettings.maxAttempts,
            },
          ],
          timeTaken,
          usedHints: gameState.hintsUsed,
          streak: newStats.streak,
          score: 0,
        };
        writeLocalStorage("lastGameCompletion:v1", JSON.stringify(completionData));

        return true;
      }

      trackEvent(analyticsEvents.GUESS_SUBMITTED, {
        puzzleId: gameData.id || "unknown",
        puzzleType,
        attemptNumber,
        isCorrect: false,
      });

      const overallSimilarity =
        typeof result.similarity === "number"
          ? result.similarity
          : wordResults.length > 0
            ? Math.round(
                wordResults.reduce((acc, w) => acc + (w.similarity ?? 0), 0) / wordResults.length
              )
            : 0;

      handleIncorrectGuess(newAttemptsLeft, overallSimilarity, reaction?.tier);

      // Eve's riff arrives behind the instant line, in its own bubble.
      if (reaction) {
        void streamQuip(turnId, guessToCheck, reaction.tier);
      }
    } catch (error) {
      console.error("Error processing guess:", error);
      void playInterfaceSound("failure");
      dispatch({ type: "SET_ATTEMPTS_LEFT", payload: previousAttemptsLeft });
      dispatch({ type: "SET_LAST_SUBMITTED_GUESS", payload: previousLastSubmittedGuess });
      setError({
        message: "We couldn’t confirm your guess. Check your connection and try again.",
      });
      return false;
    } finally {
      dispatch({ type: "SET_IS_SUBMITTING", payload: false });
    }
    return true;
  };

  const revealDailyAnswer = async () => {
    if (gameState.gameOver || !gameState.scoreLocked || gameState.isSubmitting) return;
    dispatch({ type: "SET_IS_SUBMITTING", payload: true });
    setError(null);
    try {
      const response = await fetch("/api/puzzles/reveal", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Rebuzzle-Daily-Only": "true",
        },
        body: JSON.stringify({ puzzleId: gameData.id }),
      });
      const result = (await response.json()) as {
        success?: boolean;
        puzzleId?: string;
        phase?: string;
        scoreLocked?: boolean;
        correct?: boolean;
        wasSuccessful?: boolean;
        gameOver?: boolean;
        attempts?: Array<{
          guess: string;
          correct: boolean;
          attemptNumber: number;
          reaction?: GuessReaction;
          wordResults?: WordResult[];
        }>;
        answer?: string;
        explanation?: string;
        pointsEarned?: number;
        error?: string;
      };
      if (!response.ok || !result.success || result.puzzleId !== gameData.id) {
        throw new Error(
          result.error || "Couldn’t reveal this puzzle yet. Refresh progress and try again."
        );
      }

      const serverAttempts = result.attempts ?? [];
      const attempts = Math.max(serverAttempts.length, gameState.guessHistory.length);
      const authoritativeHistory =
        serverAttempts.length >= gameState.guessHistory.length && serverAttempts.length > 0
          ? serverAttempts.map((attempt) => ({
              text: attempt.guess,
              timestamp: new Date(),
              wordResults: attempt.wordResults ?? [],
              attemptNumber: attempt.attemptNumber,
            }))
          : gameState.guessHistory;
      const finalGuess = serverAttempts.at(-1)?.guess ?? gameState.guessHistory.at(-1)?.text ?? "";
      const solved = Boolean(result.wasSuccessful ?? result.correct);
      if (serverAttempts.length > gameState.guessHistory.length) {
        const previousTurns = new Map(turns.map((turn) => [turn.attemptNumber, turn]));
        setTurns(
          serverAttempts.map((attempt) => {
            const previous = previousTurns.get(attempt.attemptNumber);
            return {
              id: attempt.attemptNumber,
              text: attempt.guess,
              attemptNumber: attempt.attemptNumber,
              tier: attempt.correct ? "correct" : (previous?.tier ?? "cold"),
              line:
                attempt.reaction?.line ??
                previous?.line ??
                (attempt.correct ? "You found the connection." : "Take another look at the clues."),
              wordResults: (attempt.wordResults ?? previous?.wordResults)?.map((word) => ({
                word: word.word,
                correct: word.correct,
                similarity: word.similarity ?? 0,
              })),
            };
          })
        );
        turnSeq.current = Math.max(
          turnSeq.current,
          ...serverAttempts.map((attempt) => attempt.attemptNumber)
        );
        dispatch({
          type: "RESTORE_SESSION",
          payload: {
            guessHistory: authoritativeHistory,
            finalGuess,
            lastSubmittedGuess: finalGuess,
            finalAttempts: attempts,
          },
        });
      }
      setRevealedAnswer(result.answer?.trim() || null);
      setRevealedExplanation(result.explanation || null);
      dispatch({
        type: "SET_DAILY_PLAY_STATE",
        payload: {
          phase: result.phase ?? "revealed",
          scoreLocked: result.scoreLocked ?? true,
          playMode: "extended",
        },
      });
      setCompletionState(solved, finalGuess, attempts, {
        serverScore: result.pointsEarned ?? 0,
        scoreLocked: true,
        celebrate: solved,
        revealed: !solved,
      });
      recordPlayDay();

      const newStats = { ...userStats, totalGames: userStats.totalGames + 1 };
      if (solved) {
        newStats.wins += 1;
        newStats.streak += 1;
        newStats.maxStreak = Math.max(newStats.maxStreak, newStats.streak);
      } else {
        newStats.noHintStreak = 0;
      }
      newStats.lastPlayDate = new Date().toISOString();
      setUserStats(newStats);
      publishPlayerStats(newStats);
      if (!solved) {
        trackPuzzleAbandon({
          puzzleId: gameData.id || "unknown",
          puzzleType,
          attempts,
          hintsUsed: gameState.hintsUsed,
        });
        trackEvent(analyticsEvents.PUZZLE_ABANDON, {
          puzzleId: gameData.id,
          puzzleType,
          attempts,
          hintsUsed: gameState.hintsUsed,
          revealed: true,
        });
      }
      writeLocalStorage(
        "lastGameSolution:v1",
        JSON.stringify({
          answer: result.answer,
          explanation: result.explanation,
          puzzleId: gameData.id,
          puzzleDate: getLocalPuzzleDate(),
        })
      );
      writeLocalStorage(
        "lastGameCompletion:v1",
        JSON.stringify({
          guessHistory: authoritativeHistory,
          timeTaken: Math.max(0, Math.floor((Date.now() - gameState.startTime) / 1000)),
          usedHints: gameState.hintsUsed,
          streak: newStats.streak,
          score: result.pointsEarned ?? 0,
        })
      );
    } catch (revealError) {
      setError({
        message: "We couldn’t confirm the reveal. Your guesses are still saved.",
        details: revealError instanceof Error ? revealError.message : undefined,
      });
    } finally {
      dispatch({ type: "SET_IS_SUBMITTING", payload: false });
    }
  };

  const resultsHref = !gameState.gameOver
    ? "/game-over"
    : buildGameOverHref({
        success: gameState.wasSuccessful,
        guess: gameState.finalGuess || "",
        attempts: gameState.wasSuccessful ? gameState.finalAttempts : gameSettings.maxAttempts,
        timeTakenSeconds: gameState.timeTakenSeconds,
      });

  // A confirmed result is playable immediately, even while Eve is streaming.
  const chatLocked = gameState.gameOver;
  const lastTurn = turns.at(-1);

  // Quiet confetti only — no fullscreen celebration chrome.
  useEffect(() => {
    if (!chatLocked || !gameState.wasSuccessful || !pendingCelebrationRef.current) return;
    pendingCelebrationRef.current = false;
    haptics.celebration();
    window.requestAnimationFrame(() => {
      void fireConfetti({ durationMs: 680 });
    });
  }, [chatLocked, gameState.wasSuccessful]);

  // Share deep link → one quiet stage caption, not a banner.
  const [fromChallenge, setFromChallenge] = useState(false);

  useEffect(() => {
    const { fromShare } = parseBeatMeChallenge(window.location.search);
    if (!fromShare) return;
    setFromChallenge(true);
    try {
      const url = new URL(window.location.href);
      for (const name of ["beat", "from", "source"]) url.searchParams.delete(name);
      window.history.replaceState({}, "", url.pathname + url.search);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (
      !shouldReportShareArrival({
        fromShare: fromChallenge,
        userId,
        authLoading,
        sessionRestoreSucceeded,
        alreadyReported: shareArrivalReportedRef.current,
      })
    ) {
      return;
    }
    shareArrivalReportedRef.current = true;
    void fetch("/api/native/analytics", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventType: "daily_opened", source: "share" }),
    }).catch(() => {
      // Growth reporting is best-effort; it never blocks the daily puzzle.
    });
  }, [authLoading, fromChallenge, sessionRestoreSucceeded, userId]);

  useEffect(() => {
    if (!(chatLocked && gameState.wasSuccessful)) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/user/stats?timeframe=today&includeRank=true");
        if (!response.ok) return;
        const data = (await response.json()) as { rank?: number };
        if (!cancelled && typeof data.rank === "number" && data.rank > 0) {
          setDayRank(data.rank);
        }
      } catch {
        // Non-blocking
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chatLocked, gameState.wasSuccessful]);

  // Pace murmur from today's solve-time percentiles.
  useEffect(() => {
    if (!(chatLocked && gameState.wasSuccessful)) return;
    const elapsed = gameState.timeTakenSeconds;
    if (elapsed <= 0) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(
          `/api/puzzles/stats?puzzleId=${encodeURIComponent(gameData.id)}`,
          { credentials: "include" }
        );
        if (!response.ok) return;
        const data = (await response.json()) as {
          percentiles?: { p25?: number; p50?: number; p75?: number };
        };
        const p = data.percentiles;
        if (!p?.p50 || p.p50 <= 0 || cancelled) return;
        if (typeof p.p25 === "number" && elapsed <= p.p25) {
          setPaceLabel("Faster than most");
        } else if (elapsed <= p.p50) {
          setPaceLabel("Around the middle");
        } else {
          setPaceLabel(null);
        }
      } catch {
        // optional murmur
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chatLocked, gameState.wasSuccessful, gameState.timeTakenSeconds, gameData.id]);

  const stageCaption = (() => {
    const base = getPuzzleQuestion(puzzleType);
    if (hasThread || gameState.gameOver) return base;
    if (fromChallenge) return "Shared with you · one puzzle";
    if (isComeback) return "Welcome back · one puzzle";
    try {
      if (checkStreakGracePeriod().inGracePeriod && userStats.streak > 0) {
        return "Welcome back. Take your time.";
      }
    } catch {
      // ignore
    }
    if (isReturner && userStats.streak > 0) {
      return `${userStats.streak}-day streak · ${base}`;
    }
    return base;
  })();

  const resultCard = chatLocked ? (
    <SolveResultCard
      success={gameState.wasSuccessful}
      score={
        gameState.wasSuccessful &&
        acceptedTurn === null &&
        gameState.finalAttempts <= gameSettings.maxAttempts
          ? null
          : gameState.finalScore
      }
      streak={userStats.streak}
      attempts={gameState.finalAttempts}
      maxAttempts={gameSettings.maxAttempts}
      resultsHref={resultsHref}
      answer={revealedAnswer}
      revealed={gameState.phase === "revealed"}
      lateSolve={
        gameState.wasSuccessful &&
        gameState.scoreLocked &&
        gameState.finalAttempts > gameSettings.maxAttempts
      }
      nearMiss={hadNearMiss}
      isLucky={isLuckySolve}
      dayBonusMultiplier={dayBonusMultiplier}
      unlockedAchievementName={unlockedAchievementName}
      closestSimilarity={closestSimilarity > 0 ? closestSimilarity : null}
      maxStreak={userStats.maxStreak}
      dayRank={dayRank}
      hintsUsed={gameState.hintsUsed}
      explanation={revealedExplanation}
      noHintStreak={userStats.noHintStreak}
      puzzleId={gameData.id}
      timeTakenSeconds={gameState.timeTakenSeconds}
      previousBestSeconds={previousBestSeconds}
      paceLabel={paceLabel}
      totalPoints={userStats.points}
      showGuestSave={showGuestSave}
      streakFrozen={streakFrozen}
      streakFreezes={userStats.streakFreezes}
      guessDistribution={userStats.guessDistribution}
      recentPlayDates={userStats.recentPlayDates}
      totalGames={userStats.totalGames}
      wins={userStats.wins}
    />
  ) : null;

  const showStageChrome = !gameState.gameOver;
  const awaitingScoreLockDecision =
    gameState.scoreLocked && gameState.phase === "score_locked" && !continuedScoreLock;
  const sessionRestorePending = Boolean(userId) && !sessionRestored;

  // Puzzle data is already on the server-rendered board — never blank it for
  // auth/guest warm-up. Guest creation only disables submit (below).
  return (
    <>
      {/* Main content area - keyboard-aware layout */}
      <KeyboardAwareLayout>
        {({ isKeyboardVisible }) => {
          // After lock, keep the full thread — don't collapse for the keyboard.
          const keyboardOpen = isKeyboardVisible && !gameState.gameOver;
          // Locked days and an expanded mobile puzzle need a page scroller so
          // the thread sits in flow (pushed down) instead of sitting under the plate.
          const stageScrollable = isPlayStageScrollable({
            gameOver: gameState.gameOver,
            stageExpanded,
            keyboardOpen,
          });
          // Desktop keeps hero scale once chat appears; mobile docks and can toggle.
          const stageState = keyboardOpen
            ? "compact"
            : isNarrowViewport && (hasThread || gameState.gameOver) && !stageExpanded
              ? "docked"
              : "hero";
          const canToggleStage =
            isNarrowViewport && (hasThread || gameState.gameOver) && !keyboardOpen;

          const fresh =
            !hasThread && !keyboardOpen && !gameState.gameOver && !gameState.scoreLocked;
          return (
            <div
              className="daily-board flex h-full min-h-0 flex-col"
              data-fresh={fresh || undefined}
              data-finished={gameState.gameOver || undefined}
            >
              <div className="puzzle-area flex min-h-0 flex-1 flex-col overflow-hidden">
                <div
                  className={cn(
                    "play-stage flex min-h-0 flex-1 flex-col items-center px-4 md:px-6",
                    stageScrollable
                      ? "touch-pan-y justify-start gap-3 overflow-y-auto overscroll-y-contain py-[clamp(0.5rem,2vh,1rem)] pb-4"
                      : keyboardOpen
                        ? "overflow-hidden"
                        : "overflow-y-auto overscroll-y-contain",
                    !(stageScrollable || keyboardOpen) &&
                      (hasThread && isNarrowViewport && !stageExpanded
                        ? "justify-start py-[clamp(0.5rem,2vh,1rem)]"
                        : "justify-center justify-[safe_center] py-[clamp(0.5rem,2vh,1rem)]"),
                    keyboardOpen && !stageScrollable && "justify-start gap-1 pt-1 pb-0"
                  )}
                >
                  <div className="flex w-full max-w-2xl shrink-0 flex-col items-center">
                    <section aria-label="Puzzle" className="w-full shrink-0">
                      <div className={cn(showStageChrome && !keyboardOpen && "daily-card")}>
                        {showStageChrome && !keyboardOpen ? (
                          <div className="daily-heading">
                            <h1 className="daily-title">
                              <span className="daily-date">
                                Daily puzzle{dateLabel ? ` · ${dateLabel}` : ""}
                              </span>
                              {puzzleType === "rebus" ? "Rebus" : getPuzzleTypeName(puzzleType)}
                            </h1>
                            <div className="flex shrink-0 items-center gap-1">
                              <DifficultyBadge
                                className="daily-difficulty"
                                difficulty={currentEventPuzzle?.difficulty}
                                size="sm"
                              />
                              {preferences.showHints && gameData.hints?.length ? (
                                <HintBadge
                                  className="daily-hints"
                                  hints={gameData.hints}
                                  revealedHints={Math.min(
                                    gameState.hintsUsed,
                                    gameData.hints.length
                                  )}
                                  scoreLocked={gameState.scoreLocked}
                                  gameId={gameData.id}
                                  onHintReveal={(hintIndex) => {
                                    dispatch({ type: "REVEAL_HINT" });
                                    haptics.hint();
                                    void playInterfaceSound("hint");
                                    trackEvent(analyticsEvents.HINT_USED, {
                                      puzzleId: gameData.id || "unknown",
                                      hintIndex,
                                    });
                                  }}
                                />
                              ) : null}
                            </div>
                          </div>
                        ) : null}

                        <PuzzleStage
                          onToggleSize={
                            canToggleStage ? () => setStageExpanded((prev) => !prev) : undefined
                          }
                          puzzle={puzzleDisplay}
                          puzzleType={puzzleType}
                          question={keyboardOpen || showStageChrome ? undefined : stageCaption}
                          sizeExpanded={stageExpanded}
                          state={stageState}
                          visual={gameData.visual}
                        />
                        {fresh && (
                          <DailyTurns
                            turns={turns}
                            maximum={gameSettings.maxAttempts}
                            remaining={gameState.attemptsLeft}
                            locked={false}
                            finished={false}
                            justAccepted={null}
                          />
                        )}
                      </div>
                      {!keyboardOpen && showStageChrome && !hasThread && (
                        <p className="puzzle-stage-caption">{stageCaption}</p>
                      )}
                      {!keyboardOpen && gameData.metadata?.attribution?.username ? (
                        <CreatorAttribution
                          className="mt-3"
                          credit={{
                            username: gameData.metadata.attribution.username,
                            profilePath: gameData.metadata.attribution.profilePath,
                          }}
                        />
                      ) : null}
                      {expiredReview &&
                      dismissedExpiredReviewId !== expiredReview.puzzleId &&
                      !keyboardOpen ? (
                        <aside className="mt-3 rounded-xl border border-border/70 bg-card/70 px-3.5 py-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-medium text-foreground text-sm">
                                Yesterday’s unfinished puzzle
                              </p>
                              <p className="mt-1 text-muted-foreground text-xs leading-relaxed">
                                Today’s puzzle is ready. Review yesterday’s connection whenever you
                                like.
                              </p>
                            </div>
                            <button
                              aria-label="Dismiss yesterday’s puzzle review"
                              className="min-h-11 min-w-11 rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                              onClick={() => {
                                setDismissedExpiredReviewId(expiredReview.puzzleId);
                                setShowExpiredReview(false);
                              }}
                              type="button"
                            >
                              <span aria-hidden>×</span>
                            </button>
                          </div>
                          {showExpiredReview ? (
                            <div className="mt-3 border-t border-border/70 pt-3">
                              <p
                                className="font-semibold text-foreground text-base"
                                data-testid="expiredReviewAnswer"
                              >
                                {expiredReview.answer}
                              </p>
                              {expiredReview.explanation ? (
                                <p className="mt-1 text-muted-foreground text-sm leading-relaxed">
                                  {expiredReview.explanation}
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <button
                              className="mt-2 min-h-11 font-medium text-brand text-sm underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                              onClick={() => setShowExpiredReview(true)}
                              type="button"
                            >
                              Review yesterday’s answer
                            </button>
                          )}
                        </aside>
                      ) : null}
                    </section>

                    {keyboardOpen && lastTurn ? (
                      <p
                        className={cn(
                          "mt-1.5 w-full truncate text-center text-xs leading-5",
                          lastTurn.tier === "close" || lastTurn.tier === "warm"
                            ? "text-warning"
                            : "text-muted-foreground"
                        )}
                      >
                        <span className="font-medium text-xs text-subtle">{lastTurn.text}</span>
                        <span className="mx-1.5 text-border-strong">·</span>
                        Eve · {lastTurn.line}
                      </p>
                    ) : null}
                  </div>

                  {resultCard ? (
                    <div className="w-full max-w-2xl shrink-0">
                      <DailyTurns
                        turns={turns}
                        maximum={gameSettings.maxAttempts}
                        remaining={gameState.attemptsLeft}
                        locked={
                          gameState.scoreLocked &&
                          (!gameState.wasSuccessful ||
                            gameState.finalAttempts > gameSettings.maxAttempts)
                        }
                        finished
                        justAccepted={acceptedTurn}
                      />
                      {resultCard}
                    </div>
                  ) : null}
                  {hasThread && !keyboardOpen ? (
                    <GuessThread
                      className="mt-[clamp(0.75rem,2.5vh,1.25rem)] max-w-2xl"
                      layout={stageScrollable ? "stack" : "scroll"}
                      turns={turns}
                    />
                  ) : null}
                </div>
              </div>

              {/* Error display - positioned above input area */}
              {error && (
                <div className="rb-enter mx-4 mb-2 flex justify-center" role="alert">
                  <div className="rounded-lg border border-destructive/25 bg-card p-4 text-center shadow-lg">
                    <p className="font-medium text-destructive text-sm">{error.message}</p>
                    {error.details && (
                      <p className="mt-1.5 text-muted-foreground text-xs">{error.details}</p>
                    )}
                    <Button
                      className="mt-3"
                      onClick={() => setError(null)}
                      size="sm"
                      variant="outline"
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              )}

              <section
                aria-label={chatLocked ? "Next puzzle" : "Answer input"}
                className={cn(
                  "input-area play-dock z-30 shrink-0 px-4 md:px-6",
                  keyboardOpen ? "pt-1.5 pb-1.5" : "pt-5 pb-safe-lg"
                )}
              >
                <div className="mx-auto max-w-2xl">
                  {chatLocked ? (
                    <ChatLockedDock nextPlayTime={gameState.nextPlayTime} />
                  ) : (
                    <div className="play-dock-panel">
                      {!keyboardOpen && !fresh && (
                        <DailyTurns
                          turns={turns}
                          maximum={gameSettings.maxAttempts}
                          remaining={gameState.attemptsLeft}
                          locked={gameState.scoreLocked}
                          finished={false}
                          justAccepted={acceptedTurn}
                        />
                      )}
                      {gameState.scoreLocked && !keyboardOpen ? (
                        <div
                          aria-live="polite"
                          className="mb-3 rounded-xl border border-brand/25 bg-card/90 px-3.5 py-3"
                          data-testid="scoreLockedCard"
                          role="status"
                        >
                          <p
                            className="font-medium text-foreground text-sm"
                            data-testid="scoreLockedMessage"
                          >
                            Your three scored guesses are saved. Take as long as you need to find
                            the connection.
                          </p>
                          {awaitingScoreLockDecision ? (
                            <div className="mt-2 flex gap-2">
                              <Button
                                className="min-h-11 flex-1"
                                data-testid="continueSolving"
                                onClick={() => setContinuedScoreLock(true)}
                                type="button"
                              >
                                Keep solving
                              </Button>
                              <Button
                                className="min-h-11"
                                data-testid="revealAnswer"
                                disabled={gameState.isSubmitting}
                                onClick={() => void revealDailyAnswer()}
                                type="button"
                                variant="outline"
                              >
                                Reveal
                              </Button>
                            </div>
                          ) : (
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <p className="text-muted-foreground text-xs">
                                Score locked · puzzle still open
                              </p>
                              <button
                                className="min-h-11 px-2 font-medium text-brand text-xs underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                data-testid="revealAnswer"
                                onClick={() => void revealDailyAnswer()}
                                type="button"
                              >
                                Reveal answer
                              </button>
                            </div>
                          )}
                        </div>
                      ) : null}
                      {!awaitingScoreLockDecision && (
                        <SmartAnswerInput
                          disabled={
                            gameState.gameOver ||
                            gameState.isSubmitting ||
                            sessionRestorePending ||
                            awaitingScoreLockDecision ||
                            (!userId && isCreatingGuest)
                          }
                          isSubmitting={gameState.isSubmitting || isCreatingGuest}
                          onSubmit={handleGuess}
                        />
                      )}
                    </div>
                  )}
                </div>
              </section>
            </div>
          );
        }}
      </KeyboardAwareLayout>
    </>
  );
}
