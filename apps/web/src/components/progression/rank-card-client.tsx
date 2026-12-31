"use client";

import { AppLink as Link } from "@/components/AppLink";
import { Button } from "@/components/ui/button";
import {
  formatNumber,
  hasNews,
  heroOf,
  medalCountLine,
  rankLine,
  welcomeLine,
} from "@/lib/progression/copy";
import type { Rank } from "@/lib/progression/levels";
import type { ProgressionSnapshot } from "@/lib/progression/types";
import { RankEmblem } from "./art";
import { HeroButton } from "./hero-button-client";
import { FreshMedals } from "./medal-rows";
import { Standing } from "./standing";
import { useSeenOnScreen } from "./use-seen-on-screen";

/** Where a player stands, and anything new since they last looked. */
export function RankCard({ snapshot }: { snapshot: ProgressionSnapshot }) {
  const { xp, rank } = snapshot;
  return (
    <section aria-labelledby="rank-name" className="play-card p-4 md:p-6">
      <Standing headingId="rank-name" level={xp.level} progress={xp} rank={rank} />
      <p className="mt-4 text-pretty text-muted-foreground text-sm">
        {rankLine(rank)} {medalCountLine(snapshot)}
      </p>
      {hasNews(snapshot) ? <News snapshot={snapshot} /> : null}
    </section>
  );
}

function News({ snapshot }: { snapshot: ProgressionSnapshot }) {
  const { fresh, welcome } = snapshot;
  const hero = heroOf(snapshot);
  const shown = useSeenOnScreen(hero ? null : snapshot);
  return (
    <div className="mt-4 space-y-3.5 border-border/70 border-t pt-4 text-sm" ref={shown}>
      {fresh.levels ? (
        <p className="font-semibold text-foreground">
          You’re up from level&nbsp;{formatNumber(fresh.levels.from)}.
        </p>
      ) : null}
      {fresh.medals.length > 0 ? <FreshMedals medals={fresh.medals} /> : null}
      {welcome && welcome.medals > 0 ? (
        <p className="text-muted-foreground">{welcomeLine(welcome.medals)}</p>
      ) : null}
      {hero ? <HeroButton hero={hero} snapshot={snapshot} /> : null}
    </div>
  );
}

/** In place of the rank card for someone who hasn't played. */
export function StartCard({ rank }: { rank: Rank }) {
  return (
    <section
      aria-labelledby="start-heading"
      className="play-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:gap-6 md:p-6"
    >
      <RankEmblem className="size-20 md:size-28" emblem={rank.emblem} />
      <div className="min-w-0 flex-1">
        <h2 className="play-display text-2xl text-foreground" id="start-heading">
          Your medals start with today’s puzzle.
        </h2>
        <p className="mt-1 text-muted-foreground">No account needed to begin.</p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link className="play-cta sm:w-auto" href="/">
            Play today’s puzzle
          </Link>
          <Button asChild className="min-h-13 rounded-[0.875rem] sm:mb-1" size="xl" variant="ghost">
            <Link href="/login">Log in</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/** For a guest, whose medals would be lost with their browser data. */
export function KeepMedals() {
  return (
    <section
      aria-labelledby="keep-heading"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between md:px-5"
    >
      <div>
        <h2 className="font-semibold text-base text-foreground" id="keep-heading">
          Keep your medals
        </h2>
        <p className="mt-0.5 text-pretty text-muted-foreground text-sm">
          Right now they’re tied to this browser. A free account keeps them safe.
        </p>
      </div>
      <Button asChild size="lg">
        <Link href="/signup">Create a free account</Link>
      </Button>
    </section>
  );
}
