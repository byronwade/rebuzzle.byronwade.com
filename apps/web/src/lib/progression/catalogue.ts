/**
 * Every medal a player can earn from the daily puzzle. Server only: hidden
 * medals must not reach a client before they are found.
 *
 * An id is permanent, because it is what a player's unlock is stored under.
 * Ids without a ladder prefix come from the first catalogue and keep their holders.
 */

import type { Tier } from "./types";

/** Nearly impossible medals give a mark, not XP, so nobody needs one to rank up. */
export const TIER_XP: Record<Tier, number> = {
  bronze: 25,
  silver: 50,
  gold: 100,
  diamond: 250,
  hidden: 50,
  impossible: 0,
};

/**
 * How often a ladder moves, used to suggest the closest goals.
 * Ladders without a pace only move after a slip, so they are never suggested.
 */
export type Pace = "solved" | "scored" | "first" | "unaided" | "daily" | "weekly" | "fullWeek";

interface MedalDefinition {
  id: string;
  name: string;
  tier: Tier;
  target: number;
}

export interface LadderMedal extends MedalDefinition {
  /** Only the player's last `window` puzzles count. */
  window?: number;
}

export interface LadderDefinition {
  id: string;
  group: string;
  name: string;
  rule: string;
  /** A run goes back to zero, so it also has a best. */
  run?: true;
  pace?: Pace;
  goal: (medal: LadderMedal) => string;
  proof: (medal: LadderMedal) => string;
  medals: readonly LadderMedal[];
}

/**
 * No medal here loses more than about a month of progress to one slip. A longer
 * run is mostly luck: someone who solves nine puzzles in ten would wait a
 * thousand years, on average, for a hundred in a row. The hardest goals ask for
 * a rate, a total, or a run with spare days instead.
 */
