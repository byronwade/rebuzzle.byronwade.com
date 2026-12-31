"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useTransition } from "react";
import {
  ClosestMedals,
  HiddenMedals,
  MedalGroup,
  NearlyImpossible,
  Ranks,
  RetiredMedals,
  XPRules,
} from "@/components/progression/medal-sections";
import { KeepMedals, RankCard, StartCard } from "@/components/progression/rank-card-client";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/lib/navigation";
import { publishPlayerStats } from "@/lib/player-hud";
import type { ProgressionSnapshot } from "@/lib/progression/types";

interface MedalsProps {
  player: "visitor" | "guest" | "member";
  progression: ProgressionSnapshot;
}

/** Ladders and groups can share a name, so a group's id says which it is. */
const groupId = (name: string) => `group-${name.toLowerCase().replaceAll(" ", "-")}`;

export function Medals({ player, progression }: MedalsProps) {
  const { xp, next, ladders, impossible, retired } = progression;
  const groups = [...new Set(ladders.map(({ group }) => group))];
  const playing = player !== "visitor";

  useEffect(() => {
    if (playing) publishPlayerStats({ level: xp.level, xp: xp.total });
  }, [playing, xp]);

  return (
    <>
      <div className="space-y-3">
        {playing ? <RankCard snapshot={progression} /> : <StartCard rank={progression.rank} />}
        {player === "guest" && xp.total > 0 ? <KeepMedals /> : null}
      </div>
      <nav aria-label="On this page" className="mt-5">
        <ul className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
          {[
            ...groups.map((name) => ({ id: groupId(name), name })),
            { id: "hidden", name: "Hidden" },
            { id: "impossible", name: "Nearly impossible" },
            { id: "ranks", name: "Ranks" },
          ].map(({ id, name }) => (
            <li className="shrink-0" key={id}>
              <a
                className="focus-ring flex min-h-11 items-center rounded-full border border-border bg-card px-4 font-medium text-foreground text-sm transition-colors hover:bg-muted md:px-3"
                href={`#${id}`}
              >
                {name}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-8 space-y-10 md:space-y-12">
        {next.length > 0 ? <ClosestMedals next={next} /> : null}
        {groups.map((name) => (
          <MedalGroup
            id={groupId(name)}
            key={name}
            ladders={ladders.filter(({ group }) => group === name)}
            name={name}
          />
        ))}
        <HiddenMedals hidden={progression.hidden} />
        <NearlyImpossible impossible={impossible} />
        {retired.length > 0 ? <RetiredMedals retired={retired} /> : null}
        <Ranks playing={playing} rank={progression.rank} ranks={progression.ranks} />
        <XPRules ladders={ladders} xpRules={progression.xpRules} />
      </div>
    </>
  );
}

export function MedalsUnavailable() {
  const router = useRouter();
  const [retrying, startRetry] = useTransition();
  return (
    <div className="play-card flex flex-col items-center gap-4 px-4 py-10 text-center" role="alert">
      <div>
        <h2 className="font-semibold text-base text-foreground">Your medals didn’t load</h2>
        <p className="mt-1 text-muted-foreground text-sm">
          Nothing is lost. They’re safe on our side.
        </p>
      </div>
      <Button
        disabled={retrying}
        onClick={() => startRetry(async () => router.refresh())}
        size="lg"
        variant="outline"
      >
        {retrying ? <Loader2 aria-hidden className="animate-spin" /> : null}
        Try again
      </Button>
    </div>
  );
}
