import { levelProgress, RANKS, rankForLevel, xpForLevel } from "../levels";

describe("level curve", () => {
  it("gives the first level for one solve and settles at 300 XP a level", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(xpForLevel)).toEqual([
      0, 100, 250, 450, 700, 1000, 1300, 1600,
    ]);
  });

  it("reports the level, the XP inside it and what the next one costs", () => {
    expect(levelProgress(0)).toEqual({ level: 1, intoLevel: 0, forLevel: 100 });
    expect(levelProgress(99)).toEqual({ level: 1, intoLevel: 99, forLevel: 100 });
    expect(levelProgress(100)).toEqual({ level: 2, intoLevel: 0, forLevel: 150 });
    expect(levelProgress(999)).toEqual({ level: 5, intoLevel: 299, forLevel: 300 });
    expect(levelProgress(1000)).toEqual({ level: 6, intoLevel: 0, forLevel: 300 });
    expect(levelProgress(1450)).toEqual({ level: 7, intoLevel: 150, forLevel: 300 });
  });

  it("treats a negative or broken total as a fresh start", () => {
    expect(levelProgress(-5).level).toBe(1);
    expect(levelProgress(Number.NaN)).toEqual({ level: 1, intoLevel: 0, forLevel: 100 });
  });

  it("never shows a lower level than the Journey level players already have", () => {
    for (let xp = 0; xp <= 60_000; xp += 25) {
      expect(levelProgress(xp).level).toBeGreaterThanOrEqual(Math.floor(xp / 300) + 1);
    }
  });
});

describe("ranks", () => {
  it("starts at level 1 and gets further apart", () => {
    expect(RANKS[0]).toMatchObject({ index: 1, name: "Curious mind", level: 1 });
    const gaps = RANKS.slice(1).map((rank, index) => rank.level - RANKS[index]!.level);
    expect(gaps).toEqual([...gaps].sort((a, b) => a - b));
  });

  it("keeps every title the iOS app already awards at or before its old level", () => {
    const oldLevels = {
      "Curious mind": 1,
      "Clue catcher": 2,
      "Pattern finder": 4,
      "Connection maker": 7,
      "Aha expert": 11,
    };
    for (const [name, level] of Object.entries(oldLevels)) {
      expect(RANKS.find((rank) => rank.name === name)!.level).toBeLessThanOrEqual(level);
    }
  });

  it("finds the rank for any level, including levels past the last rank", () => {
    expect(rankForLevel(1).name).toBe("Curious mind");
    expect(rankForLevel(3).name).toBe("Clue catcher");
    expect(rankForLevel(4).name).toBe("Pattern finder");
    expect(rankForLevel(10_000)).toBe(RANKS.at(-1));
  });

  it("gives each rank one more dot, and never joins a dot the long way round", () => {
    RANKS.forEach(({ emblem }, position) => {
      expect(emblem.points).toBe(position + 1);
      for (const step of emblem.steps) expect(step).toBeLessThanOrEqual(emblem.points / 2);
    });
    expect(RANKS[5]!.emblem.steps).not.toContain(2);
  });
});
