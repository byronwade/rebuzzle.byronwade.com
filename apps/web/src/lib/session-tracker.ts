/**
 * Optional browser analytics. A player can still open the board and submit a
 * guess when site storage is denied or out of space.
 */
const SESSION_ID_KEY = "analytics_session_id";
const LAST_VISIT_KEY = "analytics_last_visit";
const SESSION_START_KEY = "analytics_session_start";
const SESSION_TIMEOUT = 30 * 60 * 1000;

export interface SessionData {
  sessionId: string;
  startTime: number;
  isReturningUser: boolean;
  userId?: string;
}

export function getSessionId(): string | undefined {
  if (typeof window === "undefined") return;
  try {
    const stored = window.localStorage.getItem(SESSION_ID_KEY);
    if (stored) return stored;
    const id = `session_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    window.localStorage.setItem(SESSION_ID_KEY, id);
    return id;
  } catch {
    // Don't invent a fallback identity when the player blocks storage.
    return;
  }
}

export function initializeSession(userId?: string): SessionData | undefined {
  const sessionId = getSessionId();
  if (!sessionId) return;
  try {
    const storage = window.localStorage;
    const now = Date.now();
    const lastVisit = storage.getItem(LAST_VISIT_KEY);
    const start = Number(storage.getItem(SESSION_START_KEY));
    const active = !!lastVisit && start > 0 && now - start < SESSION_TIMEOUT;
    if (!active) {
      storage.setItem(SESSION_START_KEY, String(now));
      storage.setItem(LAST_VISIT_KEY, String(now));
    }
    return { sessionId, startTime: active ? start : now, isReturningUser: !!lastVisit, userId };
  } catch {
    return;
  }
}

export function endSession(): void {
  if (typeof window === "undefined") return;
  try {
    const storage = window.localStorage;
    const sessionId = storage.getItem(SESSION_ID_KEY);
    const start = Number(storage.getItem(SESSION_START_KEY));
    if (!sessionId || !(start > 0)) return;
    storage.removeItem(SESSION_START_KEY);
    // A normal fetch is cancelled as the document leaves, especially on WebKit.
    void fetch("/api/analytics/events", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: "SESSION_END",
        sessionId,
        metadata: { duration: Date.now() - start },
      }),
    }).catch(() => {});
  } catch {
    // Losing access mid-session must never interrupt navigation.
  }
}

export function isReturningUser(): boolean {
  try {
    return typeof window !== "undefined" && !!window.localStorage.getItem(LAST_VISIT_KEY);
  } catch {
    return false;
  }
}

function refreshVisibleSession() {
  if (!document.hidden) initializeSession();
}

function handlePageHide(event: PageTransitionEvent) {
  // Back/forward cache suspends a live board. Its session continues on return.
  if (!event.persisted) endSession();
}

export function setupSessionTracking(userId?: string): SessionData | undefined {
  const session = initializeSession(userId);
  if (session) {
    // Repeated auth checks reuse the same listener identities.
    document.addEventListener("visibilitychange", refreshVisibleSession);
    window.addEventListener("pagehide", handlePageHide);
  }
  return session;
}
