import { describe, expect, it } from "@jest/globals";
import {
  BOARD_SIZE,
  type BoardId,
  type BoardPlayer,
  boardFrom,
  type OwnStanding,
  ownPlace,
} from "@/lib/leaderboard";

const player = (name: string, points: number, streak = 0): BoardPlayer => ({
  id: name,
  name,
  level: 1,
  points,
  streak,
});

const you = (points: number, streak = 0, rank: number | null = null): OwnStanding => ({
  ...player("you", points, streak),
  rank,
});

/** Reads the two lines the way they appear on screen. */
const lines = (board: BoardId, players: BoardPlayer[], own: OwnStanding) => {
  const { title, detail } = ownPlace(board, players, own);
  return [title, detail?.replaceAll("\u00a0", " ") ?? null];
};

/** A full list: the best player has 2,500 points and a 125-day streak, the last 100 and 101. */
const full = Array.from({ length: BOARD_SIZE }, (_, index) =>
  player(`p${index + 1}`, (BOARD_SIZE - index) * 100, 125 - index)
);

describe("ownPlace", () => {
  it("says how far the next place is", () => {
    const players = [player("Ada", 1000), player("Bo", 400), player("you", 150)];
    expect(lines("allTime", players, you(150))).toEqual(["You’re 3rd", "250 points behind Bo."]);
  });

  it("says how far clear the first player is", () => {
    const players = [player("you", 1500), player("Ada", 1499)];
    expect(lines("week", players, you(1500))).toEqual(["You’re first", "1 point ahead of Ada."]);
    expect(lines("week", [player("you", 1500)], you(1500))).toEqual([
      "You’re first",
      "Nobody else is on this list yet.",
    ]);
  });

  it("measures the streak list in days", () => {
    const players = [player("Ada", 10, 12), player("you", 9000, 9), player("Bo", 9500, 9)];
    expect(lines("streak", players, you(9000, 9))).toEqual(["You’re 2nd", "3 days behind Ada."]);
  });

  it("calls a tie a tie", () => {
    const players = [player("Ada", 300, 4), player("you", 300, 2)];
    expect(lines("month", players, you(300, 2))).toEqual(["You’re 2nd", "Tied with Ada."]);
  });

  it("goes by the list rather than a newer count", () => {
    const players = [player("Ada", 1000), player("you", 400)];
    expect(lines("allTime", players, you(1200, 0, 1))[0]).toBe("You’re 2nd");
  });

  it("points at the last place from outside a full list", () => {
    expect(lines("allTime", full, you(40, 3, 1021))).toEqual([
      "You’re 1,021st",
      "60 points behind 25th place.",
    ]);
  });

  it("leaves the distance out when the list hasn’t caught up", () => {
    expect(lines("allTime", full, you(9000, 3, 1))).toEqual(["You’re first", null]);
    expect(lines("today", [player("Ada", 10)], you(5, 1, 2))).toEqual(["You’re 2nd", null]);
  });

  it("tells a player who isn’t on the list how to join it", () => {
    expect(lines("today", full, you(900))).toEqual([
      "Not on this list yet",
      "Solve a daily puzzle to join it.",
    ]);
    expect(lines("streak", full, you(900, 0))).toEqual([
      "Not on this list yet",
      "Solve a daily puzzle to start a streak.",
    ]);
    expect(lines("streak", full, you(900, 12))).toEqual([
      "Not on this list yet",
      "The shortest here is 101 days.",
    ]);
  });

  it("writes every ordinal the way it’s said", () => {
    const title = (rank: number) => ownPlace("allTime", [], you(1, 0, rank)).title;
    expect([2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(title)).toEqual(
      ["2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st", "111th"].map(
        (place) => `You’re ${place}`
      )
    );
  });
});

describe("boardFrom", () => {
  it("falls back to all time for anything it doesn’t know", () => {
    expect(boardFrom("streak")).toBe("streak");
    expect(boardFrom("week")).toBe("week");
    expect([undefined, null, "", "points", "constructor"].map(boardFrom)).toEqual(
      Array(5).fill("allTime")
    );
  });
});
