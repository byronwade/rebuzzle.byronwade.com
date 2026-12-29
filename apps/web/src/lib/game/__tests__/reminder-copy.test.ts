import { emailChoices, emailSendTime } from "@/lib/notifications/email-preference";
import { CRON_ROUTES } from "@/server/scheduled";
import { dailyReminderDialogBlurb, newPuzzleBlurb } from "../reminder-copy";

// Intl puts a narrow no-break space before AM and PM.
const plain = (text: string) => text.replace(/\s/g, " ");

describe("reminder copy", () => {
  it("promises one email a day at the time that is shown", () => {
    expect(dailyReminderDialogBlurb("11:00 AM")).toBe(
      "One email a day at most, around 11:00 AM. Unsubscribe from any email."
    );
    expect(newPuzzleBlurb()).toMatch(/local midnight/);
  });

  it("shows each send time on the reader's clock, including half-hour zones", () => {
    const winter = new Date("2026-01-15T03:00:00Z");
    const summer = new Date("2026-07-15T03:00:00Z");
    expect(plain(emailSendTime("daily", winter, "America/New_York"))).toBe("11:00 AM");
    expect(plain(emailSendTime("daily", summer, "America/New_York"))).toBe("12:00 PM");
    expect(plain(emailSendTime("daily", winter, "Asia/Kolkata"))).toBe("9:30 PM");
  });

  it("matches the hours the jobs really run", () => {
    const hourOf = (path: string) =>
      Object.keys(CRON_ROUTES).find((cron) => CRON_ROUTES[cron]?.includes(path));
    expect(hourOf("/api/cron/send-blog-emails")).toBe(`0 ${emailChoices.recap.hourUtc} * * *`);
    expect(hourOf("/api/cron/streak-reminder")).toBe(`0 ${emailChoices.streak.hourUtc} * * *`);
  });
});
