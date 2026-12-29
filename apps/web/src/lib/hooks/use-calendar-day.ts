"use client";

import { useSyncExternalStore } from "react";
import { getLocalPuzzleDate } from "@/lib/game/daily-lock";

const emptySubscribe = () => () => {};

/**
 * The reader's own calendar day as YYYY-MM-DD. Null on the server, which does not
 * know it, and for the first drawing in the browser, so the two match.
 */
export function useLocalDay(): string | null {
  return useSyncExternalStore(
    emptySubscribe,
    () => getLocalPuzzleDate(),
    () => null
  );
}
