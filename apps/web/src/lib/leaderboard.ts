/**
 * The leaderboard's lists, and what they say about a player's own place.
 * Safe to import in client code.
 */

import { formatNumber } from "@/lib/progression/copy";

/** How many players one list shows. */
export const BOARD_SIZE = 25;

export const BOARDS = [
  { id: "today", label: "Today", caption: "Played in the last 24 hours, by total points" },
  { id: "week", label: "Week", caption: "Played in the last 7 days, by total points" },
  { id: "month", label: "Month", caption: "Played in the last 30 days, by total points" },
  { id: "allTime", label: "All time", caption: "Every player, by total points" },
  { id: "streak", label: "Streaks", caption: "The longest streaks still running" },
] as const;

export type BoardId = (typeof BOARDS)[number]["id"];

export const boardFrom = (value: string | null | undefined): BoardId =>
  BOARDS.find(({ id }) => id === value)?.id ?? "allTime";

export interface BoardPlayer {
  id: string;
  name: string;
  level: number;
  points: number;
  /** In days. */
  streak: number;
}

/** The signed-in player as they stand now. The list itself can be half a minute older. */
export interface OwnStanding extends BoardPlayer {
  /** Null when they aren't on this list, or nobody counted. */
  rank: number | null;
}

/** What a list ranks by. */
export const boardFigure = (board: BoardId, { points, streak }: BoardPlayer) =>
  board === "streak" ? streak : points;

export function boardUnit(board: BoardId, amount: number): string {
  if (board === "streak") return amount === 1 ? "day" : "days";
  return amount === 1 ? "point" : "points";
}

const ordinals = new Intl.PluralRules("en-US", { type: "ordinal" });
const ENDING: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "st", two: "nd", few: "rd" };

const nth = (place: number) =>
  place === 1 ? "first" : `${formatNumber(place)}${ENDING[ordinals.select(place)] ?? "th"}`;

/** Where the player stands, and what is between them and the next place. */
export function ownPlace(
  board: BoardId,
  players: readonly BoardPlayer[],
  you: OwnStanding
): { title: string; detail: string | null } {
  const amount = (value: number) =>
    `${formatNumber(value)}\u00a0${boardUnit(board, value)}` as const;
  const figure = (player: BoardPlayer) => boardFigure(board, player);

  // The list is what they see, so it decides their place whenever they're on it.
  const index = players.findIndex(({ id }) => id === you.id);
  const listed = players[index];
  if (listed) {
    const title = `You’re ${nth(index + 1)}`;
    const rival = players[index === 0 ? 1 : index - 1];
    if (!rival) return { title, detail: "Nobody else is on this list yet." };
    const gap = Math.abs(figure(rival) - figure(listed));
    if (gap === 0) return { title, detail: `Tied with ${rival.name}.` };
    return {
      title,
      detail: `${amount(gap)} ${index === 0 ? "ahead of" : "behind"} ${rival.name}.`,
    };
  }

  const last = players.length >= BOARD_SIZE ? players.at(-1) : undefined;
  if (you.rank !== null) {
    const gap = last ? figure(last) - figure(you) : 0;
    return {
      title: `You’re ${nth(you.rank)}`,
      detail: gap > 0 ? `${amount(gap)} behind ${nth(players.length)}\u00a0place.` : null,
    };
  }

  const title = "Not on this list yet";
  if (board !== "streak") return { title, detail: "Solve a daily puzzle to join it." };
  if (you.streak === 0) return { title, detail: "Solve a daily puzzle to start a streak." };
  return { title, detail: last ? `The shortest here is ${amount(last.streak)}.` : null };
}
