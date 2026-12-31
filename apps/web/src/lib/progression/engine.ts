/**
 * Turns a player's daily history into XP, medals and goals.
 *
 * It replays the whole history every time, so a missed write or a late repair
 * puts itself right on the next read. XP and medals are dated by the puzzle
 * that earned them, which is why repairing an old day never sets off a new
 * celebration.
 */

import { ALL_ACHIEVEMENTS } from "@rebuzzle/game-logic";
import {
  HIDDEN_MEDALS,
  IMPOSSIBLE_MEDALS,
  type ImpossibleDefinition,
  type ImpossibleId,
  LADDERS,
  type LadderDefinition,
  type LadderMedal,
  type Pace,
  TIER_XP,
} from "./catalogue";
import { levelProgress, RANKS, type Rank, rankForLevel } from "./levels";
import type { Goal, Hero, LadderView, MedalView, ProgressionSnapshot, Tier, XPLine } from "./types";

const DAY = 86_400_000;
const GOALS_SHOWN = 3;
/** How many recent puzzles describe how a player is doing now. */
const FORM = 30;
/** What a day of play earns: `label` is for the result, `rule` for the page that explains it. */
const XP_RULES = [
  { id: "solved", xp: 100, label: "Solved", rule: "Solve the daily puzzle" },
  { id: "finished", xp: 25, label: "Played to the end", rule: "Finish without solving it" },
  { id: "first-guess", xp: 25, label: "First guess", rule: "Solve it on your first guess" },
  { id: "no-hints", xp: 25, label: "No hints", rule: "Solve it without a hint" },
  {
    id: "three-days",
    xp: 50,
    label: "Three puzzles this week",
    rule: "Finish your third puzzle of the week",
  },
  { id: "welcome-back", xp: 25, label: "Welcome back", rule: "Return after two or more days off" },
] as const;
const RAREST_FIRST: readonly Tier[] = [
  "impossible",
  "diamond",
  "gold",
  "hidden",
  "silver",
  "bronze",
];

export interface ProgressEntry {
  puzzleDate: string;
  puzzleId: string;
  outcome: "solved" | "failed";
  /** More than three means it was solved after the scored guesses. */
  attempts: number;
  /** Null when the history never recorded it. */
  hintCount: number | null;
  completedAt: Date;
}

export interface EngineInput {
  /** One finished puzzle a day, in any order. */
  entries: readonly ProgressEntry[];
  /** Days with a guess but no result: puzzles the player left part way. */
  unfinished: readonly string[];
  asOfPuzzleDate: string;
  /** Streaks come from the player's stats, which know about covered days off. */
  currentStreak: number;
  bestStreak: number;
  /** Medals already stored for this player, from either catalogue. */
  held: ReadonlyMap<string, Date>;
  /** One-off credit that keeps an older level from dropping. */
  carryXP: number;
  /** Null when a player with a history has never looked. Then only today's puzzle is news. */
  seenAt: Date | null;
  now: Date;
}

