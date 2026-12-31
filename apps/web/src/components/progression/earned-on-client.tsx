"use client";

import { useSyncExternalStore } from "react";
import { earnedLine } from "@/lib/progression/copy";

const neverChanges = () => () => {};

/** "Earned Oct 3, 2026". The server can't know the reader's time zone, so it leaves the day out. */
export function EarnedOn({ at }: { at: string }) {
  const text = useSyncExternalStore(
    neverChanges,
    () => earnedLine(at),
    () => "Earned"
  );
  return <time dateTime={at}>{text}</time>;
}
