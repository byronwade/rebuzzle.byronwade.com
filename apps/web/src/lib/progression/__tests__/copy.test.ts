import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  besidesHero,
  earnedLine,
  earnedOnPuzzle,
  fraction,
  goalLine,
  hasNews,
  heroAction,
  heroOf,
  levelLine,
  medalCountLine,
  medalLabel,
  medalXPLine,
  nextOnLadder,
  rankLine,
  recentMedals,
  shareText,
  welcomeLine,
  xpGain,
} from "../copy";
import type { MedalView, ProgressionSnapshot, Tier } from "../types";

// Real responses, kept in step with the route by its own test and shared with iOS.
const samples: Record<string, { progression: ProgressionSnapshot }> = JSON.parse(
  readFileSync(
    resolve(process.cwd(), "../ios/Core/Tests/RebuzzleCoreTests/Fixtures/journey-progress.json"),
    "utf8"
  )
);
const sample = (name: "firstDay" | "newRank" | "firstLook") =>
  structuredClone(samples[name]!.progression);

const plain = (text: string) => text.replaceAll("\u00a0", " ");

const medal = (tier: Tier, overrides: Partial<MedalView> = {}): MedalView => ({
  id: `${tier}-medal`,
  name: "Century Club",
  tier,
  detail: "You solved 100 daily puzzles.",
  target: 100,
  xp: 100,
  earnedAt: "2026-10-25T17:10:00.000Z",
  ...overrides,
});

const withHero = (tier: Tier) => {
  const snapshot = sample("newRank");
  const won = medal(tier);
  snapshot.fresh.medals.unshift(won);
  snapshot.fresh.hero = { kind: "medal", id: won.id };
  return snapshot;
};

describe("progress wording", () => {
  it("says what is done before halfway and what is left after", () => {
    const line = (intoLevel: number) => plain(levelLine({ level: 18, intoLevel, forLevel: 300 }));
    expect(line(0)).toBe("0 of 300 XP");
    expect(line(149)).toBe("149 of 300 XP");
    expect(line(150)).toBe("150 XP to level 19");
    expect(line(260)).toBe("40 XP to level 19");

    expect(goalLine(27, 100)).toBe("27 of 100");
    expect(goalLine(50, 100)).toBe("50 to go");
    expect(goalLine(27, 30)).toBe("3 to go");
    expect(goalLine(120, 1000)).toBe("120 of 1,000");
  });

  it("never counts past a goal", () => {
    expect(goalLine(100, 100)).toBe("100 of 100");
    expect(goalLine(140, 100)).toBe("100 of 100");
    expect(fraction(140, 100)).toBe(1);
    expect(fraction(-1, 100)).toBe(0);
    expect(fraction(1, 0)).toBe(0);
  });

  it("names the next rank, and the last one honestly", () => {
    const { rank } = sample("newRank");
    expect(plain(rankLine(rank))).toBe("Word alchemist is next, at level 27.");
    expect(rankLine({ ...rank, next: null })).toBe("That’s the last rank. Levels keep going.");
  });

  it("counts one medal and many", () => {
    expect(plain(welcomeLine(33))).toContain("already earned you 33 medals.");
    expect(plain(welcomeLine(1))).toContain("already earned you 1 medal.");
    expect(plain(xpGain(1250))).toBe("+1,250 XP");

    const line = (found: number, marks: number) => {
      const hidden = { total: 11, medals: Array(found).fill(medal("hidden")), riddles: [] };
      return plain(medalCountLine({ counts: { earned: 19, total: 53 }, hidden, marks }));
    };
    expect(line(0, 0)).toBe("You have 19 of 53 medals.");
    expect(line(1, 0)).toBe("You have 19 of 53 medals, plus 1 hidden one.");
    expect(line(0, 3)).toBe("You have 19 of 53 medals, plus 3 nearly impossible ones.");
    expect(line(2, 1)).toBe(
      "You have 19 of 53 medals, plus 2 hidden ones and 1 nearly impossible one."
    );
  });

  it("reads what medals are worth from the medals themselves", () => {
    const { ladders } = sample("newRank");
    expect(plain(medalXPLine(ladders))).toMatch(/^Medals add 25 to 250 XP more\./);
    ladders[0]!.medals[0]!.xp = 5;
    ladders[0]!.medals.at(-1)!.xp = 1500;
    expect(plain(medalXPLine(ladders))).toMatch(/^Medals add 5 to 1,500 XP more\./);
  });

  it("describes a medal that is only a picture", () => {
    const goal = medal("silver", { name: "Half Century", target: 50, earnedAt: null });
    expect(medalLabel({ ...goal, value: 27 })).toBe("Half Century, silver medal, 27 of 50");
    expect(medalLabel({ ...medal("silver"), value: 27 })).toBe(
      "Century Club, silver medal, earned"
    );
    expect(earnedLine("2026-10-25T17:10:00.000Z")).toMatch(/^Earned .*2026/);
  });
});

