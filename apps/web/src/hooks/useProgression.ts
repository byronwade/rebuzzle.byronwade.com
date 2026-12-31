"use client";

import { useEffect, useState } from "react";
import { publishPlayerStats } from "@/lib/player-hud";
import type { ProgressionSnapshot } from "@/lib/progression/types";

const ENDPOINT = "/api/user/progress";
const TIMEOUT_MS = 15_000;

export type ProgressionState =
  | { status: "loading" | "failed" | "signed-out"; snapshot: null }
  | { status: "ready"; snapshot: ProgressionSnapshot };

const LOADING: ProgressionState = { status: "loading", snapshot: null };

/** Null when nobody is signed in. */
async function fetchProgression(signal: AbortSignal): Promise<ProgressionSnapshot | null> {
  const response = await fetch(ENDPOINT, { credentials: "include", cache: "no-store", signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Progress request failed: ${response.status}`);
  const { progression } = (await response.json()) as { progression?: ProgressionSnapshot };
  if (progression?.version !== 1) throw new Error("Progress response not understood");
  return progression;
}

/** A player's level, medals and goals. Loads once for each `owner`, and again on `retry`. */
export function useProgression(owner?: string | null): ProgressionState & { retry: () => void } {
  const [state, setState] = useState<ProgressionState>(LOADING);
  const [attempt, setAttempt] = useState(0);

  // A new owner or a retry is what asks for another load.
  useEffect(() => {
    let current = true;
    const request = new AbortController();
    const timer = window.setTimeout(() => request.abort(), TIMEOUT_MS);
    // react-doctor-disable-next-line react-doctor/set-state-in-effect, react-hooks-js/set-state-in-effect -- a reload has to leave the old player's numbers behind
    setState(LOADING);
    fetchProgression(request.signal)
      .then((snapshot): ProgressionState => {
        if (snapshot && current) {
          const { total, level } = snapshot.xp;
          publishPlayerStats({ level, xp: total });
        }
        return snapshot ? { status: "ready", snapshot } : { status: "signed-out", snapshot: null };
      })
      .catch((error: unknown): ProgressionState => {
        if (current) console.error("[progress] Could not load:", error);
        return { status: "failed", snapshot: null };
      })
      .then((next) => {
        window.clearTimeout(timer);
        if (current) setState(next);
      });
    return () => {
      current = false;
      window.clearTimeout(timer);
      request.abort();
    };
  }, [owner, attempt]);

  return { ...state, retry: () => setAttempt((count) => count + 1) };
}

const reported = new Set<string>();

/**
 * Tells the server this news has been shown, once for each snapshot. If that
 * fails, the same news is simply offered again next time.
 */
export function markProgressSeen({ evaluatedAt }: ProgressionSnapshot): void {
  if (reported.has(evaluatedAt)) return;
  reported.add(evaluatedAt);
  fetch(ENDPOINT, {
    method: "PATCH",
    credentials: "include",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ seenThrough: evaluatedAt }),
  })
    .then((response) => {
      if (!response.ok) reported.delete(evaluatedAt);
    })
    .catch(() => reported.delete(evaluatedAt));
}