const ladders = [
  {
    id: "solves",
    group: "Solving",
    name: "Puzzles solved",
    rule: "Every daily puzzle you solve counts, however many guesses it takes.",
    pace: "solved",
    goal: ({ target }) =>
      target === 1 ? "Solve a daily puzzle." : `Solve ${target} daily puzzles.`,
    proof: ({ target }) =>
      target === 1 ? "You solved your first daily puzzle." : `You solved ${target} daily puzzles.`,
    medals: [
      { id: "first_steps", name: "First Steps", tier: "bronze", target: 1 },
      { id: "getting_started", name: "Getting Started", tier: "bronze", target: 5 },
      { id: "puzzle_apprentice", name: "Puzzle Apprentice", tier: "bronze", target: 10 },
      { id: "puzzle_solver", name: "Puzzle Solver", tier: "silver", target: 25 },
      { id: "half_century", name: "Half Century", tier: "silver", target: 50 },
      { id: "century_club", name: "Century Club", tier: "gold", target: 100 },
      { id: "puzzle_enthusiast", name: "Puzzle Enthusiast", tier: "gold", target: 200 },
      { id: "solves_365", name: "A Year of Answers", tier: "diamond", target: 365 },
      { id: "puzzle_master", name: "Puzzle Master", tier: "diamond", target: 500 },
    ],
  },
  {
    id: "solve-run",
    group: "Solving",
    name: "Solved in a row",
    rule: "Each within three guesses. A miss, a later solve or an unfinished puzzle starts the run again. Days off don’t.",
    run: true,
    pace: "scored",
    goal: ({ target }) => `Solve ${target} puzzles in a row, each within three guesses.`,
    proof: ({ target }) => `You solved ${target} puzzles in a row, each within three guesses.`,
    medals: [
      { id: "solve_run_5", name: "On a Roll", tier: "bronze", target: 5 },
      { id: "solve_run_10", name: "Double Figures", tier: "silver", target: 10 },
      { id: "solve_run_25", name: "Locked In", tier: "gold", target: 25 },
    ],
  },
  {
    id: "solve-rate",
    group: "Solving",
    name: "Solve rate",
    rule: "Only your most recent puzzles count, so a slow start never holds you back.",
    pace: "scored",
    goal: ({ target, window }) =>
      `Solve ${target} of your last ${window} puzzles within three guesses.`,
    proof: ({ target, window }) =>
      `You solved ${target} of ${window} puzzles within three guesses.`,
    medals: [
      { id: "win_rate_70", name: "Consistent Winner", tier: "silver", target: 35, window: 50 },
      { id: "win_rate_80", name: "Dominant Force", tier: "gold", target: 80, window: 100 },
      { id: "solve_rate_95", name: "Razor Sharp", tier: "diamond", target: 95, window: 100 },
      { id: "win_rate_90", name: "Near Perfect Record", tier: "diamond", target: 180, window: 200 },
    ],
  },
  {
    id: "first-guess",
    group: "First guess",
    name: "First-guess solves",
    rule: "Solve it before any wrong guess.",
    pace: "first",
    goal: ({ target }) =>
      target === 1
        ? "Solve a puzzle on your first guess."
        : `Solve ${target} puzzles on your first guess.`,
    proof: ({ target }) =>
      target === 1
        ? "You solved a puzzle on your first guess."
        : `You solved ${target} puzzles on your first guess.`,
    medals: [
      { id: "first_perfect", name: "Nailed It!", tier: "bronze", target: 1 },
      { id: "perfectionist_10", name: "Perfectionist", tier: "silver", target: 10 },
      { id: "perfectionist_50", name: "Flawless", tier: "gold", target: 50 },
      { id: "perfectionist_100", name: "Untouchable", tier: "diamond", target: 100 },
      { id: "first_guess_250", name: "Mind Reader", tier: "diamond", target: 250 },
    ],
  },
  {
    id: "first-guess-run",
    group: "First guess",
    name: "First guesses in a row",
    rule: "Any other result, or an unfinished puzzle, starts the run again. Days off don’t.",
    run: true,
    pace: "first",
    goal: ({ target }) => `Solve ${target} puzzles in a row on your first guess.`,
    proof: ({ target }) => `You solved ${target} puzzles in a row on your first guess.`,
    medals: [
      { id: "perfect_streak_3", name: "Triple Threat", tier: "silver", target: 3 },
      { id: "first_guess_run_5", name: "High Five", tier: "gold", target: 5 },
      { id: "perfect_streak_7", name: "Seven Straight", tier: "gold", target: 7 },
      { id: "first_guess_run_10", name: "Ten Out of Ten", tier: "diamond", target: 10 },
      { id: "perfect_streak_14", name: "Flawless Fortnight", tier: "diamond", target: 14 },
    ],
  },
  {
    id: "no-hints",
    group: "No hints",
    name: "Solved without hints",
    rule: "Solve it without opening a hint.",
    pace: "unaided",
    goal: ({ target }) => `Solve ${target} puzzles without a hint.`,
    proof: ({ target }) => `You solved ${target} puzzles without a hint.`,
    medals: [
      { id: "pure_skill_5", name: "Sharp Mind", tier: "bronze", target: 5 },
      { id: "pure_skill_25", name: "No Assistance Needed", tier: "silver", target: 25 },
      { id: "pure_skill_100", name: "Hint-Free Zone", tier: "gold", target: 100 },
      { id: "no_hints_250", name: "All My Own Work", tier: "diamond", target: 250 },
    ],
  },
  {
    id: "no-hint-run",
    group: "No hints",
    name: "In a row without hints",
    rule: "A hint, a miss or an unfinished puzzle starts the run again. Days off don’t.",
    run: true,
    pace: "unaided",
    goal: ({ target }) => `Solve ${target} puzzles in a row without a hint.`,
    proof: ({ target }) => `You solved ${target} puzzles in a row without a hint.`,
    medals: [
      { id: "no_hints_streak_5", name: "Hint-Free Streak", tier: "bronze", target: 5 },
      { id: "no_hints_streak_15", name: "Self-Reliant", tier: "silver", target: 15 },
      { id: "no_hints_streak_30", name: "Solo Master", tier: "gold", target: 30 },
    ],
  },
  {
    id: "streak",
    group: "Showing up",
    name: "Daily streak",
    rule: "Each day you solve adds one. A miss holds your streak, and one day off a week is covered. It keeps counting after the last medal.",
    run: true,
    pace: "daily",
    goal: ({ target }) => `Reach a ${target}-day streak.`,
    proof: ({ target }) => `You reached a ${target}-day streak.`,
    medals: [
      { id: "three_day_streak", name: "Three in a Row", tier: "bronze", target: 3 },
      { id: "week_streak", name: "One Full Week", tier: "bronze", target: 7 },
      { id: "two_week_streak", name: "Fortnight Fighter", tier: "silver", target: 14 },
      { id: "month_streak", name: "Month Master", tier: "gold", target: 30 },
    ],
  },
  {
    id: "weeks",
    group: "Showing up",
    name: "Weeks with three puzzles",
    rule: "Finish any three puzzles between Monday and Sunday. Weeks off don’t undo it.",
    pace: "weekly",
    goal: ({ target }) => `Finish three or more puzzles in ${target} different weeks.`,
    proof: ({ target }) => `You finished three or more puzzles in ${target} different weeks.`,
    medals: [
      { id: "weeks_4", name: "Regular", tier: "bronze", target: 4 },
      { id: "weeks_12", name: "Season Ticket", tier: "silver", target: 12 },
      { id: "weeks_26", name: "Half a Year In", tier: "gold", target: 26 },
      { id: "weeks_52", name: "Part of the Furniture", tier: "diamond", target: 52 },
    ],
  },
  {
    id: "full-weeks",
    group: "Showing up",
    name: "Full weeks",
    rule: "Finish all seven puzzles from Monday to Sunday.",
    pace: "fullWeek",
    goal: ({ target }) =>
      target === 1
        ? "Finish every puzzle from Monday to Sunday."
        : `Finish every puzzle in ${target} different weeks.`,
    proof: ({ target }) =>
      target === 1
        ? "You finished every puzzle from Monday to Sunday."
        : `You finished every puzzle in ${target} different weeks.`,
    medals: [
      { id: "full_weeks_1", name: "Seven for Seven", tier: "silver", target: 1 },
      { id: "full_weeks_4", name: "Clean Sweep", tier: "gold", target: 4 },
      { id: "full_weeks_12", name: "Clockwork", tier: "gold", target: 12 },
      { id: "full_weeks_26", name: "Creature of Habit", tier: "diamond", target: 26 },
    ],
  },
  {
    id: "third-guess",
    group: "Under pressure",
    name: "Third-guess saves",
    rule: "Solve it on your third and last scored guess.",
    goal: ({ target }) =>
      target === 1
        ? "Solve a puzzle on your third guess."
        : `Solve ${target} puzzles on your third guess.`,
    proof: ({ target }) =>
      target === 1
        ? "You solved a puzzle on your third guess."
        : `You solved ${target} puzzles on your third guess.`,
    medals: [
      { id: "comeback_king", name: "Close Call", tier: "bronze", target: 1 },
      { id: "clutch_player", name: "Clutch Player", tier: "bronze", target: 5 },
      { id: "clutch_master", name: "Clutch Master", tier: "silver", target: 25 },
    ],
  },
  {
    id: "bounce-back",
    group: "Under pressure",
    name: "Bounce backs",
    rule: "Solve the next puzzle after a miss.",
    goal: ({ target }) =>
      target === 1
        ? "Solve the next puzzle after a miss."
        : `Solve the next puzzle after a miss, ${target} times.`,
    proof: ({ target }) =>
      target === 1
        ? "You missed one, came back and solved the next."
        : `You solved the next puzzle after a miss, ${target} times.`,
    medals: [
      { id: "bounce_back_1", name: "Back on Track", tier: "bronze", target: 1 },
      { id: "bounce_back_5", name: "Short Memory", tier: "bronze", target: 5 },
      { id: "bounce_back_15", name: "Can’t Keep Me Down", tier: "silver", target: 15 },
    ],
  },
  {
    id: "late-solve",
    group: "Under pressure",
    name: "Kept going",
    rule: "Solve it after your three scored guesses are gone.",
    goal: ({ target }) =>
      target === 1
        ? "Keep guessing after the third and solve it."
        : `Keep guessing after the third and solve it, ${target} times.`,
    proof: ({ target }) =>
      target === 1
        ? "Three guesses weren’t enough, so you kept going and solved it."
        : `You kept going after the third guess and solved it, ${target} times.`,
    medals: [
      { id: "late_solve_1", name: "Didn’t Let Go", tier: "bronze", target: 1 },
      { id: "late_solve_10", name: "Saw It Through", tier: "silver", target: 10 },
    ],
  },
] as const satisfies readonly LadderDefinition[];

