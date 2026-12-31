"use client";

import { Content, List, Root, Trigger } from "@radix-ui/react-tabs";
import {
  formatNumber,
  fraction,
  goalLine,
  medalLabel,
  TIER_NAME,
  xpGain,
} from "@/lib/progression/copy";
import type { LadderView, TrackedMedal } from "@/lib/progression/types";
import { MedalArt } from "./art";
import { EarnedOn } from "./earned-on-client";
import { LevelBar } from "./level-bar";

/** Medals for the same thing, easiest first, with the details of the one picked. */
export function Ladder({ ladder }: { ladder: LadderView }) {
  const { id, name, rule, value, best, medals } = ladder;
  // Starts on the one being worked towards, so it explains itself before a tap.
  const next = medals.find(({ earnedAt }) => !earnedAt);

  return (
    <Root
      className="grid gap-x-8 gap-y-3 p-4 md:grid-cols-[minmax(0,1fr)_17rem] md:p-5"
      defaultValue={(next ?? medals.at(-1))?.id}
      id={id}
    >
      <div>
        <h3 className="font-semibold text-foreground text-sm">{name}</h3>
        <p className="mt-0.5 text-pretty text-muted-foreground text-sm">
          {rule}
          {best !== null && best > value ? ` Your best run is ${formatNumber(best)}.` : null}
        </p>
        <List
          aria-label={name}
          className="mt-3 grid grid-cols-5 gap-1 sm:grid-cols-[repeat(auto-fill,3.25rem)]"
        >
          {medals.map((medal) => (
            <Trigger
              aria-label={medalLabel(medal)}
              className="focus-ring grid min-h-14 touch-manipulation place-items-center rounded-xl border-2 border-transparent p-1 transition-colors sm:p-0.5 hover:bg-muted data-[state=active]:border-[color:var(--play-bar)] data-[state=active]:bg-[color:var(--play-tint)]"
              key={medal.id}
              value={medal.id}
            >
              <MedalArt
                className="w-full max-w-12"
                progress={fraction(medal.value, medal.target)}
                state={medal.earnedAt ? "earned" : medal === next ? "next" : "later"}
                target={medal.target}
                tier={medal.tier}
              />
            </Trigger>
          ))}
        </List>
      </div>
      <div className="medal-details flex min-h-[7.75rem] flex-col justify-center rounded-xl px-4 py-3 text-sm">
        {medals.map((medal) => (
          <Content className="focus-ring rounded-lg" key={medal.id} value={medal.id}>
            <MedalDetails medal={medal} />
          </Content>
        ))}
      </div>
    </Root>
  );
}

function MedalDetails({ medal }: { medal: TrackedMedal }) {
  const { name, tier, detail, value, target, xp, earnedAt } = medal;
  return (
    <>
      <div className="flex items-baseline justify-between gap-3 font-semibold text-foreground">
        <h4>{name}</h4>
        {earnedAt ? null : <p className="shrink-0 tabular-nums">{goalLine(value, target)}</p>}
      </div>
      <p className="mt-0.5 text-pretty text-muted-foreground">{detail}</p>
      {earnedAt ? null : <LevelBar className="mt-2.5 h-2" to={fraction(value, target)} />}
      <div className="mt-2 flex flex-wrap justify-between gap-x-3 whitespace-nowrap text-muted-foreground tabular-nums">
        <p>{TIER_NAME[tier]}</p>
        <p>{earnedAt ? <EarnedOn at={earnedAt} /> : xpGain(xp)}</p>
      </div>
    </>
  );
}
