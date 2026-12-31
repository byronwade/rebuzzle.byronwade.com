"use client";

import { BellRing, Sunrise } from "lucide-react";
import type { Ref } from "react";
import { AppLink } from "@/components/AppLink";
import { Timer } from "@/components/Timer";

/** One clock for the whole result. Saving a reminder is a separate player action. */
export function ChatLockedDock({
  nextPlayTime,
  revealRef,
}: {
  nextPlayTime: Date | null;
  /** Whatever is put here takes over the bar, and the clock becomes a line under it. */
  revealRef: Ref<HTMLDivElement>;
}) {
  return (
    <>
      <div className="dock-reveal" ref={revealRef} />
      <div className="dock-clock play-dock-panel flex w-full items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3">
        <div className="flex items-center gap-3">
          <Sunrise className="hidden size-6 text-warning min-[360px]:block" aria-hidden />
          <div className="dock-time">
            <p className="font-semibold text-muted-foreground text-xs">Next puzzle</p>
            <Timer
              className="font-bold text-lg tabular-nums tracking-tight"
              compact
              nextPlayTime={nextPlayTime}
            />
          </div>
        </div>
        <AppLink
          href="/settings#reminders"
          className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-inset px-3 font-semibold text-foreground text-sm hover:bg-muted"
        >
          <BellRing aria-hidden className="size-4" />
          Reminders
        </AppLink>
      </div>
    </>
  );
}
