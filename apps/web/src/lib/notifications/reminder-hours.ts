export const reminderHours = [9, 13, 19] as const;
export type ReminderHour = (typeof reminderHours)[number];
