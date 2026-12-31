/** Each address gets one scheduled email a day at most, so these are alternatives. */
export const emailChoices = {
  daily: {
    title: "Today’s puzzle",
    hourUtc: 16,
    note: "Only on days you haven’t played yet.",
  },
  recap: {
    title: "Yesterday’s solution",
    hourUtc: 8,
    note: "Eve explains how a past puzzle works.",
  },
  streak: {
    title: "Streak reminder",
    hourUtc: 20,
    note: "Only when a streak of three days or more is waiting.",
  },
} as const;

export type EmailChoice = keyof typeof emailChoices;

export function isEmailChoice(value: unknown): value is EmailChoice {
  return typeof value === "string" && Object.hasOwn(emailChoices, value);
}

/** Subscriptions made before the choice existed were offered the daily puzzle. */
export function savedEmailChoice(value: unknown): EmailChoice {
  return isEmailChoice(value) ? value : "daily";
}

/** Send time on the reader's own clock, such as "11:00 AM". */
export function emailSendTime(choice: EmailChoice, now = new Date(), timeZone?: string): string {
  const sendAt = new Date(now);
  sendAt.setUTCHours(emailChoices[choice].hourUtc, 0, 0, 0);
  return new Intl.DateTimeFormat(undefined, { timeStyle: "short", timeZone }).format(sendAt);
}
