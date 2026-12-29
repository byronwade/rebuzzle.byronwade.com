/**
 * The geometry of medals and rank emblems, in a 100 by 100 box with y pointing
 * down. The iOS app draws the same shapes.
 */

import type { Emblem } from "./levels";
import type { Tier } from "./types";

export type Point = readonly [x: number, y: number];

/** `count` points spaced evenly round the centre, clockwise from the top. */
export function ring(count: number, radius: number, turn = 0): Point[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = 2 * Math.PI * (index / count + turn) - Math.PI / 2;
    return [50 + radius * Math.cos(angle), 50 + radius * Math.sin(angle)] as const;
  });
}

const at = ([x, y]: Point) => `${Number(x.toFixed(2))} ${Number(y.toFixed(2))}`;

/** An SVG path through every point and back to the first. */
export const outline = (points: readonly Point[]) => `M${points.map(at).join("L")}Z`;

const DISC = "M50 9A41 41 0 0 1 50 91A41 41 0 0 1 50 9Z";
const SEAL_DIPS = ring(24, 37.5);

/** Each tier has its own shape, so telling them apart never depends on colour. */
export const BODY: Readonly<Record<Tier, string>> = {
  bronze:
    "M32 11H68A21 21 0 0 1 89 32V68A21 21 0 0 1 68 89H32A21 21 0 0 1 11 68V32A21 21 0 0 1 32 11Z",
  silver: outline(ring(6, 41)),
  gold: outline(ring(24, 43).map((peak, index) => (index % 2 ? SEAL_DIPS[index]! : peak))),
  diamond: outline(ring(8, 42, 1 / 16)),
  hidden: DISC,
  impossible: DISC,
};

export interface Facet {
  path: string;
  fill: string;
}

const RIM = ring(8, 42, 1 / 16);
const TABLE = ring(8, 29);

/** The cut faces round a diamond medal, brightest at the top. */
export const FACETS: readonly Facet[] = (
  [
    ["#e9fbff", "#d9f5fe"],
    ["#c5effb", "#a8e5f7"],
    ["#8fdcf5", "#79cfeb"],
    ["#63c3e3", "#58b9da"],
    ["#4fb2d6", "#58b9da"],
    ["#63c3e3", "#79cfeb"],
    ["#8fdcf5", "#a8e5f7"],
    ["#d9f5fe", "#c5effb"],
  ] as const
).flatMap(([outer, inner], index) => {
  const next = (index + 1) % 8;
  return [
    { path: outline([RIM[index]!, RIM[next]!, TABLE[next]!]), fill: outer },
    { path: outline([RIM[index]!, TABLE[index]!, TABLE[next]!]), fill: inner },
  ];
});

/** The flat top of a diamond medal, behind its number. */
export const FACET_TABLE = outline(TABLE);

/** One face at a time, clockwise, for light passing over a diamond medal. */
export const GLINTS: readonly string[] = RIM.map((corner, index) => {
  const next = (index + 1) % 8;
  return outline([corner, RIM[next]!, TABLE[next]!, TABLE[index]!]);
});

/** Four points with hollow sides: the mark of a hidden medal. */
export function spark(radius: number): string {
  const hollows = ring(4, radius * 0.36, 1 / 8);
  return outline(ring(4, radius).flatMap((tip, index) => [tip, hollows[index]!]));
}

/** The twenty-five dots of a nearly impossible medal. */
export const LACE_DOTS = ring(25, 39);

/** One unbroken line through all of them, six along each time. */
export const LACE = outline(LACE_DOTS.map((_, index) => LACE_DOTS[(index * 6) % 25]!));

/** Type size for the number on a medal, by how many characters it has. */
export function numberSize(text: string, tier: Tier): number {
  const sizes = tier === "impossible" ? [38, 31, 25, 21, 18.5] : [46, 38, 30, 25, 21];
  return sizes[text.length - 1] ?? 16;
}

export interface EmblemLines {
  step: number;
  count: number;
  path: string;
}

/**
 * The lines of a rank emblem, one path for each step. All the lines in a path
 * are the same length, so they can be drawn in together.
 */
export function emblemLines({ points, steps }: Emblem, radius: number): EmblemLines[] {
  const dots = ring(points, radius);
  return steps.map((step) => {
    // A line straight across would be drawn again from its other end.
    const count = step * 2 === points ? step : points;
    const path = dots
      .slice(0, count)
      .map((dot, index) => `M${at(dot)}L${at(dots[(index + step) % points]!)}`)
      .join("");
    return { step, count, path };
  });
}
