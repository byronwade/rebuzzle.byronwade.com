import {
  BODY,
  emblemLines,
  FACET_TABLE,
  FACETS,
  GLINTS,
  LACE,
  LACE_DOTS,
  numberSize,
  ring,
  spark,
} from "../art";
import { RANKS } from "../levels";

const numbersIn = (path: string) => (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

const linesIn = (path: string) =>
  path
    .split("M")
    .filter(Boolean)
    .map((line) => line.split("L").sort().join(" to "));

describe("medal shapes", () => {
  it("starts a ring at the top and goes clockwise", () => {
    const [top, right, bottom, left] = ring(4, 10).map(([x, y]) => [Math.round(x), Math.round(y)]);
    expect([top, right, bottom, left]).toEqual([
      [50, 40],
      [60, 50],
      [50, 60],
      [40, 50],
    ]);
  });

  it("keeps every shape inside the box, with room for its outline", () => {
    const paths = [...Object.values(BODY), ...FACETS.map(({ path }) => path), ...GLINTS];
    for (const path of [...paths, FACET_TABLE, LACE, spark(27)]) {
      expect(path).toMatch(/^M.+Z$/);
      expect(Math.min(...numbersIn(path))).toBeGreaterThanOrEqual(0);
      expect(Math.max(...numbersIn(path))).toBeLessThanOrEqual(93);
    }
  });

  it("gives each ladder tier a shape of its own", () => {
    const { bronze, silver, gold, diamond, hidden } = BODY;
    expect(new Set([bronze, silver, gold, diamond, hidden]).size).toBe(5);
  });

  it("strings the lace through all twenty-five dots without a break", () => {
    const stops = LACE.slice(1, -1).split("L");
    expect(LACE_DOTS).toHaveLength(25);
    expect(new Set(stops).size).toBe(25);
    expect(LACE.match(/M/g)).toHaveLength(1);
  });

  it("shrinks a longer number and still fits one it has never seen", () => {
    expect(["1", "25", "365", "1,000"].map((text) => numberSize(text, "gold"))).toEqual([
      46, 38, 30, 21,
    ]);
    expect(["7", "21", "365", "1,000"].map((text) => numberSize(text, "impossible"))).toEqual([
      38, 31, 25, 18.5,
    ]);
    expect(numberSize("10,000", "diamond")).toBeLessThan(numberSize("1,000", "diamond"));
  });
});

describe("rank emblems", () => {
  it.each(RANKS.map((rank) => [rank.name, rank] as const))(
    "draws %s without a repeat",
    (_, rank) => {
      const { points, steps } = rank.emblem;
      const drawn = emblemLines(rank.emblem, 30);
      const lines = drawn.flatMap(({ path }) => linesIn(path));
      expect(drawn).toHaveLength(steps.length);
      expect(new Set(lines).size).toBe(lines.length);
      expect(lines).toHaveLength(drawn.reduce((total, { count }) => total + count, 0));
      if (points === 1) expect(lines).toHaveLength(0);
    }
  );

  it("joins every dot to every other in the last one", () => {
    const { emblem } = RANKS.at(-1)!;
    const lines = emblemLines(emblem, 30).flatMap(({ path }) => linesIn(path));
    expect(lines).toHaveLength((emblem.points * (emblem.points - 1)) / 2);
  });
});
