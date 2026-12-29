import { ALL_ACHIEVEMENTS } from "@rebuzzle/game-logic";
import { HIDDEN_MEDALS, IMPOSSIBLE_MEDALS, LADDERS, TIER_XP } from "../catalogue";

const ladderMedals = LADDERS.flatMap((ladder) =>
  ladder.medals.map((medal) => ({ ...medal, goal: ladder.goal(medal), proof: ladder.proof(medal) }))
);
const all = [...ladderMedals, ...HIDDEN_MEDALS, ...IMPOSSIBLE_MEDALS];

describe("medal catalogue", () => {
  it("gives every medal its own id and its own name", () => {
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
    expect(new Set(all.map(({ name }) => name)).size).toBe(all.length);
  });

  it("makes each step up a ladder harder and never worth less", () => {
    for (const { medals } of LADDERS) {
      const targets = medals.map(({ target }) => target);
      const xp = medals.map(({ tier }) => TIER_XP[tier]);
      expect(targets).toEqual([...new Set(targets)].sort((a, b) => a - b));
      expect(xp).toEqual([...xp].sort((a, b) => a - b));
    }
  });

  it("states every rule and result as a plain sentence", () => {
    const rules = LADDERS.map(({ rule }) => rule);
    for (const text of [...rules, ...all.flatMap(({ goal, proof }) => [goal, proof])]) {
      expect(text).toMatch(/^[A-Z].*\.$/);
      expect(text).not.toMatch(/['"—]|undefined|NaN/);
    }
  });

  it("says what starts every run again", () => {
    const runs = LADDERS.filter(({ run, id }) => run && id !== "streak");
    expect(runs.map(({ id }) => id)).toEqual(["solve-run", "first-guess-run", "no-hint-run"]);
    for (const { rule } of runs) expect(rule).toMatch(/starts the run again/);
  });

  it("asks for no run so long that one slip costs more than about a month", () => {
    for (const { medals } of LADDERS.filter(({ run }) => run)) {
      expect(Math.max(...medals.map(({ target }) => target))).toBeLessThanOrEqual(30);
    }
  });

  it("names the spare days wherever a goal has them", () => {
    const spared = IMPOSSIBLE_MEDALS.filter(({ spares }) => spares);
    expect(spared.map(({ id }) => id)).toEqual(["clean_thirty", "unaided_hundred"]);
    for (const { goal, proof, target, spares } of spared) {
      expect(goal).toContain(`for ${target} days`);
      expect(proof).toContain(`for ${target} days, with no more than ${spares} spare days`);
    }
  });

  it("does not give a hidden medal away in its riddle", () => {
    for (const { name, riddle } of HIDDEN_MEDALS) {
      expect(riddle.toLowerCase()).not.toContain(name.toLowerCase());
    }
  });

  it("pays no XP for the nearly impossible set, so nobody needs one to rank up", () => {
    expect(TIER_XP.impossible).toBe(0);
    expect(IMPOSSIBLE_MEDALS.every(({ tier }) => tier === "impossible")).toBe(true);
  });

  it("makes The Full Set every ladder medal", () => {
    expect(IMPOSSIBLE_MEDALS.find(({ id }) => id === "full_set")?.target).toBe(ladderMedals.length);
  });

  it("keeps players' existing unlocks by reusing the first catalogue's ids", () => {
    const first = new Set(ALL_ACHIEVEMENTS.map(({ id }) => id));
    // Renaming one of these ids would take the medal away from everyone who has it.
    expect(all.filter(({ id }) => first.has(id))).toHaveLength(37);
  });
});