describe("what a result shows", () => {
  it("only claims XP for the puzzle it belongs to", () => {
    const snapshot = sample("newRank");
    expect(earnedOnPuzzle(snapshot, "2026-10-25")?.xp).toBe(250);
    expect(earnedOnPuzzle(snapshot, "2026-10-26")).toBeNull();
    expect(earnedOnPuzzle(snapshot, undefined)).toBeNull();
    expect(earnedOnPuzzle(sample("firstLook"), "2026-10-25")).toBeNull();
  });

  it("offers a full screen for a new rank and keeps the medal beside it", () => {
    const snapshot = sample("newRank");
    const hero = heroOf(snapshot)!;
    expect(hero).toMatchObject({ kind: "rank", rank: { name: "Code cracker" } });
    expect(heroAction(hero)).toBe("See your new rank");
    expect(plain(shareText(hero, snapshot))).toBe(
      "I just reached Code cracker on Rebuzzle. That’s level 18."
    );
    expect(besidesHero(snapshot, hero)).toEqual({ rank: null, medals: snapshot.fresh.medals });
  });

  it.each([
    ["gold", "See your gold medal", "I just earned Century Club, a gold medal on Rebuzzle."],
    [
      "diamond",
      "See your diamond medal",
      "I just earned Century Club, a diamond medal on Rebuzzle.",
    ],
    ["hidden", "See what you found", "I just earned Century Club, a hidden medal on Rebuzzle."],
    [
      "impossible",
      "See what you just did",
      "I just earned Century Club on Rebuzzle. It’s nearly impossible.",
    ],
  ] as const)("words a %s medal", (tier, action, share) => {
    const snapshot = withHero(tier);
    const hero = heroOf(snapshot)!;
    expect(heroAction(hero)).toBe(action);
    expect(shareText(hero, snapshot)).toBe(share);

    const { rank, medals } = besidesHero(snapshot, hero);
    expect(rank?.name).toBe("Code cracker");
    expect(medals.map(({ id }) => id)).toEqual(["full_weeks_4"]);
  });

  it("offers nothing when the server's news doesn't add up", () => {
    const snapshot = sample("newRank");
    expect(heroOf({ ...snapshot, fresh: { ...snapshot.fresh, rank: null } })).toBeNull();
    snapshot.fresh.hero = { kind: "medal", id: "not-in-the-list" };
    expect(heroOf(snapshot)).toBeNull();
    expect(heroOf(sample("firstLook"))).toBeNull();
  });

  it("points to the next medal of the same kind, if one is left", () => {
    const snapshot = sample("newRank");
    const next = nextOnLadder(snapshot, "full_weeks_4")!;
    const ladder = snapshot.ladders.find(({ medals }) => medals.includes(next))!;
    expect(ladder.medals.some(({ id }) => id === "full_weeks_4")).toBe(true);
    expect(next.earnedAt).toBeNull();
    expect(next.value).toBe(ladder.value);

    for (const item of ladder.medals) item.earnedAt = "2026-10-25T17:10:00.000Z";
    expect(nextOnLadder(snapshot, "full_weeks_4")).toBeUndefined();
    expect(nextOnLadder(snapshot, "unknown")).toBeUndefined();
  });

  it("lists the latest medals of every kind, newest first", () => {
    const snapshot = sample("newRank");
    const at = (day: number) => `2026-10-${day}T17:10:00.000Z`;
    for (const { medals } of snapshot.ladders) for (const item of medals) item.earnedAt = null;
    for (const item of [...snapshot.hidden.medals, ...snapshot.impossible]) item.earnedAt = null;
    expect(recentMedals(snapshot, 4)).toEqual([]);

    const [first, second] = snapshot.ladders.map(({ medals }) => medals[0]!);
    const feat = snapshot.impossible[0]!;
    first!.earnedAt = at(11);
    second!.earnedAt = at(13);
    feat.earnedAt = at(12);
    snapshot.retired = [{ id: "old", name: "Old", earnedAt: at(20) }];
    expect(recentMedals(snapshot, 4)).toEqual([second, feat, first]);
    expect(recentMedals(snapshot, 2)).toEqual([second, feat]);
  });

  it("knows when there is something the player has not seen", () => {
    expect(hasNews(sample("newRank"))).toBe(true);
    expect(hasNews(sample("firstLook"))).toBe(true);
    const quiet = sample("firstLook");
    quiet.welcome = null;
    expect(hasNews(quiet)).toBe(false);
  });
});
