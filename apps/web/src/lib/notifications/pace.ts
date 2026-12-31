import { calendarDaysBetween } from "@/lib/game/retention-stats";

const WEEK = 7;
const LAST_DAY = 8 * WEEK;

/** Today's reminder is one of many, the only one this week, or the last one. */
export type ReminderPace = "daily" | "weekly" | "last";

/**
 * Someone who stops coming gets a week of daily reminders, then one a week, then
 * none until they play again. Mail nobody opens ends up reported as spam, and
 * Chrome takes the permission away from sites that keep notifying people who
 * don't visit.
 *
 * `seen` holds the days that show they want this: the last daily they finished
 * and the day they set the reminder up. Returns null on a day to stay quiet.
 */
export function reminderPace(today: string, seen: string[]): ReminderPace | null {
  if (seen.length === 0) return "daily";
  const away = Math.min(...seen.map((day) => calendarDaysBetween(day, today)));
  if (away < WEEK) return "daily";
  if (away > LAST_DAY || away % WEEK !== 0) return null;
  return away === LAST_DAY ? "last" : "weekly";
}
