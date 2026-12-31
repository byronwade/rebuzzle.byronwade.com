"use client";

import { type ComponentType, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { markProgressSeen } from "@/hooks/useProgression";
import { readAppSettings } from "@/lib/app-settings";
import { haptics } from "@/lib/haptics";
import { type Hero, heroAction } from "@/lib/progression/copy";
import type { ProgressionSnapshot } from "@/lib/progression/types";
import { unlockAudio } from "@/lib/sound-engine";
import type { MedalMomentProps } from "./medal-moment-client";
import { RevealDock } from "./reveal-dock";

const loadMoment = () => import("./medal-moment-client");

/** Opens the full screen. It never opens by itself, and never over the answer. */
export function HeroButton({ hero, snapshot }: { hero: Hero; snapshot: ProgressionSnapshot }) {
  const dock = useContext(RevealDock);
  const again = useRef<HTMLButtonElement>(null);
  const [Moment, setMoment] = useState<ComponentType<MedalMomentProps> | null>(null);
  const [view, setView] = useState<"unseen" | "open" | "seen" | "failed">("unseen");

  useEffect(() => {
    // Ready before the tap, so the screen answers it at once.
    loadMoment().then(
      (module) => setMoment(() => module.default),
      () => {}
    );
  }, []);

  const open = async () => {
    // Browsers only allow later sounds if audio starts inside a tap.
    if (readAppSettings().sound) unlockAudio();
    haptics.tap();
    try {
      if (!Moment) {
        const module = await loadMoment();
        setMoment(() => module.default);
      }
      setView("open");
      markProgressSeen(snapshot);
    } catch {
      // Some browsers keep failing a file they once missed, until the page is fresh.
      if (view === "failed" && navigator.onLine) window.location.reload();
      setView("failed");
    }
  };

  const close = () => {
    setView("seen");
    // The button that opened it is gone by now, so focus has to be placed by hand.
    again.current?.focus();
  };

  if (view === "unseen" || view === "failed") {
    const invitation = (
      <>
        {view === "failed" ? (
          <p className="mb-2 text-muted-foreground text-sm" role="alert">
            That didn’t open. Check your connection and try again.
          </p>
        ) : null}
        <button className="play-cta" onClick={() => void open()} type="button">
          {heroAction(hero)}
        </button>
      </>
    );
    return dock
      ? createPortal(<div className="play-dock-panel">{invitation}</div>, dock)
      : invitation;
  }

  return (
    <>
      <button
        className="focus-ring min-h-11 w-full rounded-lg bg-secondary px-4 font-medium text-secondary-foreground text-sm transition-colors hover:bg-accent"
        onClick={() => void open()}
        ref={again}
        type="button"
      >
        See it again
      </button>
      {Moment && view === "open" ? (
        <Moment
          celebrate={snapshot.today?.solved !== false}
          hero={hero}
          onClose={close}
          snapshot={snapshot}
        />
      ) : null}
    </>
  );
}
