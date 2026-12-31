"use client";

import { Clock, Flame } from "lucide-react";
import { AppLink as Link } from "@/components/AppLink";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePathname } from "@/lib/navigation";
import { usePlayerHud } from "@/lib/player-hud";
import { fraction, levelLine } from "@/lib/progression/copy";
import { levelProgress } from "@/lib/progression/levels";
import { cn } from "@/lib/utils";
import { useAuth } from "./AuthProvider";
import { Timer } from "./Timer";

type PlayerHudProps = {
  nextPlayTime: Date | null;
  /** The status rail already shows the countdown while a puzzle is in play. */
  showCountdown: boolean;
  /** Rail variant: full width, countdown always shown. */
  expanded?: boolean;
};

/**
 * The header's heads-up display: streak flame and level with an XP bar for a
 * player with stats, then the next-puzzle countdown as its own segment. Segments
 * share one plate, split by hairlines, like a game HUD.
 */
export function PlayerHud({ nextPlayTime, showCountdown, expanded = false }: PlayerHudProps) {
  const { userId } = useAuth();
  const pathname = usePathname();
  const stats = usePlayerHud(userId, pathname);

  // Timer brings its own "local midnight" tooltip.
  const countdown = showCountdown ? (
    <div
      className={cn(
        "hud-segment",
        expanded
          ? "flex-1"
          : // With stats in view the countdown is a wide-screen extra.
            stats
            ? "hidden 2xl:flex"
            : "hidden sm:flex"
      )}
    >
      <Clock aria-hidden className="size-3.5 text-subtle" />
      <span className="hud-label">Next</span>
      <Timer className="text-xs" compact nextPlayTime={nextPlayTime} />
      <span className="sr-only">until the next puzzle</span>
    </div>
  ) : null;

  if (!stats) {
    // The countdown is the plate's only segment here, and it hides on phones.
    return countdown ? (
      <div className={cn("hud-plate", expanded ? "w-full" : "max-sm:hidden")}>{countdown}</div>
    ) : null;
  }

  // Without a count of XP yet, show the level the server has and no bar.
  const progress = stats.xp === null ? null : levelProgress(stats.xp);
  const level = progress?.level ?? stats.level;
  const hasStreak = stats.streak > 0;

  const plate = (
    <div className={cn("hud-plate", expanded && "w-full")}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            aria-label={`${stats.streak} day streak, level ${level}. Open your medals.`}
            className={cn(
              "flex items-stretch rounded-[7px] focus-ring transition-colors hover:bg-muted",
              expanded && "flex-1"
            )}
            href="/achievements"
          >
            <span className="hud-segment" data-active={hasStreak || undefined}>
              <Flame
                aria-hidden
                className={cn(
                  "size-3.5",
                  hasStreak ? "fill-pumpkin/25 text-pumpkin" : "text-subtle"
                )}
              />
              <span className={cn("tabular-nums", hasStreak ? "text-foreground" : "text-subtle")}>
                {stats.streak}
              </span>
            </span>
            <span className={cn("hud-segment", expanded && "flex-1")}>
              <span className="hud-level">LV</span>
              <span className="text-foreground tabular-nums">{level}</span>
              {progress ? (
                <span aria-hidden className={cn("hud-xp hidden sm:block", expanded && "flex-1")}>
                  <span
                    className="hud-xp-fill"
                    style={{
                      transform: `scaleX(${fraction(progress.intoLevel, progress.forLevel)})`,
                    }}
                  />
                </span>
              ) : null}
            </span>
          </Link>
        </TooltipTrigger>
        <TooltipContent className="font-mono text-xs">
          {hasStreak ? `${stats.streak}-day streak · ` : "No streak yet · "}
          {progress ? levelLine(progress) : `Level ${level}`}
        </TooltipContent>
      </Tooltip>
      {expanded ? null : countdown}
    </div>
  );

  // The rail is too narrow for one strip: the countdown gets its own plate below.
  if (expanded && countdown) {
    return (
      <div className="flex flex-col gap-2">
        {plate}
        <div className="hud-plate w-full">{countdown}</div>
      </div>
    );
  }

  return plate;
}
