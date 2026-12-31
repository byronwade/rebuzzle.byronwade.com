/**
 * The progression payload: what the server sends and the web and iOS apps draw.
 * Names and sentences come from the server, so a new medal needs no app update.
 */

import type { LevelProgress, Rank } from "./levels";

/** Four ladder tiers, plus hidden finds and the nearly impossible set. */
export type Tier = "bronze" | "silver" | "gold" | "diamond" | "hidden" | "impossible";

export interface MedalView {
  id: string;
  name: string;
  tier: Tier;
  /** What to do or, once it is earned, what the player did. */
  detail: string;
  target: number;
  xp: number;
  /** ISO time, or null while it is still to do. */
  earnedAt: string | null;
}

/** A medal with a count the player can watch rise. */
export interface TrackedMedal extends MedalView {
  /** How far the player has got towards `target`. Meaningless once it is earned. */
  value: number;
}

export interface LadderView {
  id: string;
  group: string;
  name: string;
  /** What counts and, for a run, what starts it again. */
  rule: string;
  /** Progress towards the next medal. */
  value: number;
  /** Longest run so far; null for ladders that only ever go up. */
  best: number | null;
  medals: TrackedMedal[];
}

export interface ImpossibleMedal extends TrackedMedal {
  /** The closest the player has come. */
  best: number;
}

export interface Goal {
  id: string;
  ladderId: string;
  name: string;
  tier: Tier;
  detail: string;
  value: number;
  target: number;
}

export interface XPLine {
  id: string;
  label: string;
  xp: number;
}

export type Hero = { kind: "rank" } | { kind: "medal"; id: string };

export interface ProgressionSnapshot {
  version: 1;
  /** Send this back as `seenThrough` once the player has seen `fresh` or `welcome`. */
  evaluatedAt: string;
  xp: LevelProgress & { total: number };
  rank: Rank & { next: Rank | null };
  /** Every rank, lowest first. */
  ranks: readonly Rank[];
  /** What a day of play can earn. Medals add their own XP. */
  xpRules: XPLine[];
  /** Where today's XP came from; null until today's puzzle is finished. */
  today: { puzzleDate: string; solved: boolean; xp: number; lines: XPLine[] } | null;
  /** What happened since the player last looked. */
  fresh: {
    /** Rarest first. */
    medals: MedalView[];
    levels: { from: number; to: number } | null;
    rank: Rank | null;
    /** The one worth a full screen, if any. Left unopened, it is offered until one more puzzle is done. */
    hero: Hero | null;
  };
  /** For a player whose history predates medals, until they first look: the medals it had earned. */
  welcome: { medals: number } | null;
  /** The three medals this player is closest to. */
  next: Goal[];
  /**
   * Ladder medals only, so a full count is always The Full Set. Hidden medals need
   * luck or a date, so like the nearly impossible ones they sit outside it.
   */
  counts: { earned: number; total: number };
  /** Nearly impossible medals earned. */
  marks: number;
  ladders: LadderView[];
  /** Unfound medals appear only as riddles. */
  hidden: { total: number; medals: MedalView[]; riddles: string[] };
  impossible: ImpossibleMedal[];
  /** Medals from the first catalogue that can no longer be earned. */
  retired: { id: string; name: string; earnedAt: string }[];
}
