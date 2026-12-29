import { LADDERS } from "../catalogue";
import { type EngineInput, evaluateProgression, type ProgressEntry } from "../engine";

const DAY = 86_400_000;
const LADDER_MEDALS = LADDERS.flatMap(({ medals }) => medals).length;

/** "1", "2", "3" solve on that guess, "4+" solves late, "x" is a miss, "-" is a day off. */
type Day = string;

/** Builds one row per character. A trailing "h" means the player used a hint. */
function play(start: string, days: Day[]): ProgressEntry[] {
  const first = Date.parse(`${start}T00:00:00.000Z`);
  return days.flatMap((day, index) => {
    if (day === "-") return [];
    const hinted = day.endsWith("h");
    const mark = hinted ? day.slice(0, -1) : day;
    const date = new Date(first + index * DAY);
    const solved = mark !== "x";
    return [
      {
        puzzleDate: date.toISOString().slice(0, 10),
        puzzleId: `puzzle-${index}`,
        outcome: solved ? ("solved" as const) : ("failed" as const),
        attempts: solved ? Number(mark) : 3,
        hintCount: hinted ? 1 : 0,
        completedAt: new Date(date.getTime() + 18 * 3_600_000),
      },
    ];
  });
}

const dateAfter = (start: string, days: number) =>
  new Date(Date.parse(`${start}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10);

const repeat = (day: Day, count: number): Day[] => Array.from({ length: count }, () => day);

function evaluate(entries: ProgressEntry[], overrides: Partial<EngineInput> = {}) {
  const last = entries.at(-1);
  return evaluateProgression({
    entries,
    unfinished: [],
    asOfPuzzleDate: last?.puzzleDate ?? "2026-03-02",
    currentStreak: 0,
    bestStreak: 0,
    held: new Map(),
    carryXP: 0,
    seenAt: new Date(0),
    now: new Date((last?.completedAt.getTime() ?? Date.parse("2026-03-02")) + 60_000),
    ...overrides,
  });
}

const ids = (result: ReturnType<typeof evaluate>) => result.earned.map((medal) => medal.id);

// 2026-03-02 is a Monday.
const MONDAY = "2026-03-02";

describe("XP", () => {
  it("itemises a first-guess, no-hint solve with its medals", () => {
    const { snapshot } = evaluate(play(MONDAY, ["1"]));

    expect(snapshot.today).toEqual({
      puzzleDate: MONDAY,
      solved: true,
      xp: 200,
      lines: [
        { id: "solved", label: "Solved", xp: 100 },
        { id: "first-guess", label: "First guess", xp: 25 },
        { id: "no-hints", label: "No hints", xp: 25 },
        { id: "first_steps", label: "First Steps", xp: 25 },
        { id: "first_perfect", label: "Nailed It!", xp: 25 },
      ],
    });
    expect(snapshot.xp).toEqual({ total: 200, level: 2, intoLevel: 100, forLevel: 150 });
  });

  it("still pays something for playing a puzzle to the end", () => {
    const { snapshot } = evaluate(play(MONDAY, ["x"]));

    expect(snapshot.today).toEqual({
      puzzleDate: MONDAY,
      solved: false,
      xp: 25,
      lines: [{ id: "finished", label: "Played to the end", xp: 25 }],
    });
    expect(snapshot.xp).toMatchObject({ total: 25, level: 1 });
  });

  it("adds the weekly bonus once, on the third puzzle of a Monday to Sunday week", () => {
    const lines = (count: number) =>
      evaluate(play(MONDAY, repeat("x", count))).snapshot.today?.lines.map((line) => line.id);

    expect(lines(2)).not.toContain("three-days");
    expect(lines(3)).toContain("three-days");
    expect(lines(4)).not.toContain("three-days");
  });

  it("welcomes a player back after two missed days, for less than one missed day was worth", () => {
    const back = (days: Day[]) =>
      evaluate(play(MONDAY, days)).snapshot.today?.lines.find((line) => line.id === "welcome-back");

    expect(back(["x", "-", "x"])).toBeUndefined();
    expect(back(["x", "-", "-", "x"])).toEqual({
      id: "welcome-back",
      label: "Welcome back",
      xp: 25,
    });
  });

  it("does not guess at hints the history never recorded", () => {
    const [entry] = play(MONDAY, ["1"]);
    const { snapshot } = evaluate([{ ...entry!, hintCount: null }]);

    expect(snapshot.today?.lines.map((line) => line.id)).not.toContain("no-hints");
  });

  it("adds carried XP to the total without calling it today's", () => {
    const { snapshot } = evaluate(play(MONDAY, ["x"]), { carryXP: 1000 });

    expect(snapshot.xp).toMatchObject({ total: 1025, level: 6 });
    expect(snapshot.today?.xp).toBe(25);
  });

  it("counts a held medal once, whether or not the history can prove it", () => {
    const held = new Map([["half_century", new Date("2025-01-01T00:00:00Z")]]);
    const { snapshot, earned } = evaluate(play(MONDAY, ["x"]), { held });

    expect(earned).toEqual([]);
    expect(snapshot.xp.total).toBe(25 + 50);
  });
});

describe("medals", () => {
  it("dates a medal by the puzzle that earned it, not by when it was counted", () => {
    const result = evaluate(play(MONDAY, repeat("2", 12)));

    expect(result.earned.find((medal) => medal.id === "getting_started")).toEqual({
      id: "getting_started",
      earnedAt: new Date("2026-03-06T18:00:00.000Z"),
      puzzleId: "puzzle-4",
    });
    expect(ids(result)).toContain("puzzle_apprentice");
    expect(ids(result)).not.toContain("puzzle_solver");
  });

  it("does not award a medal the player already holds", () => {
    const held = new Map([["first_steps", new Date("2026-01-01T00:00:00Z")]]);

    expect(ids(evaluate(play(MONDAY, ["2"]), { held }))).not.toContain("first_steps");
  });

  it("lets days off pass but breaks a first-guess run on any other result", () => {
    expect(ids(evaluate(play(MONDAY, ["1", "-", "1", "-", "1"])))).toContain("perfect_streak_3");
    expect(ids(evaluate(play(MONDAY, ["1", "1", "2", "1"])))).not.toContain("perfect_streak_3");
    expect(ids(evaluate(play(MONDAY, ["1", "1", "x", "1"])))).not.toContain("perfect_streak_3");
  });

  it("breaks a no-hint run on a hint or a miss and skips rows with no hint record", () => {
    const run = play(MONDAY, ["2", "2", "2", "2", "2", "2"]);
    expect(ids(evaluate(run.slice(0, 5)))).toContain("no_hints_streak_5");
    expect(ids(evaluate(play(MONDAY, ["2", "2", "2h", "2", "2", "2"])))).not.toContain(
      "no_hints_streak_5"
    );

    const unknown = run.map((entry, index) =>
      index === 2 ? { ...entry, hintCount: null } : entry
    );
    expect(ids(evaluate(unknown.slice(0, 5)))).not.toContain("no_hints_streak_5");
    expect(ids(evaluate(unknown))).toContain("no_hints_streak_5");
  });

  it("measures solve rate over the last fifty puzzles, not a lifetime", () => {
    const slowStart = [...repeat("x", 40), ...repeat("2", 35)];

    expect(ids(evaluate(play(MONDAY, slowStart.slice(0, -1))))).not.toContain("win_rate_70");
    expect(ids(evaluate(play(MONDAY, slowStart)))).toContain("win_rate_70");
  });

  it("unlocks a solve rate as soon as its count is reached, so a full bar is never locked", () => {
    const rate = (count: number) => {
      const result = evaluate(play(MONDAY, repeat("2", count)));
      const ladder = result.snapshot.ladders.find((item) => item.id === "solve-rate")!;
      return { value: ladder.value, unlocked: ids(result).includes("win_rate_70") };
    };

    expect(rate(34)).toEqual({ value: 34, unlocked: false });
    // The bar moves on to 80 of 100, which these 35 already count towards.
    expect(rate(35)).toEqual({ value: 35, unlocked: true });
  });

  it("counts each solve rate over its own number of puzzles", () => {
    const { snapshot } = evaluate(play(MONDAY, [...repeat("2", 70), ...repeat("x", 50)]));
    const ladder = snapshot.ladders.find((item) => item.id === "solve-rate")!;
    const values = Object.fromEntries(ladder.medals.map(({ id, value }) => [id, value]));

    // 80 of the last 100 and 180 of the last 200, after 120 puzzles.
    expect(values).toMatchObject({ win_rate_80: 50, win_rate_90: 70 });
    expect(ladder.value).toBe(50);
  });

  it("ends a run at a puzzle that was left part way, so quitting can't protect one", () => {
    const days = ["1", "1", "-", "1", "1", "1"];
    const left = [dateAfter(MONDAY, 2)];
    const dayOff = ids(evaluate(play(MONDAY, days)));
    const quit = ids(evaluate(play(MONDAY, days), { unfinished: left }));

    for (const id of ["solve_run_5", "first_guess_run_5", "no_hints_streak_5", "same_again"]) {
      expect(dayOff).toContain(id);
      expect(quit).not.toContain(id);
    }
    // The medals that only count solves don't mind.
    expect(quit).toEqual(expect.arrayContaining(["getting_started", "pure_skill_5"]));
  });

  it("counts a puzzle that was left part way against the solve rate", () => {
    const rate = (unfinished: string[]) =>
      evaluate(play(MONDAY, repeat("2", 50)), {
        unfinished,
        asOfPuzzleDate: dateAfter(MONDAY, 52),
      })
        .snapshot.ladders.find(({ id }) => id === "solve-rate")!
        .medals.find(({ id }) => id === "win_rate_70")!.value;

    expect(rate([])).toBe(50);
    expect(rate([dateAfter(MONDAY, 50)])).toBe(49);
    expect(rate([dateAfter(MONDAY, 50), dateAfter(MONDAY, 51)])).toBe(48);
  });

  it("leaves a run alone while today's puzzle is open, and once an old one is finished", () => {
    const run = (overrides: Partial<EngineInput>) =>
      evaluate(play(MONDAY, repeat("2", 4)), overrides).snapshot.ladders.find(
        ({ id }) => id === "solve-run"
      )!.value;
    const today = dateAfter(MONDAY, 4);

    expect(run({ unfinished: [today], asOfPuzzleDate: today })).toBe(4);
    expect(run({ unfinished: [dateAfter(MONDAY, 2)] })).toBe(4);
    // Tomorrow it is a puzzle that was left.
    expect(run({ unfinished: [today], asOfPuzzleDate: dateAfter(MONDAY, 5) })).toBe(0);
  });

  it("rewards the next solve after a miss", () => {
    expect(ids(evaluate(play(MONDAY, ["x", "2"])))).toContain("bounce_back_1");
    expect(ids(evaluate(play(MONDAY, ["2", "2"])))).not.toContain("bounce_back_1");
  });

  it("separates a third-guess save from a solve after the scored guesses", () => {
    const save = ids(evaluate(play(MONDAY, ["3"])));
    const late = ids(evaluate(play(MONDAY, ["5"])));

    expect(save).toContain("comeback_king");
    expect(save).not.toContain("late_solve_1");
    expect(late).toContain("late_solve_1");
    expect(late).not.toContain("comeback_king");
  });

  it("takes streak medals from the protected streak, not from raw rows", () => {
    const entries = play(MONDAY, repeat("2", 3));

    expect(ids(evaluate(entries, { bestStreak: 7, currentStreak: 7 }))).toEqual(
      expect.arrayContaining(["three_day_streak", "week_streak"])
    );
    expect(ids(evaluate(entries, { bestStreak: 2, currentStreak: 2 }))).not.toContain(
      "three_day_streak"
    );
  });

  it("dates a streak medal by the day it was reached, however late it is noticed", () => {
    const entries = play(MONDAY, ["2", "2", "x", ...repeat("2", 8)]);
    const { earned } = evaluate(entries, { currentStreak: 10, bestStreak: 10 });
    const dated = (id: string) => earned.find((medal) => medal.id === id)?.earnedAt;

    // The miss held the streak without adding to it, so the third day was the fourth puzzle.
    expect(dated("three_day_streak")).toEqual(entries[3]!.completedAt);
    expect(dated("week_streak")).toEqual(entries[7]!.completedAt);
  });

  it("dates an old best streak before the current one began", () => {
    const entries = play(MONDAY, [...repeat("2", 7), "-", "-", "-", "2", "2"]);
    const { earned } = evaluate(entries, { currentStreak: 2, bestStreak: 7 });

    expect(earned.find((medal) => medal.id === "week_streak")?.earnedAt).toEqual(
      entries[6]!.completedAt
    );
  });
});

describe("nearly impossible medals", () => {
  it("wants seven first-guess, no-hint days in one Monday to Sunday week", () => {
    expect(ids(evaluate(play(MONDAY, repeat("1", 7))))).toContain("perfect_seven");
    // The same seven days, starting on a Tuesday.
    expect(ids(evaluate(play("2026-03-03", repeat("1", 7))))).not.toContain("perfect_seven");
    expect(ids(evaluate(play(MONDAY, [...repeat("1", 6), "1h"])))).not.toContain("perfect_seven");
  });

  const feat = (id: string, days: Day[], overrides: Partial<EngineInput> = {}) =>
    evaluate(play(MONDAY, days), overrides).snapshot.impossible.find((medal) => medal.id === id)!;

  it("lets three days of any kind go by in The Clean Thirty", () => {
    const slips = [...repeat("1", 9), "x", ...repeat("1", 5), "-", ...repeat("1", 5), "2"];
    const left = { unfinished: [dateAfter(MONDAY, 15)] };

    expect(ids(evaluate(play(MONDAY, repeat("1", 30))))).toContain("clean_thirty");
    expect(ids(evaluate(play(MONDAY, repeat("1", 29))))).not.toContain("clean_thirty");
    expect(ids(evaluate(play(MONDAY, [...slips, ...repeat("1", 8)])))).toContain("clean_thirty");
    // A puzzle that was left costs the same as a day off.
    expect(ids(evaluate(play(MONDAY, [...slips, ...repeat("1", 8)]), left))).toContain(
      "clean_thirty"
    );
    expect(
      ids(evaluate(play(MONDAY, [...slips, "1", "1h", "x", ...repeat("1", 5)])))
    ).not.toContain("clean_thirty");
  });

  it("drops only the oldest days when a fourth one goes by", () => {
    const slips = [...repeat("1", 9), "x", ...repeat("1", 5), "-", ...repeat("1", 5), "2"];

    expect(feat("clean_thirty", [...slips, "1"])).toMatchObject({ value: 23, best: 23 });
    // The count now starts the day after the first slip.
    expect(feat("clean_thirty", [...slips, "1", "x"])).toMatchObject({ value: 13, best: 23 });
    expect(feat("clean_thirty", [...slips, "1", "x", "1"])).toMatchObject({ value: 15, best: 23 });
  });

  it("says how many spare days are left, and counts days off since the last puzzle", () => {
    const run = (daysOff: number) =>
      feat("clean_thirty", repeat("1", 5), { asOfPuzzleDate: dateAfter(MONDAY, 5 + daysOff) });

    // Today's puzzle is still open, so today isn't lost yet.
    expect(run(0)).toMatchObject({
      value: 5,
      detail: "Solve on your first guess for 30 days. You have 3 spare days for anything else.",
    });
    expect(run(1).detail).toMatch(/ You have 2 spare days left\.$/);
    expect(run(2).detail).toMatch(/ You have 1 spare day left\.$/);
    expect(run(3)).toMatchObject({
      value: 5,
      detail: "Solve on your first guess for 30 days. You have no spare days left.",
    });
    expect(run(4)).toMatchObject({ value: 0, best: 5, detail: run(0).detail });
  });

  it("lets ten of a hundred days go by in The Unaided Hundred", () => {
    const hundred = (daysOff: number) => [
      ...repeat("3", 50),
      ...repeat("-", daysOff),
      ...repeat("3", 50 - daysOff),
    ];

    expect(ids(evaluate(play(MONDAY, hundred(10))))).toContain("unaided_hundred");
    expect(ids(evaluate(play(MONDAY, hundred(11))))).not.toContain("unaided_hundred");
    expect(feat("unaided_hundred", ["3", "3h", "4", "2"]).detail).toMatch(/ 8 spare days left\.$/);
  });

  it("collects whole weeks for The Long Game, however far apart they are", () => {
    const week = [...repeat("3", 7), ...repeat("-", 7)];
    const weeks = (count: number) => Array.from({ length: count }, () => week).flat();

    expect(ids(evaluate(play(MONDAY, weeks(26))))).toContain("long_game");
    expect(feat("long_game", weeks(25))).toMatchObject({ value: 25, earnedAt: null });
    for (const day of ["3h", "4", "x", "-"]) {
      expect(feat("long_game", [...repeat("3", 6), day, "3"]).value).toBe(0);
    }
  });

  it("wants every day of a calendar month, solved in three without hints", () => {
    expect(ids(evaluate(play("2026-02-01", repeat("3", 28))))).toContain("flawless_month");
    expect(ids(evaluate(play("2026-02-02", repeat("3", 28))))).not.toContain("flawless_month");
    expect(ids(evaluate(play("2026-02-01", [...repeat("3", 27), "4"])))).not.toContain(
      "flawless_month"
    );
  });

  it("adds a mark and no XP", () => {
    const { snapshot } = evaluate(play("2026-02-01", repeat("3", 28)));
    const medal = snapshot.impossible.find((item) => item.id === "flawless_month");

    expect(medal).toMatchObject({ xp: 0, earnedAt: "2026-02-28T18:00:00.000Z" });
    expect(snapshot.marks).toBe(1);
  });

  it("stays outside the main count", () => {
    const before = evaluate(play("2026-02-01", repeat("3", 27))).snapshot.counts;
    const after = evaluate(play("2026-02-01", repeat("3", 28))).snapshot.counts;

    expect(after.earned - before.earned).toBe(0);
    expect(after.total).toBe(before.total);
  });
});

describe("hidden medals", () => {
  it("keeps the name and rule of an unfound medal out of the payload", () => {
    const { snapshot } = evaluate(play(MONDAY, ["2"]));
    const payload = JSON.stringify(snapshot);

    expect(snapshot.hidden.medals).toEqual([]);
    expect(snapshot.hidden.riddles).toHaveLength(snapshot.hidden.total);
    expect(payload).not.toContain("Countdown");
    expect(payload).not.toContain("christmas_solver");
  });

  it("finds a three, two, one", () => {
    const result = evaluate(play(MONDAY, ["3", "2", "1"]));

    expect(ids(result)).toContain("countdown");
    const { medals, riddles, total } = result.snapshot.hidden;
    expect(medals[0]).toMatchObject({ name: "Countdown", tier: "hidden", xp: 50 });
    expect(riddles).toHaveLength(total - medals.length);
    expect(riddles).not.toContain("Three, two…");
  });

  it("uses the puzzle's own date for a holiday", () => {
    expect(ids(evaluate(play("2026-12-25", ["2"])))).toContain("christmas_solver");
    expect(ids(evaluate(play("2026-12-25", ["x"])))).not.toContain("christmas_solver");
  });

  it("keeps a hundred-day streak a surprise, with no bar that could empty", () => {
    const entries = play(MONDAY, repeat("2", 100));
    const at = (streak: number) =>
      evaluate(entries, { currentStreak: streak, bestStreak: streak, seenAt: null });

    expect(JSON.stringify(at(99).snapshot)).not.toContain("Hundred Days");
    expect(at(100).earned).toContainEqual({
      id: "hundred_days",
      earnedAt: entries.at(-1)!.completedAt,
      puzzleId: "puzzle-99",
    });
    expect(at(100).snapshot.hidden.medals.map(({ name }) => name)).toContain("Hundred Days");
  });

  it("stays outside the main count", () => {
    const { counts, hidden } = evaluate(play("2026-12-25", ["2"])).snapshot;

    expect(hidden.medals).toHaveLength(1);
    expect(counts).toEqual({ earned: 1, total: LADDER_MEDALS });
  });
});

describe("what is new since the player last looked", () => {
  const entries = play(MONDAY, ["1", "1", "1"]);

  it("announces only what happened after the last look", () => {
    const { snapshot } = evaluate(entries, { seenAt: entries[1]!.completedAt });

    expect(snapshot.fresh.medals.map((medal) => medal.id)).toEqual(["perfect_streak_3"]);
    // 350 XP before; then a 150 solve, the 50 weekly bonus and a silver medal make 600.
    expect(snapshot.fresh.levels).toEqual({ from: 3, to: 4 });
    expect(snapshot.fresh.rank?.name).toBe("Pattern finder");
  });

  it("goes quiet once everything has been seen", () => {
    const { snapshot } = evaluate(entries, { seenAt: entries[2]!.completedAt });

    expect(snapshot.fresh).toEqual({ medals: [], levels: null, rank: null, hero: null });
  });

  it("credits an existing history in one line instead of celebrating it", () => {
    const { snapshot } = evaluate(entries, { seenAt: null, asOfPuzzleDate: "2026-03-05" });

    expect(snapshot.fresh).toEqual({ medals: [], levels: null, rank: null, hero: null });
    expect(snapshot.welcome).toEqual({ medals: snapshot.counts.earned });
  });

  it("still celebrates today's puzzle for a player who has never looked", () => {
    // The old award service stored its medals a moment after the puzzle was finished.
    const held = new Map([["first_steps", new Date(Number(entries[1]!.completedAt) + 900)]]);
    const { snapshot } = evaluate(entries, { seenAt: null, held });

    expect(snapshot.fresh.medals.map((medal) => medal.id)).toEqual(["perfect_streak_3"]);
    expect(snapshot.fresh.levels).toEqual({ from: 3, to: 4 });
    expect(snapshot.welcome).toEqual({ medals: snapshot.counts.earned - 1 });
  });

  it("does not replay a repaired old row", () => {
    const { snapshot } = evaluate(entries, { seenAt: new Date("2026-04-01T00:00:00Z") });

    expect(snapshot.fresh.medals).toEqual([]);
  });

  it("puts the rarest unlock first and offers it as the full-screen moment", () => {
    const month = play("2026-02-01", repeat("3", 28));
    const { snapshot } = evaluate(month, { seenAt: month.at(-2)!.completedAt });

    expect(snapshot.fresh.medals[0]?.id).toBe("flawless_month");
    expect(snapshot.fresh.hero).toEqual({ kind: "medal", id: "flawless_month" });
  });

  it("offers a new rank as the moment on day one", () => {
    const { snapshot } = evaluate(play(MONDAY, ["1"]));

    expect(snapshot.fresh.rank?.name).toBe("Clue catcher");
    expect(snapshot.fresh.hero).toEqual({ kind: "rank" });
  });

  it("keeps an unopened full screen through one more puzzle, then leaves it as a row", () => {
    const days = play(MONDAY, [...repeat("1", 5), "x", "x"]);
    const newsAfter = (count: number) =>
      evaluate(days.slice(0, count), { seenAt: days[3]!.completedAt }).snapshot.fresh;
    const highFive = { kind: "medal", id: "first_guess_run_5" };

    expect(newsAfter(5).hero).toEqual(highFive);
    expect(newsAfter(6).hero).toEqual(highFive);
    expect(newsAfter(7).hero).toBeNull();
    expect(newsAfter(7).medals.map(({ id }) => id)).toContain("first_guess_run_5");
  });

  it("leaves an ordinary bronze medal as a row", () => {
    const week = play(MONDAY, ["2h", "3h", "2h", "2h", "3h"]);
    const { snapshot } = evaluate(week, { seenAt: week.at(-2)!.completedAt });

    expect(snapshot.fresh.medals.map((medal) => medal.id)).toContain("getting_started");
    expect(snapshot.fresh.hero).toBeNull();
  });
});

describe("goals", () => {
  it("shows the run now, the best run and what restarts it", () => {
    const { snapshot } = evaluate(play(MONDAY, ["1", "1", "1", "1", "2", "1"]));
    const ladder = snapshot.ladders.find((item) => item.id === "first-guess-run")!;

    expect(ladder).toMatchObject({ value: 1, best: 4 });
    expect(ladder.rule).toMatch(/again/i);
  });

  it("suggests the three closest goals and never one that needs a bad result", () => {
    const { snapshot } = evaluate(play(MONDAY, ["3", "3", "3", "3", "x", "2", "2"]));

    expect(snapshot.next).toHaveLength(3);
    expect(snapshot.next.every((goal) => goal.value < goal.target)).toBe(true);
    expect(snapshot.next.map((goal) => goal.id)).not.toEqual(
      expect.arrayContaining(["clutch_player"])
    );
    expect(snapshot.next.map((goal) => goal.id)).not.toEqual(
      expect.arrayContaining(["bounce_back_5"])
    );
  });

  it("goes by the player's own form, not by the smallest number left", () => {
    // Three first guesses in a row is only three puzzles away, but not for this player.
    const { snapshot } = evaluate(
      play(
        MONDAY,
        Array.from({ length: 40 }, (_, i) => (i % 2 ? "2" : "3"))
      )
    );

    expect(snapshot.next.map((goal) => goal.id)).not.toContain("perfect_streak_3");
    expect(snapshot.next.map((goal) => goal.id)).toContain("half_century");
  });

  it("has no receipt for today until today's puzzle is finished", () => {
    const { snapshot } = evaluate(play(MONDAY, ["2"]), { asOfPuzzleDate: "2026-03-03" });

    expect(snapshot.today).toBeNull();
    expect(snapshot.xp.total).toBe(150);
  });

  it("lets a run of days lapse when a day goes by without a puzzle", () => {
    const run = (asOfPuzzleDate: string) =>
      evaluate(play(MONDAY, ["1", "1"]), { asOfPuzzleDate }).snapshot.impossible.find(
        (medal) => medal.id === "perfect_seven"
      );

    expect(run("2026-03-04")).toMatchObject({ value: 2, best: 2 });
    expect(run("2026-03-05")).toMatchObject({ value: 0, best: 2 });
  });

  it("finishes the full set only with every ladder medal", () => {
    const every = evaluate([]).snapshot.ladders.flatMap(({ medals }) => medals.map(({ id }) => id));
    const heldAll = new Map(every.map((id, day) => [id, new Date(Date.UTC(2026, 0, day + 1))]));
    const allButOne = new Map([...heldAll].slice(1));

    expect(evaluate([], { held: heldAll }).earned).toEqual([
      { id: "full_set", earnedAt: new Date(Date.UTC(2026, 0, every.length)) },
    ]);
    expect(evaluate([], { held: allButOne }).earned).toEqual([]);
  });

  it("reads as an empty shelf, not an error, before the first puzzle", () => {
    const { snapshot, earned } = evaluate([]);

    expect(earned).toEqual([]);
    expect(snapshot.today).toBeNull();
    expect(snapshot.xp).toEqual({ total: 0, level: 1, intoLevel: 0, forLevel: 100 });
    expect(snapshot.welcome).toBeNull();
    expect(snapshot.next).toHaveLength(3);
  });

  it("lists medals from the old catalogue only for players who hold them", () => {
    const held = new Map([["speed_solver", new Date("2025-06-01T00:00:00Z")]]);

    expect(evaluate([], { held }).snapshot.retired).toEqual([
      { id: "speed_solver", name: "Speed Solver", earnedAt: "2025-06-01T00:00:00.000Z" },
    ]);
    expect(evaluate([]).snapshot.retired).toEqual([]);
  });
});
