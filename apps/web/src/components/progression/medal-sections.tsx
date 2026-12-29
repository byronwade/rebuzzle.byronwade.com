import type { ReactNode } from "react";
import { formatNumber, fraction, goalLine, medalXPLine, xpGain } from "@/lib/progression/copy";
import type { ProgressionSnapshot } from "@/lib/progression/types";
import { MedalArt, RankEmblem } from "./art";
import { EarnedOn } from "./earned-on-client";
import { Ladder } from "./ladder-client";
import { LevelBar } from "./level-bar";
import { EarnedMedal, GoalLink } from "./medal-rows";

/** The sections of the medals page. Each heading's id is a place the page can be opened at. */

function Section({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="font-semibold text-base text-foreground" id={id}>
          {title}
        </h2>
        {count ? <p className="text-muted-foreground text-sm tabular-nums">{count}</p> : null}
      </div>
      {children}
    </section>
  );
}

const PANEL = "rounded-xl border border-border bg-card";

export function ClosestMedals({ next }: Pick<ProgressionSnapshot, "next">) {
  return (
    <Section id="closest" title="Closest medals">
      <ul className={`${PANEL} divide-y divide-border/70 px-4`}>
        {next.map((goal) => (
          <li className="py-1.5" key={goal.id}>
            <GoalLink goal={goal} onPage />
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function MedalGroup({
  id,
  name,
  ladders,
}: Pick<ProgressionSnapshot, "ladders"> & { id: string; name: string }) {
  const medals = ladders.flatMap((ladder) => ladder.medals);
  const earned = medals.filter(({ earnedAt }) => earnedAt).length;
  return (
    <Section count={`${earned} of ${medals.length}`} id={id} title={name}>
      <div className={`${PANEL} divide-y divide-border/70`}>
        {ladders.map((ladder) => (
          <Ladder key={ladder.id} ladder={ladder} />
        ))}
      </div>
    </Section>
  );
}

export function HiddenMedals({ hidden }: Pick<ProgressionSnapshot, "hidden">) {
  const { medals, riddles, total } = hidden;
  return (
    <Section count={`${medals.length} of ${total} found`} id="hidden" title="Hidden">
      <ul className={`${PANEL} grid gap-x-8 gap-y-3 p-4 md:grid-cols-2 md:p-5`}>
        {medals.map((medal) => (
          <li key={medal.id}>
            <EarnedMedal medal={medal} />
          </li>
        ))}
        {riddles.map((riddle) => (
          <li className="flex items-center gap-3 text-sm" key={riddle}>
            <MedalArt className="size-12" state="later" target={0} tier="hidden" />
            <p className="text-pretty text-muted-foreground">
              <span className="sr-only">Not found yet: </span>
              {riddle}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function NearlyImpossible({ impossible }: Pick<ProgressionSnapshot, "impossible">) {
  return (
    <Section id="impossible" title="Nearly impossible">
      <div className="medal-vault px-4 pt-4 pb-1 text-sm md:px-6 md:pt-5">
        <p className="max-w-prose text-pretty text-muted-foreground">
          Real rules, very long odds. They sit outside your medal count, so nobody needs one.
        </p>
        <ul className="mt-2 divide-y divide-border">
          {impossible.map(({ id, name, detail, value, target, best, earnedAt }) => (
            <li
              className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2.5 py-4 md:grid-cols-[auto_minmax(0,1fr)_12rem] md:gap-x-6"
              key={id}
            >
              <MedalArt
                className="size-14"
                progress={fraction(value, target)}
                state={earnedAt ? "earned" : "next"}
                target={target}
                tier="impossible"
              />
              <div>
                <h3 className="font-semibold text-foreground">{name}</h3>
                <p className="mt-0.5 text-pretty text-muted-foreground">{detail}</p>
              </div>
              <div className="col-start-2 tabular-nums md:col-start-3">
                {earnedAt ? (
                  <p className="font-semibold text-[color:var(--play-bar)]">
                    <EarnedOn at={earnedAt} />
                  </p>
                ) : (
                  <>
                    <LevelBar className="h-1.5" to={fraction(value, target)} />
                    <div className="mt-1.5 flex justify-between gap-3">
                      <p className="font-semibold text-foreground">{goalLine(value, target)}</p>
                      {best > value ? (
                        <p className="text-muted-foreground">Best {formatNumber(best)}</p>
                      ) : null}
                    </div>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

export function RetiredMedals({ retired }: Pick<ProgressionSnapshot, "retired">) {
  return (
    <Section id="retired" title="Medals you can no longer earn">
      <ul className={`${PANEL} divide-y divide-border/70 px-4 text-sm`}>
        {retired.map(({ id, name, earnedAt }) => (
          <li className="flex flex-wrap justify-between gap-x-4 py-3" key={id}>
            <p className="font-semibold text-foreground">{name}</p>
            <p className="text-muted-foreground tabular-nums">
              <EarnedOn at={earnedAt} />
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Ranks({
  ranks,
  rank,
  playing,
}: Pick<ProgressionSnapshot, "ranks" | "rank"> & { playing: boolean }) {
  return (
    <Section id="ranks" title="Ranks">
      <ol
        className={`${PANEL} grid grid-cols-2 gap-x-3 gap-y-5 p-4 sm:grid-cols-4 md:grid-cols-5 md:p-5 lg:grid-cols-7`}
      >
        {ranks.map(({ index, name, level, emblem }) => {
          const current = playing && index === rank.index;
          return (
            <li
              aria-current={current ? "true" : undefined}
              className="flex items-center gap-3 text-sm sm:flex-col sm:gap-2 sm:text-center"
              key={index}
            >
              <RankEmblem
                className="size-12 sm:size-16"
                emblem={emblem}
                reached={playing && index <= rank.index}
              />
              <div className="min-w-0">
                <p className="font-semibold text-foreground leading-snug">{name}</p>
                <p className="text-muted-foreground tabular-nums">Level {level}</p>
                {current ? (
                  <p className="font-semibold text-[color:var(--play-accent)]">You’re here</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

export function XPRules({ xpRules, ladders }: Pick<ProgressionSnapshot, "xpRules" | "ladders">) {
  return (
    <Section id="xp" title="How you earn XP">
      <dl className={`${PANEL} divide-y divide-border/70 px-4 text-sm`}>
        {xpRules.map(({ id, label, xp }) => (
          <div className="flex justify-between gap-4 py-3" key={id}>
            <dt className="text-foreground">{label}</dt>
            <dd className="font-semibold text-foreground tabular-nums">{xpGain(xp)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 max-w-prose text-pretty text-muted-foreground text-sm">
        {medalXPLine(ladders)}
      </p>
    </Section>
  );
}