export type LadderId = (typeof ladders)[number]["id"];

export const LADDERS: readonly (LadderDefinition & { id: LadderId })[] = ladders;

/** What a hidden medal can look at when a puzzle is solved. */
export interface HiddenContext {
  /** MM-DD of the puzzle. */
  monthDay: string;
  /** 0 is Monday. */
  weekday: number;
  weekendSolves: number;
  /** Guess counts of the solves since the last miss, newest last. */
  guesses: readonly number[];
  /** Guess counts solved with this Monday to Sunday week. */
  weekGuesses: ReadonlySet<number>;
}

export interface HiddenDefinition {
  id: string;
  name: string;
  riddle: string;
  goal: string;
  proof: string;
  /** Found by a streak this long instead, which no single puzzle can show. */
  streak?: number;
  found: (context: HiddenContext) => boolean;
}

const endsWith = (guesses: readonly number[], pattern: number[]) =>
  guesses.length >= pattern.length &&
  pattern.every((guess, index) => guesses[guesses.length - pattern.length + index] === guess);

export const HIDDEN_MEDALS: readonly HiddenDefinition[] = [
  {
    id: "countdown",
    name: "Countdown",
    riddle: "Three, two…",
    goal: "Solve in three guesses, then two, then one.",
    proof: "You solved in three guesses, then two, then one.",
    found: ({ guesses }) => endsWith(guesses, [3, 2, 1]),
  },
  {
    id: "same_again",
    name: "Same Again",
    riddle: "Once is luck. Five times is a habit.",
    goal: "Solve five puzzles running in the same number of guesses.",
    proof: "You solved five puzzles running in the same number of guesses.",
    found: ({ guesses }) => guesses.length >= 5 && new Set(guesses.slice(-5)).size === 1,
  },
  {
    id: "full_house",
    name: "Full House",
    riddle: "One of each, before the week is out.",
    goal: "Solve on the first, second and third guess in one Monday to Sunday week.",
    proof: "You solved on the first, second and third guess in one week.",
    found: ({ weekGuesses }) => [1, 2, 3].every((guess) => weekGuesses.has(guess)),
  },
  {
    id: "palindrome",
    name: "Palindrome",
    riddle: "It reads the same from either end.",
    goal: "Solve five puzzles in 1, 2, 3, 2, 1 guesses, or in 3, 2, 1, 2, 3.",
    proof: "Your last five solves read the same forwards and backwards.",
    found: ({ guesses }) =>
      endsWith(guesses, [1, 2, 3, 2, 1]) || endsWith(guesses, [3, 2, 1, 2, 3]),
  },
  {
    id: "weekend_warrior",
    name: "Weekend Warrior",
    riddle: "Saturdays and Sundays add up.",
    goal: "Solve 20 weekend puzzles.",
    proof: "You solved 20 weekend puzzles.",
    found: ({ weekendSolves }) => weekendSolves >= 20,
  },
  {
    // A surprise, not a goal: a streak this long shouldn't come with a bar that can empty.
    id: "hundred_days",
    name: "Hundred Days",
    riddle: "Keep counting until you need a third digit.",
    goal: "Reach a 100-day streak.",
    proof: "You reached a 100-day streak.",
    streak: 100,
    found: () => false,
  },
  {
    id: "friday_13",
    name: "Lucky for Some",
    riddle: "An unlucky day, they say.",
    goal: "Solve on a Friday the 13th.",
    proof: "You solved on a Friday the 13th.",
    found: ({ monthDay, weekday }) => weekday === 4 && monthDay.endsWith("-13"),
  },
  {
    id: "new_year_solver",
    name: "New Year Solver",
    riddle: "A fresh start, and a fresh calendar.",
    goal: "Solve on New Year’s Day.",
    proof: "You solved on New Year’s Day.",
    found: ({ monthDay }) => monthDay === "01-01",
  },
  {
    id: "valentines_solver",
    name: "Puzzle Love",
    riddle: "A date with a puzzle.",
    goal: "Solve on Valentine’s Day.",
    proof: "You solved on Valentine’s Day.",
    found: ({ monthDay }) => monthDay === "02-14",
  },
  {
    id: "halloween_solver",
    name: "Spooky Solver",
    riddle: "Carve out a minute when the pumpkins are lit.",
    goal: "Solve on Halloween.",
    proof: "You solved on Halloween.",
    found: ({ monthDay }) => monthDay === "10-31",
  },
  {
    id: "christmas_solver",
    name: "Holiday Spirit",
    riddle: "Something else to unwrap.",
    goal: "Solve on Christmas Day.",
    proof: "You solved on Christmas Day.",
    found: ({ monthDay }) => monthDay === "12-25",
  },
];