export interface EarnedMedal {
  id: string;
  earnedAt: Date;
  puzzleId?: string;
}

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00.000Z`) / DAY;
/** 0 is Monday; day 0 of the epoch was a Thursday. */
const weekdayOf = (day: number) => (day + 3) % 7;
const daysInMonth = (date: string) =>
  new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate();

const isSolved = (entry: ProgressEntry) => entry.outcome === "solved";
const isFirstGuess = (entry: ProgressEntry) => isSolved(entry) && entry.attempts === 1;
const isScored = (entry: ProgressEntry) => isSolved(entry) && entry.attempts <= 3;
const isUnaided = (entry: ProgressEntry) => isSolved(entry) && entry.hintCount === 0;

/** Good days, oldest first, and which of them the current stretch starts on. */
interface Stretch {
  good: number[];
  from: number;
}

/** Drops the oldest good days until the other days, up to `day`, fit in the spares. Returns what is left of them. */
function fitSpares(stretch: Stretch, spares: number, day: number): number {
  const { good } = stretch;
  const used = () => day - good[stretch.from]! - (good.length - 1 - stretch.from);
  while (stretch.from < good.length && used() > spares) stretch.from += 1;
  return stretch.from < good.length ? spares - used() : spares;
}

/** Days from the first good one to the last. */
const stretchLength = ({ good, from }: Stretch) =>
  from < good.length ? good.at(-1)! - good[from]! + 1 : 0;

function goalWithSpares({ goal, spares }: ImpossibleDefinition, left: number): string {
  if (!spares) return goal;
  if (left === spares) return `${goal} You have ${spares} spare days for anything else.`;
  if (left === 0) return `${goal} You have no spare days left.`;
  return `${goal} You have ${left} spare ${left === 1 ? "day" : "days"} left.`;
}

const zeroFor = <Id extends string>(items: readonly { id: Id }[]) =>
  Object.fromEntries(items.map(({ id }) => [id, 0])) as Record<Id, number>;

const sum = (values: readonly { xp: number }[]) => values.reduce((total, { xp }) => total + xp, 0);

function xpLines(entry: ProgressEntry, finishesThisWeek: number, daysSinceLast: number): XPLine[] {
  const applies: Record<(typeof XP_RULES)[number]["id"], boolean> = {
    solved: isSolved(entry),
    finished: !isSolved(entry),
    "first-guess": isFirstGuess(entry),
    "no-hints": isUnaided(entry),
    "three-days": finishesThisWeek === 3,
    // The two days off cost at least 50 XP, so staying away never pays.
    "welcome-back": daysSinceLast > 2,
  };
  return XP_RULES.filter(({ id }) => applies[id]).map(({ id, label, xp }) => ({ id, label, xp }));
}

/** Walks the history oldest first, noting the puzzle that earned each medal. */
function replay(entries: readonly ProgressEntry[], unfinished: readonly string[]) {
  const unlocks = new Map<string, EarnedMedal>();
  const receipts: { entry: ProgressEntry; lines: XPLine[] }[] = [];
  const ladders = zeroFor(LADDERS);
  const ladderBests = zeroFor(LADDERS);
  const impossible = zeroFor(IMPOSSIBLE_MEDALS);
  const impossibleBests = zeroFor(IMPOSSIBLE_MEDALS);
  const stretches = new Map<ImpossibleId, Stretch>();
  for (const { id, spares } of IMPOSSIBLE_MEDALS) {
    if (spares) stretches.set(id, { good: [], from: 0 });
  }

  const days = entries.map((entry) => dayNumber(entry.puzzleDate));
  /** scoredBefore[n] counts solves within three guesses in the first n puzzles. */
  const scoredBefore = [0];
  const ladderValue = (ladder: (typeof LADDERS)[number], medal: LadderMedal) =>
    medal.window
      ? scoredBefore.at(-1)! - scoredBefore[Math.max(0, scoredBefore.length - 1 - medal.window)]!
      : ladders[ladder.id];

  let finishesThisWeek = 0;
  let cleanThisWeek = 0;
  let weekGuesses = new Set<number>();
  let guesses: number[] = [];
  let weekendSolves = 0;

  const leftDays = unfinished.map(dayNumber).sort((a, b) => a - b);
  let leftSeen = 0;
  /** Leaving a puzzle part way ends a run, so quitting after a wrong guess can't save one. */
  const endRunsBefore = (day: number) => {
    for (; leftDays[leftSeen]! < day; leftSeen += 1) {
      ladders["solve-run"] = ladders["first-guess-run"] = ladders["no-hint-run"] = 0;
      scoredBefore.push(scoredBefore.at(-1)!);
      guesses = [];
    }
  };

  entries.forEach((entry, index) => {
    const day = days[index]!;
    const previousDay = days[index - 1];
    const weekday = weekdayOf(day);
    const dayOfMonth = Number(entry.puzzleDate.slice(8));
    const daysSinceLast = previousDay === undefined ? 1 : day - previousDay;
    const followsOn = previousDay !== undefined && daysSinceLast === 1;

    const solved = isSolved(entry);
    const first = isFirstGuess(entry);
    const scored = isScored(entry);
    const unaided = isUnaided(entry);
    const hintsUnknown = solved && entry.hintCount === null;
    const unlock = (id: string) => {
      if (unlocks.has(id)) return;
      unlocks.set(id, { id, earnedAt: entry.completedAt, puzzleId: entry.puzzleId });
    };

    endRunsBefore(day);
    if (daysSinceLast > weekday) {
      finishesThisWeek = cleanThisWeek = 0;
      weekGuesses = new Set();
    }
    finishesThisWeek += 1;
    cleanThisWeek += Number(scored && unaided);
    receipts.push({ entry, lines: xpLines(entry, finishesThisWeek, daysSinceLast) });

    scoredBefore.push(scoredBefore.at(-1)! + Number(scored));
    ladders.solves += Number(solved);
    ladders["solve-run"] = scored ? ladders["solve-run"] + 1 : 0;
    ladders["first-guess"] += Number(first);
    ladders["first-guess-run"] = first ? ladders["first-guess-run"] + 1 : 0;
    ladders["no-hints"] += Number(unaided);
    if (!hintsUnknown) ladders["no-hint-run"] = unaided ? ladders["no-hint-run"] + 1 : 0;
    ladders.weeks += Number(finishesThisWeek === 3);
    ladders["full-weeks"] += Number(finishesThisWeek === 7);
    ladders["third-guess"] += Number(solved && entry.attempts === 3);
    ladders["bounce-back"] += Number(solved && entries[index - 1]?.outcome === "failed");
    ladders["late-solve"] += Number(solved && !scored);
    for (const ladder of LADDERS) {
      ladderBests[ladder.id] = Math.max(ladderBests[ladder.id], ladders[ladder.id]);
      for (const medal of ladder.medals) {
        if (ladderValue(ladder, medal) >= medal.target) unlock(medal.id);
      }
    }

    // A week or a month has to be whole from its first day.
    const wholeWeek = weekday === 0 || (followsOn && impossible.perfect_seven === weekday);
    const wholeMonth =
      dayOfMonth === 1 || (followsOn && impossible.flawless_month === dayOfMonth - 1);
    impossible.perfect_seven = first && unaided && wholeWeek ? weekday + 1 : 0;
    impossible.flawless_month = scored && unaided && wholeMonth ? dayOfMonth : 0;
    impossible.long_game += Number(cleanThisWeek === 7);
    impossible.puzzle_legend = ladders.solves;
    for (const { id, target, spares } of IMPOSSIBLE_MEDALS) {
      const stretch = stretches.get(id);
      if (stretch && spares) {
        if (id === "clean_thirty" ? first : scored && unaided) stretch.good.push(day);
        fitSpares(stretch, spares, day);
        impossible[id] = stretchLength(stretch);
      }
      impossibleBests[id] = Math.max(impossibleBests[id], impossible[id]);
      const needed = id === "flawless_month" ? daysInMonth(entry.puzzleDate) : target;
      if (impossible[id] >= needed) unlock(id);
    }

    if (!solved) {
      guesses = [];
      return;
    }
    guesses.push(entry.attempts);
    weekGuesses.add(entry.attempts);
    weekendSolves += Number(weekday >= 5);
    const monthDay = entry.puzzleDate.slice(5);
    for (const { id, found } of HIDDEN_MEDALS) {
      if (unlocks.has(id)) continue;
      if (found({ monthDay, weekday, weekendSolves, guesses, weekGuesses })) unlock(id);
    }
  });
  endRunsBefore(Number.POSITIVE_INFINITY);

  return {
    unlocks,
    receipts,
    ladders,
    ladderBests,
    ladderValue,
    impossible,
    impossibleBests,
    stretches,
  };
}

/** Roughly how many more puzzles a medal should take, going by the player's own form. */
function puzzlesLeft(ladder: LadderDefinition, value: number, target: number, odds: number) {
  return ladder.run ? (odds ** -target - odds ** -value) / (1 - odds) : (target - value) / odds;
}

function closestGoals(entries: readonly ProgressEntry[], ladders: readonly LadderView[]): Goal[] {
  const form = entries.slice(-FORM);
  const oddsOf = (hit: (entry: ProgressEntry) => boolean) =>
    (form.filter(hit).length + 1) / (form.length + 2);
  const odds: Record<Pace, number> = {
    solved: oddsOf(isSolved),
    scored: oddsOf(isScored),
    first: oddsOf(isFirstGuess),
    unaided: oddsOf(isUnaided),
    daily: 0.97,
    weekly: 1 / 7,
    fullWeek: 1 / 14,
  };

  return ladders
    .flatMap(({ id: ladderId, value, medals }, index) => {
      const ladder = LADDERS[index]!;
      const medal = medals.find(({ earnedAt }) => earnedAt === null);
      if (!ladder.pace || !medal) return [];
      const { id, name, tier, detail, target } = medal;
      return {
        left: puzzlesLeft(ladder, value, target, odds[ladder.pace]),
        goal: { id, ladderId, name, tier, detail, value, target },
      };
    })
    .sort((a, b) => a.left - b.left)
    .slice(0, GOALS_SHOWN)
    .map(({ goal }) => goal);
}

/** A new rank or a medal of gold and up is worth a full screen; the rest are rows. */
function pickHero(medals: readonly MedalView[], rank: Rank | null): Hero | null {
  const best = medals.find(({ tier }) => tier !== "silver" && tier !== "bronze");
  if (best && (!rank || best.tier === "impossible" || best.tier === "diamond")) {
    return { kind: "medal", id: best.id };
  }
  return rank ? { kind: "rank" } : null;
}

export function evaluateProgression(input: EngineInput): {
  snapshot: ProgressionSnapshot;
  /** Medals this history proves that are not stored yet. */
  earned: EarnedMedal[];
} {
  const { asOfPuzzleDate, held, seenAt, now } = input;
  const entries = [...input.entries].sort((a, b) => (a.puzzleDate < b.puzzleDate ? -1 : 1));
  const last = entries.at(-1);
  const todays = last?.puzzleDate === asOfPuzzleDate ? last : null;
  // Today's puzzle is still open, and a finished one was never left.
  const finishedDates = new Set(entries.map(({ puzzleDate }) => puzzleDate));
  const history = replay(
    entries,
    input.unfinished.filter((date) => date < asOfPuzzleDate && !finishedDates.has(date))
  );
  const { unlocks, ladders, ladderBests, impossible, impossibleBests } = history;
  const earnedAt = (id: string) => held.get(id) ?? unlocks.get(id)?.earnedAt;

  // Only the streak's length is stored, so count back through the solves to the
  // day it reached each medal. A longer one from the past ended before this one.
  const { currentStreak } = input;
  const solves = entries.filter(isSolved);
  ladders.streak = currentStreak;
  ladderBests.streak = Math.max(input.bestStreak, currentStreak);
  const streakMedals = [
    ...LADDERS.find(({ id }) => id === "streak")!.medals,
    ...HIDDEN_MEDALS.flatMap(({ id, streak }) => (streak ? [{ id, target: streak }] : [])),
  ];
  for (const { id, target } of streakMedals) {
    if (ladderBests.streak < target) continue;
    const solvesSince = currentStreak >= target ? currentStreak - target : currentStreak;
    const reached = solves.at(-1 - solvesSince) ?? entries[0];
    unlocks.set(id, { id, earnedAt: reached?.completedAt ?? now, puzzleId: reached?.puzzleId });
  }

  const ladderMedals = LADDERS.flatMap(({ medals }) => medals);
  const ladderDates = ladderMedals.flatMap(({ id }) => earnedAt(id) ?? []);
  impossible.full_set = impossibleBests.full_set = ladderDates.length;
  if (ladderDates.length === ladderMedals.length) {
    const finished = new Date(Math.max(...ladderDates.map(Number)));
    unlocks.set("full_set", { id: "full_set", earnedAt: finished });
  }

  // A run of days ends when a day goes by, not when the next puzzle is played.
  const asOf = dayNumber(asOfPuzzleDate);
  if (last && asOf - dayNumber(last.puzzleDate) > 1) {
    impossible.perfect_seven = impossible.flawless_month = 0;
  }
  const impossibleGoals = new Map(
    IMPOSSIBLE_MEDALS.map((medal) => {
      const { id, spares = 0 } = medal;
      const stretch = history.stretches.get(id);
      // Days off since the last puzzle use up spares too. Today only counts once it is finished.
      const left = stretch ? fitSpares(stretch, spares, todays ? asOf : asOf - 1) : 0;
      if (stretch) impossible[id] = stretchLength(stretch);
      return [id, goalWithSpares(medal, left)];
    })
  );

  const view = (
    { id, name, tier, target }: Pick<MedalView, "id" | "name" | "tier" | "target">,
    goal: string,
    proof: string
  ): MedalView => {
    const date = earnedAt(id);
    return {
      id,
      name,
      tier,
      detail: date ? proof : goal,
      target,
      xp: TIER_XP[tier],
      earnedAt: date?.toISOString() ?? null,
    };
  };
  const ladderViews = LADDERS.map((ladder): LadderView => {
    const { id, group, name, rule, run } = ladder;
    const medals = ladder.medals.map((medal) => ({
      ...view(medal, ladder.goal(medal), ladder.proof(medal)),
      value: history.ladderValue(ladder, medal),
    }));
    const { value } = medals.find((medal) => !medal.earnedAt) ?? medals.at(-1)!;
    return { id, group, name, rule, value, best: run ? ladderBests[id] : null, medals };
  });
  const impossibleViews = IMPOSSIBLE_MEDALS.map((medal) => ({
    ...view(
      medal.id === "flawless_month" ? { ...medal, target: daysInMonth(asOfPuzzleDate) } : medal,
      impossibleGoals.get(medal.id)!,
      medal.proof
    ),
    value: impossible[medal.id],
    best: impossibleBests[medal.id],
  }));
  const found = HIDDEN_MEDALS.filter(({ id }) => earnedAt(id));
  const hiddenViews = found.map(({ id, name, goal, proof }) =>
    view({ id, name, tier: "hidden", target: 1 }, goal, proof)
  );

  const earnedMedals = [
    ...ladderViews.flatMap(({ medals }) => medals.map(({ value: _value, ...medal }) => medal)),
    ...hiddenViews,
    ...impossibleViews.map(({ value: _value, best: _best, ...medal }) => medal),
  ].filter((medal): medal is MedalView & { earnedAt: string } => medal.earnedAt !== null);

  const xpEvents = [
    ...history.receipts.map(({ entry, lines }) => ({
      at: Number(entry.completedAt),
      xp: sum(lines),
    })),
    ...earnedMedals.map(({ earnedAt, xp }) => ({ at: Date.parse(earnedAt), xp })),
  ];
  const total = input.carryXP + sum(xpEvents);
  const progress = levelProgress(total);
  const rank = rankForLevel(progress.level);

  const lines = todays && [
    ...history.receipts.at(-1)!.lines,
    ...earnedMedals
      .filter(({ earnedAt, xp }) => xp > 0 && Date.parse(earnedAt) === Number(todays.completedAt))
      .map(({ id, name, xp }) => ({ id, label: name, xp })),
  ];

  const seen = Number(seenAt ?? (todays ? Number(todays.completedAt) - 1 : now));
  const freshMedals = earnedMedals
    .filter(({ earnedAt }) => Date.parse(earnedAt) > seen)
    .sort((a, b) => RAREST_FIRST.indexOf(a.tier) - RAREST_FIRST.indexOf(b.tier));
  const levelAt = (time: number) =>
    levelProgress(input.carryXP + sum(xpEvents.filter(({ at }) => at <= time))).level;
  const seenLevel = levelAt(seen);
  // A full screen left unopened waits through the player's next puzzle. After that it is a row.
  const offeredSince = Math.max(seen, Number(entries.at(-2)?.completedAt ?? 0) - 1);

  return {
    snapshot: {
      version: 1,
      evaluatedAt: now.toISOString(),
      xp: { total, ...progress },
      rank: { ...rank, next: RANKS[rank.index] ?? null },
      ranks: RANKS,
      xpRules: XP_RULES.map(({ id, rule, xp }) => ({ id, label: rule, xp })),
      today: lines && {
        puzzleDate: asOfPuzzleDate,
        solved: isSolved(todays),
        xp: sum(lines),
        lines,
      },
      fresh: {
        medals: freshMedals,
        levels: progress.level > seenLevel ? { from: seenLevel, to: progress.level } : null,
        rank: rank.level > seenLevel ? rank : null,
        hero: pickHero(
          freshMedals.filter(({ earnedAt }) => Date.parse(earnedAt) > offeredSince),
          rank.level > levelAt(offeredSince) ? rank : null
        ),
      },
      welcome: seenAt || !last ? null : { medals: earnedMedals.length - freshMedals.length },
      next: closestGoals(entries, ladderViews),
      counts: { earned: ladderDates.length, total: ladderMedals.length },
      marks: impossibleViews.filter(({ earnedAt }) => earnedAt).length,
      ladders: ladderViews,
      hidden: {
        total: HIDDEN_MEDALS.length,
        medals: hiddenViews,
        riddles: HIDDEN_MEDALS.filter(({ id }) => !earnedAt(id)).map(({ riddle }) => riddle),
      },
      impossible: impossibleViews,
      retired: retiredMedals(held),
    },
    earned: [...unlocks.values()].filter(({ id }) => !held.has(id)),
  };
}

const CURRENT_IDS = new Set(
  [...LADDERS.flatMap(({ medals }) => medals), ...HIDDEN_MEDALS, ...IMPOSSIBLE_MEDALS].map(
    ({ id }) => id
  )
);

function retiredMedals(held: ReadonlyMap<string, Date>) {
  return ALL_ACHIEVEMENTS.flatMap(({ id, name }) => {
    const date = held.get(id);
    return date && !CURRENT_IDS.has(id) ? { id, name, earnedAt: date.toISOString() } : [];
  });
}
