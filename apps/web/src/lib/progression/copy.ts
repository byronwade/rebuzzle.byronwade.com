/**
 * The words round a player's level, rank and medals, and what each screen shows.
 * Names and rules come from the server. Safe to import in client code.
 */

import type { LevelProgress, Rank } from "./levels";
import type { LadderView, MedalView, ProgressionSnapshot, Tier, TrackedMedal } from "./types";

const grouped = new Intl.NumberFormat("en-US");
/** Keeps a number on the same line as its unit. */
const NBSP = "\u00a0";

/** "1,000", the way the server's own sentences write it. */
export const formatNumber = (value: number) => grouped.format(value);

export const xpGain = (xp: number) => `+${formatNumber(xp)}${NBSP}XP`;

/** 0 to 1, for bars and part-filled medals. */
export const fraction = (value: number, target: number) =>
  target > 0 ? Math.min(1, Math.max(0, value / target)) : 0;

/** Before halfway, what is done. From halfway, what is left. */
export function levelLine({ level, intoLevel, forLevel }: LevelProgress): string {
  return intoLevel * 2 < forLevel
    ? `${formatNumber(intoLevel)} of ${formatNumber(forLevel)}${NBSP}XP`
    : `${formatNumber(forLevel - intoLevel)}${NBSP}XP to level${NBSP}${formatNumber(level + 1)}`;
}

export function goalLine(value: number, target: number): string {
  const left = target - value;
  return value * 2 < target || left <= 0
    ? `${formatNumber(Math.min(value, target))} of ${formatNumber(target)}`
    : `${formatNumber(left)} to go`;
}

export function rankLine({ next }: ProgressionSnapshot["rank"]): string {
  return next
    ? `${next.name} is next, at level${NBSP}${formatNumber(next.level)}.`
    : "That’s the last rank. Levels keep going.";
}

export function medalCountLine({
  counts,
  hidden,
  marks,
}: Pick<ProgressionSnapshot, "counts" | "hidden" | "marks">): string {
  const count = `You have ${formatNumber(counts.earned)} of ${formatNumber(counts.total)}${NBSP}medals`;
  const extras = [
    { kind: "hidden", amount: hidden.medals.length },
    { kind: "nearly impossible", amount: marks },
  ].flatMap(({ kind, amount }) =>
    amount > 0 ? `${amount} ${kind} ${amount === 1 ? "one" : "ones"}` : []
  );
  return extras.length > 0 ? `${count}, plus ${extras.join(" and ")}.` : `${count}.`;
}

export function medalXPLine(ladders: readonly LadderView[]): string {
  const amounts = ladders.flatMap(({ medals }) => medals.map(({ xp }) => xp));
  const range = `${formatNumber(Math.min(...amounts))} to ${formatNumber(Math.max(...amounts))}${NBSP}XP`;
  return `Medals add ${range} more. The nearly impossible ones add none, so nobody needs them to rank up.`;
}

export function welcomeLine(medals: number): string {
  const noun = medals === 1 ? "medal" : "medals";
  return `Your past puzzles count. They’ve already earned you ${formatNumber(medals)}${NBSP}${noun}.`;
}

export const TIER_NAME: Readonly<Record<Tier, string>> = {
  bronze: "Bronze medal",
  silver: "Silver medal",
  gold: "Gold medal",
  diamond: "Diamond medal",
  hidden: "Hidden medal",
  impossible: "Nearly impossible",
};

/** The name of a medal's button where only its art can be seen. */
export function medalLabel({ name, tier, target, value, earnedAt }: TrackedMedal): string {
  const state = earnedAt
    ? "earned"
    : `${formatNumber(Math.min(value, target))} of ${formatNumber(target)}`;
  return `${name}, ${TIER_NAME[tier].toLowerCase()}, ${state}`;
}

/** The day a medal was earned, in the reader's own date style. */
export const earnedLine = (earnedAt: string) =>
  `Earned ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(earnedAt))}`;

/** What a day's puzzle earned, unless the server is already on another day. */
export function earnedOnPuzzle(
  { today }: ProgressionSnapshot,
  puzzleDate: string | undefined
): ProgressionSnapshot["today"] {
  return today && today.puzzleDate === puzzleDate ? today : null;
}

export type Hero = { kind: "rank"; rank: Rank } | { kind: "medal"; medal: MedalView };

/** The one thing worth a full screen, if there is one. */
export function heroOf({ fresh }: ProgressionSnapshot): Hero | null {
  const { hero, medals, rank } = fresh;
  if (hero?.kind === "rank") return rank && { kind: "rank", rank };
  const medal = hero && medals.find(({ id }) => id === hero.id);
  return medal ? { kind: "medal", medal } : null;
}

const MEDAL_ACTION: Readonly<Record<Tier, string>> = {
  bronze: "See your medal",
  silver: "See your medal",
  gold: "See your gold medal",
  diamond: "See your diamond medal",
  hidden: "See what you found",
  impossible: "See what you just did",
};

export const heroAction = (hero: Hero) =>
  hero.kind === "rank" ? "See your new rank" : MEDAL_ACTION[hero.medal.tier];

/** Everything else that is new, so the full screen leaves nothing out. */
export function besidesHero({ fresh }: ProgressionSnapshot, hero: Hero) {
  return {
    rank: hero.kind === "medal" ? fresh.rank : null,
    medals: fresh.medals.filter(({ id }) => hero.kind === "rank" || id !== hero.medal.id),
  };
}

/** The medal that follows on from one just earned. */
export function nextOnLadder(
  { ladders }: ProgressionSnapshot,
  medalId: string
): TrackedMedal | undefined {
  const ladder = ladders.find(({ medals }) => medals.some(({ id }) => id === medalId));
  return ladder?.medals.find(({ earnedAt }) => !earnedAt);
}

/** Newest first. Medals from the first catalogue are left out. */
export function recentMedals(
  { ladders, hidden, impossible }: ProgressionSnapshot,
  most: number
): MedalView[] {
  return [...ladders.flatMap(({ medals }) => medals), ...hidden.medals, ...impossible]
    .flatMap((medal) => (medal.earnedAt ? [{ medal, at: Date.parse(medal.earnedAt) }] : []))
    .sort((a, b) => b.at - a.at)
    .slice(0, most)
    .map(({ medal }) => medal);
}

/** Never says anything about the puzzle, so it can't spoil it. */
export function shareText(hero: Hero, { xp }: ProgressionSnapshot): string {
  if (hero.kind === "rank") {
    return `I just reached ${hero.rank.name} on Rebuzzle. That’s level${NBSP}${formatNumber(xp.level)}.`;
  }
  const { name, tier } = hero.medal;
  return tier === "impossible"
    ? `I just earned ${name} on Rebuzzle. It’s nearly impossible.`
    : `I just earned ${name}, a ${TIER_NAME[tier].toLowerCase()} on Rebuzzle.`;
}

/** Whether there is any news for the server to stop repeating. */
export const hasNews = ({ fresh, welcome }: ProgressionSnapshot) =>
  fresh.medals.length > 0 || fresh.levels !== null || welcome !== null;
