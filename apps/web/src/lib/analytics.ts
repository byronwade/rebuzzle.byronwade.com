import { getSessionId } from "./session-tracker";

/**
 * Analytics Tracking Module
 *
 * Provides event tracking for user actions, puzzle interactions, and content views.
 * Events are sent to MongoDB for detailed analysis.
 *
 * @example
 * ```tsx
 * import { trackEvent, analyticsEvents, trackPuzzleCompletion } from "@/lib/analytics";
 *
 * // Track a custom event
 * trackEvent(analyticsEvents.HINT_USED, { puzzleId: "123", hintIndex: 1 });
 *
 * // Track puzzle completion with helper
 * trackPuzzleCompletion({ puzzleId: "123", attempts: 2, score: 80 });
 * ```
 */

/** All available analytics event types */
export const analyticsEvents = {
  // User events
  USER_SIGNUP: "user_signup",
  USER_LOGIN: "user_login",
  USER_RETURN: "user_return",
  USER_VISIT: "user_visit",
  // Puzzle events
  PUZZLE_START: "puzzle_start",
  PUZZLE_COMPLETE: "puzzle_complete",
  PUZZLE_ABANDON: "puzzle_abandon",
  GUESS_SUBMITTED: "guess_submitted",
  HINT_USED: "hint_used",
  // Game events (legacy)
  GAME_START: "game_start",
  GAME_COMPLETE: "game_complete",
  HINTS_REVEALED: "hints_revealed",
  // Content events
  BLOG_POST_VIEW: "blog_post_view",
  BLOG_ANSWER_REVEALED: "blog_answer_revealed",
  LEADERBOARD_VIEW: "leaderboard_view",
} as const;

/** Type for analytics event names */
export type AnalyticsEventName = (typeof analyticsEvents)[keyof typeof analyticsEvents];

/** Type-safe event data for different event types */
export interface AnalyticsEventData {
  [analyticsEvents.USER_SIGNUP]: { method?: string };
  [analyticsEvents.USER_LOGIN]: { isReturningUser?: boolean };
  [analyticsEvents.USER_RETURN]: { userId?: string };
  [analyticsEvents.USER_VISIT]: { isReturningUser?: boolean };
  [analyticsEvents.PUZZLE_START]: { puzzleId: string; puzzleType?: string; difficulty?: string };
  [analyticsEvents.PUZZLE_COMPLETE]: {
    puzzleId: string;
    puzzleType?: string;
    difficulty?: string;
    attempts: number;
    hintsUsed: number;
    completionTime?: number;
    score: number;
  };
  [analyticsEvents.PUZZLE_ABANDON]: {
    puzzleId: string;
    puzzleType?: string;
    attempts?: number;
    hintsUsed?: number;
  };
  [analyticsEvents.GUESS_SUBMITTED]: {
    puzzleId: string;
    isCorrect: boolean;
    attemptNumber: number;
  };
  [analyticsEvents.HINT_USED]: { puzzleId: string; hintIndex: number };
  [analyticsEvents.BLOG_POST_VIEW]: { slug: string; puzzleId?: string };
  [analyticsEvents.BLOG_ANSWER_REVEALED]: { slug: string };
  [analyticsEvents.LEADERBOARD_VIEW]: { timeframe?: string };
}

/**
 * Get user ID from localStorage (if authenticated)
 */
function getUserId(): string | undefined {
  if (typeof window === "undefined") {
    return;
  }

  try {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      const user = JSON.parse(userStr);
      return user.id;
    }
  } catch {
    // Ignore parse errors
  }

  return;
}

/**
 * Track event (client-side)
 * Sends to Vercel Analytics and stores in MongoDB via API
 */
export function trackEvent(eventName: string, eventData?: Record<string, any>): void {
  const sessionId = getSessionId();
  if (!sessionId) return;
  const userId = getUserId();

  // In development, log to console
  if (process.env.NODE_ENV === "development") {
    console.log("Analytics Event:", eventName, {
      sessionId,
      userId,
      ...eventData,
    });
  }

  // Forward to an optional browser analytics hook when configured.
  try {
    // Filter out undefined values for the browser hook.
    const cleanEventData: Record<string, string | number | boolean> = eventData
      ? Object.fromEntries(
          Object.entries(eventData).filter(([_, value]) => value !== undefined) as [
            string,
            string | number | boolean,
          ][]
        )
      : {};

    // Send to Google Analytics if available
    if (typeof window !== "undefined" && "gtag" in window) {
      // @ts-expect-error
      window.gtag("event", eventName, { sessionId, userId, ...cleanEventData });
    }
  } catch (error) {
    console.error("Error sending optional browser analytics:", error);
  }

  // Store in MongoDB via API (non-blocking)
  if (typeof window !== "undefined") {
    fetch("/api/analytics/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: eventName,
        sessionId,
        userId,
        metadata: eventData || {},
      }),
    }).catch((error) => {
      // Silently fail - analytics shouldn't break the app
      if (process.env.NODE_ENV === "development") {
        console.error("Error storing event in MongoDB:", error);
      }
    });
  }
}

/**
 * Track user session start
 */
export function trackUserSession(): string | undefined {
  const sessionId = getSessionId();
  if (!sessionId) return;

  const now = Date.now();
  let lastVisit: string | null;
  try {
    lastVisit = localStorage.getItem("analytics_last_visit");
    localStorage.setItem("analytics_last_visit", String(now));
  } catch {
    return;
  }

  if (!lastVisit || now - Number.parseInt(lastVisit, 10) > 30 * 60 * 1000) {
    trackEvent(analyticsEvents.USER_VISIT, { isReturningUser: !!lastVisit });
    const userId = getUserId();
    if (lastVisit && userId) {
      trackEvent(analyticsEvents.USER_RETURN, { userId });
    }
  }

  return sessionId;
}

/**
 * Track puzzle completion
 */
export function trackPuzzleCompletion(data: {
  puzzleId: string;
  puzzleType?: string;
  difficulty?: string;
  attempts: number;
  hintsUsed: number;
  completionTime?: number;
  score: number;
}): void {
  trackEvent(analyticsEvents.PUZZLE_COMPLETE, {
    puzzleId: data.puzzleId,
    puzzleType: data.puzzleType,
    difficulty: data.difficulty,
    attempts: data.attempts,
    hintsUsed: data.hintsUsed,
    completionTime: data.completionTime,
    score: data.score,
  });
}

/**
 * Track puzzle start
 */
export function trackPuzzleStart(data: {
  puzzleId: string;
  puzzleType?: string;
  difficulty?: string;
}): void {
  trackEvent(analyticsEvents.PUZZLE_START, {
    puzzleId: data.puzzleId,
    puzzleType: data.puzzleType,
    difficulty: data.difficulty,
  });
}

/**
 * Track puzzle abandonment
 */
export function trackPuzzleAbandon(data: {
  puzzleId: string;
  puzzleType?: string;
  attempts?: number;
  hintsUsed?: number;
}): void {
  trackEvent(analyticsEvents.PUZZLE_ABANDON, {
    puzzleId: data.puzzleId,
    puzzleType: data.puzzleType,
    attempts: data.attempts,
    hintsUsed: data.hintsUsed,
  });
}

/**
 * Track user return (server-side)
 */
async function trackUserReturnServerSide(userId: string): Promise<void> {
  try {
    await fetch("/api/analytics/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: analyticsEvents.USER_RETURN,
        userId,
        sessionId: getSessionId(),
        metadata: {},
      }),
    });
  } catch (error) {
    // Silently fail
    if (process.env.NODE_ENV === "development") {
      console.error("Error tracking user return:", error);
    }
  }
}