export interface ImpossibleDefinition extends MedalDefinition {
  goal: string;
  proof: string;
  /** Calendar days inside the target that can go by without counting. */
  spares?: number;
}

/**
 * Real rules with real odds. They sit outside the main count, and none needs luck
 * or other people. Once players can earn them, a rule never changes.
 */
const impossible = [
  {
    id: "perfect_seven",
    name: "The Perfect Seven",
    tier: "impossible",
    target: 7,
    goal: "Solve every puzzle from Monday to Sunday on your first guess, without a hint.",
    proof: "You solved a whole week on your first guess, without a hint.",
  },
  {
    id: "clean_thirty",
    name: "The Clean Thirty",
    tier: "impossible",
    target: 30,
    spares: 3,
    goal: "Solve on your first guess for 30 days.",
    proof: "You solved on your first guess for 30 days, with no more than 3 spare days.",
  },
  {
    id: "flawless_month",
    name: "Flawless Month",
    tier: "impossible",
    target: 31,
    goal: "Solve every puzzle in a calendar month within three guesses, without a hint.",
    proof: "You solved a whole month within three guesses, without a hint.",
  },
  {
    id: "unaided_hundred",
    name: "The Unaided Hundred",
    tier: "impossible",
    target: 100,
    spares: 10,
    goal: "Solve within three guesses, without a hint, for 100 days.",
    proof:
      "You solved within three guesses, without a hint, for 100 days, with no more than 10 spare days.",
  },
  {
    id: "long_game",
    name: "The Long Game",
    tier: "impossible",
    target: 26,
    goal: "Solve a whole week, Monday to Sunday, within three guesses and without a hint. Do it in 26 different weeks.",
    proof: "You solved 26 whole weeks within three guesses, without a hint.",
  },
  {
    id: "puzzle_legend",
    name: "Puzzle Legend",
    tier: "impossible",
    target: 1000,
    goal: "Solve 1,000 daily puzzles.",
    proof: "You solved 1,000 daily puzzles.",
  },
  {
    id: "full_set",
    name: "The Full Set",
    tier: "impossible",
    target: LADDERS.reduce((sum, ladder) => sum + ladder.medals.length, 0),
    goal: "Earn every medal on every ladder.",
    proof: "You earned every medal on every ladder.",
  },
] as const satisfies readonly ImpossibleDefinition[];

export type ImpossibleId = (typeof impossible)[number]["id"];

export const IMPOSSIBLE_MEDALS: readonly (ImpossibleDefinition & { id: ImpossibleId })[] =
  impossible;
