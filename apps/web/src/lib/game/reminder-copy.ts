/**
 * Reminder wording shared by the header inbox and its email dialog.
 * Send times live with the choices in `lib/notifications/email-preference.ts`.
 */

export const PUZZLE_PUBLISH_COPY = "your local midnight";

export function newPuzzleBlurb(): string {
  return `A new puzzle arrives at ${PUZZLE_PUBLISH_COPY}.`;
}

export function dailyReminderDialogBlurb(sendTime: string): string {
  return `One email a day at most, around ${sendTime}. Unsubscribe from any email.`;
}
