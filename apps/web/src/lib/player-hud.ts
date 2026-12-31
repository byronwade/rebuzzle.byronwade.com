"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * Streak, level and XP for the header HUD.
 *
 * One fetch of /api/user/stats per session (re-run after a short TTL on
 * navigation), shared by every subscriber. The game publishes fresh numbers
 * after a finish so the HUD ticks up without another round trip.
 */
export type PlayerHudStats = {
  streak: number;
  level: number;
  /** Total XP. Null until the server has counted it for this player. */
  xp: number | null;
};

const REFRESH_AFTER_MS = 60_000;

let snapshot: PlayerHudStats | null = null;
let fetchedAt = 0;
let inflight: Promise<void> | null = null;
let ownerId: string | null = null;
// Bumped on every owner change, so another player's late response is dropped.
let generation = 0;
// Numbers published since the last load began. That load may have read the
// player's stats before the finish that changed them, so these win.
let published: Partial<PlayerHudStats> = {};
const listeners = new Set<() => void>();

function show(next: PlayerHudStats | null) {
  snapshot = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return snapshot;
}

function getServerSnapshot() {
  return null;
}

export function publishPlayerStats(stats: Partial<PlayerHudStats>) {
  published = { ...published, ...stats };
  if (!snapshot) return;
  fetchedAt = Date.now();
  show({ ...snapshot, ...stats });
}

function load() {
  if (inflight) return inflight;
  const requestGeneration = generation;
  published = {};
  const request: Promise<void> = fetch("/api/user/stats", { credentials: "include" })
    .then(async (response) => {
      if (!response.ok || requestGeneration !== generation) return;
      const { stats } = (await response.json()) as { stats?: Partial<PlayerHudStats> | null };
      if (requestGeneration !== generation) return;
      fetchedAt = Date.now();
      show({
        streak: stats?.streak ?? 0,
        level: stats?.level || 1,
        xp: stats?.xp ?? null,
        ...published,
      });
    })
    .catch(() => {})
    .finally(() => {
      if (inflight === request) inflight = null;
    });
  inflight = request;
  return request;
}

/** HUD stats for the signed-in (or guest) player; null until loaded or when signed out. */
export function usePlayerHud(userId: string | null, refreshKey?: string) {
  useEffect(() => {
    if (ownerId !== userId) {
      // Account switch or sign-out: never show the previous player's numbers.
      ownerId = userId;
      generation += 1;
      inflight = null;
      published = {};
      fetchedAt = 0;
      show(null);
    }
    if (!userId) return;
    if (Date.now() - fetchedAt < REFRESH_AFTER_MS) return;
    void load();
  }, [userId, refreshKey]);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
