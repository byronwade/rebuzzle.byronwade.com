"use client";

import { Check, Crosshair, Flame, Minus, Volume2, VolumeX } from "lucide-react";
import { memo } from "react";
import { AppLink } from "@/components/AppLink";
import { useAuth } from "@/components/AuthProvider";
import { RebuzzleLogo } from "@/components/brand/RebuzzleLogo";
import { InfoButton } from "@/components/InfoButton";
import { NotificationBadge } from "@/components/NotificationBadge";
import { PlayerHud } from "@/components/player-hud-client";
import { UserMenu } from "@/components/UserMenu";
import { TooltipProvider } from "@/components/ui/tooltip";
import { toast } from "@/hooks/use-toast";
import {
  APP_SETTINGS_STORAGE_KEY,
  normalizeAppSettings,
  readAppSettings,
  writeAppSettings,
} from "@/lib/app-settings";
import type { ReactionTier } from "@/lib/game/reactions";
import { GAME_MENU, PRIMARY_TABS } from "@/lib/game-menu";
import { notifyLocalStorage, useLocalStorageJson } from "@/lib/hooks/use-local-storage";
import { playInterfaceSound } from "@/lib/interface-sounds";
import { cn } from "@/lib/utils";

// The phone keeps its five tabs. Desktop also has room for the puzzle editor.
const PLAY_MENU = GAME_MENU.filter(
  (item) => PRIMARY_TABS.includes(item) || item.href === "/studio"
);

export function DailyMasthead({ puzzleType }: { puzzleType?: string }) {
  const { isAuthenticated } = useAuth();
  const { sound } = usePlayPreferences();
  return (
    <TooltipProvider delayDuration={300}>
      <header className="play-chrome shrink-0 border-border border-b bg-background">
        <div className="bar-content mx-auto flex min-h-[60px] max-w-6xl items-center justify-between gap-2 px-4 md:min-h-16 md:px-6">
          <AppLink
            href="/"
            aria-label="Rebuzzle home"
            className="focus-ring flex min-h-11 items-center rounded-md"
          >
            <RebuzzleLogo size="lg" className="play-brand" />
          </AppLink>
          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex xl:gap-2">
            {PLAY_MENU.map(({ href, label }) => (
              <AppLink
                href={href}
                key={href}
                aria-current={href === "/" ? "page" : undefined}
                className={cn(
                  "play-link focus-ring flex min-h-11 items-center rounded-md px-3 font-medium text-sm transition-colors hover:text-foreground",
                  href === "/" ? "text-foreground" : "text-muted-foreground"
                )}
              >
                {label}
              </AppLink>
            ))}
          </nav>
          <div className="flex items-center gap-0.5 sm:gap-2">
            <div className="hidden sm:block lg:hidden xl:block">
              <PlayerHud nextPlayTime={null} showCountdown={false} />
            </div>
            <NotificationBadge className="play-key" />
            <SoundSwitch enabled={sound} />
            <InfoButton puzzleType={puzzleType} />
            <UserMenu compact isAuthenticated={isAuthenticated} />
          </div>
        </div>
      </header>
    </TooltipProvider>
  );
}

export function usePlayPreferences() {
  return normalizeAppSettings(useLocalStorageJson<unknown>(APP_SETTINGS_STORAGE_KEY, null));
}

function SoundSwitch({ enabled }: { enabled: boolean }) {
  const Icon = enabled ? Volume2 : VolumeX;
  const toggle = () => {
    try {
      const current = readAppSettings();
      writeAppSettings({ ...current, sound: !enabled });
      notifyLocalStorage(APP_SETTINGS_STORAGE_KEY);
      if (!enabled) void playInterfaceSound("sound-on");
    } catch {
      toast({
        title: "Settings couldn’t be saved",
        description: "Allow site storage to remember your sound setting.",
      });
    }
  };
  return (
    <button
      aria-label="Sound effects"
      aria-pressed={enabled}
      title={enabled ? "Mute sound effects" : "Turn on sound effects"}
      className="play-key focus-ring inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-inset hover:text-foreground active:bg-inset"
      onClick={toggle}
      type="button"
    >
      <Icon aria-hidden className="size-[18px]" />
    </button>
  );
}

const marks = {
  correct: { icon: Check, label: "solved" },
  warm: { icon: Flame, label: "warm" },
  close: { icon: Crosshair, label: "close" },
  cold: { icon: Minus, label: "miss" },
  out: { icon: Minus, label: "miss" },
} as const;
type Turn = { attemptNumber: number; tier: ReactionTier };

export const DailyTurns = memo(function DailyTurns({
  turns,
  maximum,
  remaining,
  locked,
  finished,
  justAccepted,
}: {
  turns: readonly Turn[];
  maximum: number;
  remaining: number;
  locked: boolean;
  finished: boolean;
  justAccepted: number | null;
}) {
  const caption = finished
    ? locked
      ? "Score saved"
      : `${Math.min(maximum, turns.length)} of ${maximum} guesses`
    : locked
      ? "Score saved"
      : remaining === 1
        ? "1 guess left"
        : `${remaining} guesses left`;
  const cells = Array.from({ length: maximum }, (_, index) => {
    const number = index + 1;
    const turn = turns.find((t) => t.attemptNumber === number);
    const current = !finished && !locked && !turn && number === maximum - remaining + 1;
    const mark = turn ? marks[turn.tier] : undefined;
    const state = turn?.tier ?? (current ? "current" : "open");
    return { number, mark, state, description: mark?.label ?? (current ? "up next" : "unused") };
  });
  return (
    <div className="daily-turns" data-testid="daily-turns">
      <div
        className="flex items-center gap-1.5"
        role="img"
        aria-label={cells
          .map(({ number, description }) => `Guess ${number}, ${description}`)
          .join(". ")}
      >
        {cells.map(({ number, mark, state }) => (
          <span
            aria-hidden
            key={number}
            data-state={state}
            data-settle={justAccepted === number || undefined}
            className="daily-mark"
          >
            {mark ? <mark.icon className="size-[18px]" strokeWidth={2.6} /> : number}
          </span>
        ))}
      </div>
      <div className="flex flex-col items-end gap-0.5">
        <span className="font-semibold text-[13px]">
          {finished ? "Today’s result" : locked ? "Free play" : "Scored round"}
        </span>
        <span role="status" className="text-muted-foreground text-xs tabular-nums">
          {caption}
        </span>
      </div>
    </div>
  );
});
