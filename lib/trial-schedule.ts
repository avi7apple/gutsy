const DAY_MS = 86_400_000;

/**
 * notificationService.scheduleTrialEndReminders fires its first reminder with
 * a third of the trial left. Keep the two in step: every date the paywall shows
 * comes from here.
 */
export const FIRST_REMINDER_FRACTION = 0.33;

export type TrialSchedule = {
  /** When the App Store charges: trial length after the purchase. */
  chargeAt: Date;
  /** When the first trial reminder fires (if notifications are on). */
  reminderAt: Date;
  /** Calendar day of the trial the reminder lands on; today is day 1. */
  reminderDay: number;
  /** How much trial is left when it fires, as the notification words it. */
  reminderLeadDays: number;
};

export function getTrialSchedule(trialDays: number, now: Date = new Date()): TrialSchedule {
  const chargeAt = new Date(now.getTime() + trialDays * DAY_MS);
  const reminderAt = new Date(chargeAt.getTime() - trialDays * DAY_MS * FIRST_REMINDER_FRACTION);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  return {
    chargeAt,
    reminderAt,
    reminderDay: Math.floor((reminderAt.getTime() - startOfToday.getTime()) / DAY_MS) + 1,
    reminderLeadDays: Math.max(1, Math.round(trialDays * FIRST_REMINDER_FRACTION)),
  };
}

/** "Nov 11" */
export function shortDate(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
