"use client";

import { AppLink as Link } from "@/components/AppLink";
import { useProgression } from "@/hooks/useProgression";
import {
  earnedOnPuzzle,
  formatNumber,
  fraction,
  type Hero,
  hasNews,
  heroOf,
  levelLine,
  welcomeLine,
  xpGain,
} from "@/lib/progression/copy";
import type { ProgressionSnapshot } from "@/lib/progression/types";
import { RankEmblem } from "./art";
import { HeroButton } from "./hero-button-client";
import { LevelBar } from "./level-bar";
import { FreshMedals, GoalLink } from "./medal-rows";
import { RewardsPlaceholder, RewardsUnavailable } from "./rewards-states";
import { useSeenOnScreen } from "./use-seen-on-screen";

export interface DayRewardsProps {
  /** The day of the puzzle above, so another day's XP never appears under it. */
  puzzleDate?: string;
  /** Finished just now, rather than opened again. */
  live: boolean;
}

/** What a finished puzzle earned, under its answer. */
export default function DayRewards({ puzzleDate, live }: DayRewardsProps) {
  const { status, snapshot, retry } = useProgression();

  if (status === "signed-out") return null;
  const earned = snapshot && earnedOnPuzzle(snapshot, puzzleDate);
  const hero = snapshot && heroOf(snapshot);
  return (
    <section aria-busy={status === "loading"} aria-label="Level and medals">
      <p className="sr-only" role="status">
        {live && earned
          ? `You earned ${formatNumber(earned.xp)} XP. You’re at level ${formatNumber(snapshot.xp.level)}.`
          : ""}
        {live && hero ? ` You have a new ${hero.kind} to see.` : ""}
      </p>
      {status === "loading" ? <RewardsPlaceholder /> : null}
      {status === "failed" ? <RewardsUnavailable onRetry={retry} /> : null}
      {snapshot ? <Rewards earned={earned} hero={hero} live={live} snapshot={snapshot} /> : null}
    </section>
  );
}

function Rewards({
  snapshot,
  earned,
  hero,
  live,
}: {
  snapshot: ProgressionSnapshot;
  earned: ProgressionSnapshot["today"];
  hero: Hero | null;
  live: boolean;
}) {
  const { xp, rank, fresh, welcome, next } = snapshot;
  const news = useSeenOnScreen(hasNews(snapshot) && !hero ? snapshot : null);
  const before = fresh.levels ? 0 : fraction(xp.intoLevel - (earned?.xp ?? 0), xp.forLevel);
  const goal = next[0];

  return (
    <div className="mt-4 border-border/70 border-t pt-4" ref={news}>
      <div className="flex items-center gap-3">
        <RankEmblem className="size-[46px]" emblem={rank.emblem} />
        <div className="min-w-0 flex-1 tabular-nums">
          <p className="font-semibold text-base text-foreground">Level {formatNumber(xp.level)}</p>
          <p className="text-muted-foreground text-sm">
            {fresh.levels ? `Up from level ${formatNumber(fresh.levels.from)}` : levelLine(xp)}
          </p>
        </div>
        {earned ? (
          <p className="font-bold text-[17px] text-[color:var(--play-accent)] tabular-nums">
            {xpGain(earned.xp)}
          </p>
        ) : null}
      </div>
      <LevelBar
        className="mt-3"
        from={live ? before : undefined}
        to={fraction(xp.intoLevel, xp.forLevel)}
      />
      {earned ? (
        <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-sm tabular-nums">
          {earned.lines.map(({ id, label, xp: amount }) => (
            <li key={id}>
              {label} <span className="font-semibold text-foreground">{formatNumber(amount)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {fresh.medals.length > 0 ? (
        <div className="mt-3.5">
          <FreshMedals medals={fresh.medals} />
        </div>
      ) : null}
      {hero ? (
        // Empty while the button waits in the pinned bar.
        <div className="mt-3.5 empty:hidden">
          <HeroButton hero={hero} snapshot={snapshot} />
        </div>
      ) : null}
      {goal ? (
        <div className="mt-2">
          <GoalLink goal={goal} name={`Next: ${goal.name}`} />
        </div>
      ) : null}

      {welcome && welcome.medals > 0 ? (
        <p className="mt-3 text-muted-foreground text-sm">
          {welcomeLine(welcome.medals)}{" "}
          <Link
            className="focus-ring inline-flex min-h-11 items-center rounded font-medium text-foreground underline underline-offset-4"
            href="/achievements"
          >
            See your medals
          </Link>
        </p>
      ) : null}
    </div>
  );
}
