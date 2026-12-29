import { addCalendarDays } from "@/lib/game/daily-lock";
import { reminderPace } from "../pace";

const today = "2026-12-29";
const ago = (days: number) => addCalendarDays(today, -days);

it("reminds daily for a week, then weekly, then once more, then not at all", () => {
  const paces = Array.from({ length: 400 }, (_, days) => [days, reminderPace(today, [ago(days)])]);
  expect(paces.filter(([, pace]) => pace)).toEqual([
    ...[0, 1, 2, 3, 4, 5, 6].map((days) => [days, "daily"]),
    ...[7, 14, 21, 28, 35, 42, 49].map((days) => [days, "weekly"]),
    [56, "last"],
  ]);
});

it("starts over when they play or change the reminder", () => {
  expect(reminderPace(today, [ago(300)])).toBeNull();
  expect(reminderPace(today, [ago(300), ago(1)])).toBe("daily");
  expect(reminderPace(today, [ago(1), ago(300)])).toBe("daily");
});

it("stays daily when nothing is known, or the player's day is already ahead", () => {
  expect(reminderPace(today, [])).toBe("daily");
  expect(reminderPace(today, [addCalendarDays(today, 1)])).toBe("daily");
});
