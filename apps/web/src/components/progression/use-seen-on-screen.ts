"use client";

import { type RefObject, useEffect, useRef } from "react";
import { markProgressSeen } from "@/hooks/useProgression";
import type { ProgressionSnapshot } from "@/lib/progression/types";

/** Reports a snapshot's news as seen once the element with this ref is really in view. */
export function useSeenOnScreen(
  news: ProgressionSnapshot | null
): RefObject<HTMLDivElement | null> {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!news || !element.current) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        watcher.disconnect();
        markProgressSeen(news);
      },
      { threshold: 0.5 }
    );
    watcher.observe(element.current);
    return () => watcher.disconnect();
  }, [news]);
  return element;
}
