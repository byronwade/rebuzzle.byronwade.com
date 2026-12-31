import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, fraction, levelLine } from "@/lib/progression/copy";
import type { LevelProgress, Rank } from "@/lib/progression/levels";
import { RankEmblem } from "./art";
import { LevelBar } from "./level-bar";

interface StandingProps {
  headingId?: string;
  rank: Rank;
  level: number;
  /** Null when the level is all we know. */
  progress: LevelProgress | null;
}

/** A player's rank, and how far they are into their level. */
export function Standing({ headingId, rank, level, progress }: StandingProps) {
  return (
    <div className="flex items-center gap-4 md:gap-6">
      <RankEmblem className="size-20 md:size-28" emblem={rank.emblem} />
      <div className="min-w-0 flex-1">
        <h2 className="play-display text-2xl text-foreground md:text-3xl" id={headingId}>
          {rank.name}
        </h2>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 text-sm tabular-nums">
          <p className="font-semibold text-foreground">Level {formatNumber(level)}</p>
          {progress ? <p className="text-muted-foreground">{levelLine(progress)}</p> : null}
        </div>
        {progress ? (
          <LevelBar className="mt-2" to={fraction(progress.intoLevel, progress.forLevel)} />
        ) : null}
      </div>
    </div>
  );
}

export function StandingPlaceholder() {
  return (
    <div aria-hidden="true" className="flex items-center gap-4 md:gap-6">
      <Skeleton className="size-20 shrink-0 rounded-full md:size-28" />
      <div className="min-w-0 flex-1">
        <Skeleton className="h-7 w-44 md:h-8" />
        <Skeleton className="mt-2.5 h-4 w-20" />
        <Skeleton className="mt-3 h-3 rounded-full" />
      </div>
    </div>
  );
}
