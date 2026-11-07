import { NOTIFICATION_TEMPLATES } from "@/types/notifications";
import { NotificationSettings } from "@/types/profile";
import {
  getNotificationPermissionStatus,
  requestNotificationPermissions,
} from "@/lib/notification-permissions";
import { wasTrialReminderDeclined } from "@/lib/onboarding-storage";
import * as Notifications from "expo-notifications";

// Configure notification handler
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export class NotificationService {
  private static instance: NotificationService;

  static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  async scheduleDailyScanReminders(
    enabled: boolean,
    times?: Array<{ hour: number; minute: number }>
  ): Promise<void> {
    try {
      // Cancel existing daily reminders
      await this.cancelNotificationsByTag('daily-reminder');

      if (!enabled) return;

      // Use provided times or fall back to defaults
      const scheduleTimes = times || [
        { hour: 8, minute: 0 },  // Breakfast
        { hour: 13, minute: 0 }, // Lunch
        { hour: 19, minute: 0 }, // Dinner
      ];

      for (const time of scheduleTimes) {
        const trigger = new Date();
        trigger.setHours(time.hour, time.minute, 0, 0);

        // If time has passed today, schedule for tomorrow
        if (trigger <= new Date()) {
          trigger.setDate(trigger.getDate() + 1);
        }

        await Notifications.scheduleNotificationAsync({
          content: {
            title: NOTIFICATION_TEMPLATES.dailyScanReminder.title,
            body: NOTIFICATION_TEMPLATES.dailyScanReminder.body,
            data: { type: 'daily-reminder' },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
            hour: time.hour,
            minute: time.minute,
            repeats: true,
          },
        });
      }
    } catch (error) {
      console.error("Error scheduling daily scan reminders:", error);
      throw error;
    }
  }

  async scheduleWeeklyProgressReports(enabled: boolean): Promise<void> {
    try {
      // Cancel existing weekly reports
      await this.cancelNotificationsByTag('weekly-report');

      if (!enabled) return;

      // Schedule weekly report on Sunday at 6 PM
      await Notifications.scheduleNotificationAsync({
        content: {
          title: NOTIFICATION_TEMPLATES.weeklyProgress.title,
          body: NOTIFICATION_TEMPLATES.weeklyProgress.body,
          data: { type: 'weekly-report' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
          weekday: 1, // Sunday (iOS/expo-notifications: 1=Sunday … 7=Saturday)
          hour: 18,
          minute: 0,
          repeats: true,
        },
      });
    } catch (error) {
      console.error("Error scheduling weekly progress reports:", error);
      throw error;
    }
  }

  async scheduleGutHealthTips(enabled: boolean): Promise<void> {
    try {
      // Cancel existing health tips
      await this.cancelNotificationsByTag('health-tip');

      if (!enabled) return;

      const tips = [
        "Drinking water before meals can improve digestion.",
        "Chewing food thoroughly helps reduce bloating.",
        "Fiber-rich foods support healthy gut bacteria.",
        "Probiotics can help balance your gut microbiome.",
        "Eating slowly can prevent overeating and improve digestion.",
        "Fermented foods like yogurt and kimchi are great for gut health.",
      ];

      // Schedule health tips on a recurring weekly cadence (one weekday per
      // tip, repeating indefinitely) instead of one-shot DATE triggers, which
      // would silently stop firing forever once all of them had fired once.
      for (let i = 0; i < tips.length; i++) {
        const weekday = (i % 7) + 1; // expo-notifications: 1=Sunday … 7=Saturday

        await Notifications.scheduleNotificationAsync({
          content: {
            title: NOTIFICATION_TEMPLATES.gutHealthTip.title,
            body: NOTIFICATION_TEMPLATES.gutHealthTip.body.replace('{tip}', tips[i]),
            data: { type: 'health-tip', tipIndex: i },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
            weekday,
            hour: 10,
            minute: 0,
            repeats: true,
          },
        });
      }
    } catch (error) {
      console.error("Error scheduling gut health tips:", error);
      throw error;
    }
  }

  async triggerAchievementAlert(title: string, body: string): Promise<void> {
    try {
      // Use a 1-second DATE trigger instead of null — trigger: null is
      // foreground-only on iOS and silently dropped when the app is backgrounded.
      const fireDate = new Date(Date.now() + 1000);
      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data: { type: 'achievement' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: fireDate,
        },
      });
    } catch (error) {
      console.error("Error triggering achievement alert:", error);
    }
  }

  async updateNotificationSettings(settings: NotificationSettings): Promise<void> {
    // Rethrow (rather than swallow) so callers can tell the user their saved
    // preferences didn't actually get scheduled on-device, instead of always
    // reporting success.
    await Promise.all([
      this.scheduleDailyScanReminders(settings.dailyScanReminders, settings.dailyScanTimes),
      this.scheduleWeeklyProgressReports(settings.weeklyProgressReports),
      this.scheduleGutHealthTips(settings.gutHealthTips),
    ]);
  }

  private   async cancelNotificationsByTag(tag: string): Promise<void> {
    try {
      const scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();
      
      for (const notification of scheduledNotifications) {
        if (notification.content.data?.type === tag) {
          await Notifications.cancelScheduledNotificationAsync(notification.identifier);
        }
      }
    } catch (error) {
      console.error(`Error canceling notifications with tag ${tag}:`, error);
    }
  }

  /**
   * Schedule trial-end reminders promised in the paywall funnel.
   *
   * Uses percentage-based timing so reminders work for both sandbox trials
   * (which Apple compresses to minutes) and real trials (days):
   *   - First reminder at 67% elapsed (1/3 of trial remaining)
   *   - Second reminder at 90% elapsed (1/10 of trial remaining)
   *
   * For a 3-day trial: fires at ~2 days in and ~2.7 days in.
   * For a 3-minute sandbox trial: fires at ~2 min in and ~2.7 min in.
   */
  async scheduleTrialEndReminders(trialEndsAt: string, trialStartedAt?: string): Promise<void> {
    try {
      await this.cancelTrialEndReminders();

      const permission = (await wasTrialReminderDeclined())
        ? await getNotificationPermissionStatus()
        : await requestNotificationPermissions();
      if (permission !== "granted") return;

      const now = Date.now();
      const endMs = new Date(trialEndsAt).getTime();
      if (!Number.isFinite(endMs) || endMs <= now) return;

      // Use trialStartedAt if available, otherwise assume trial just started.
      const startMs = trialStartedAt
        ? new Date(trialStartedAt).getTime()
        : now;
      const totalDurationMs = Math.max(endMs - startMs, endMs - now);

      // First reminder: 1/3 of trial remaining
      const firstReminderMs = endMs - totalDurationMs * 0.33;
      // Second reminder: 1/10 of trial remaining
      const secondReminderMs = endMs - totalDurationMs * 0.10;

      const reminders: { atMs: number; body: string }[] = [];

      if (firstReminderMs > now + 5000) {
        const remaining = endMs - firstReminderMs;
        const remainingMin = Math.round(remaining / 60000);
        const remainingDays = Math.round(remaining / 86400000);
        const timeLabel = remainingDays >= 1
          ? `${remainingDays} day${remainingDays > 1 ? "s" : ""}`
          : `${remainingMin} minute${remainingMin !== 1 ? "s" : ""}`;
        reminders.push({
          atMs: firstReminderMs,
          body: `Your Gutsy free trial ends ${remainingDays === 1 ? "tomorrow" : `in ${timeLabel}`}. Cancel anytime in Settings if you don't want to continue.`,
        });
      }

      if (secondReminderMs > now + 5000) {
        const remaining = endMs - secondReminderMs;
        const remainingMin = Math.round(remaining / 60000);
        const remainingDays = Math.round(remaining / 86400000);
        const timeLabel = remainingDays >= 1
          ? `${remainingDays} day${remainingDays > 1 ? "s" : ""}`
          : `${remainingMin} minute${remainingMin !== 1 ? "s" : ""}`;
        reminders.push({
          atMs: secondReminderMs,
          body: `Your Gutsy free trial ends in ${timeLabel}. You'll be charged unless you cancel in Settings.`,
        });
      }

      // Absolute fallback: fire 5 seconds from now if trial is too short for
      // either window (e.g., trial already > 90% elapsed when we schedule).
      if (reminders.length === 0) {
        reminders.push({
          atMs: now + 5000,
          body: "Your Gutsy free trial is ending very soon. Cancel anytime in Settings if you don't want to continue.",
        });
      }

      for (const reminder of reminders) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: "⏰ Trial ending soon",
            body: reminder.body,
            data: { type: "trial-end-reminder" },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(reminder.atMs),
          },
        });
      }
    } catch (error) {
      console.error("Error scheduling trial end reminders:", error);
    }
  }

  async cancelTrialEndReminders(): Promise<void> {
    await this.cancelNotificationsByTag("trial-end-reminder");
  }

  /**
   * Reminds a user who purchased anonymously (before creating an account) to
   * come back and finish account creation — otherwise they're being charged
   * by Apple/Google but can't use the app at all, with no nudge to return.
   * Only schedules if notification permission is already granted; never
   * prompts for permission itself (this runs from a background flow, not a
   * user-initiated action). Safe to call repeatedly — cancels any existing
   * one first so re-visiting the screen doesn't stack duplicates.
   */
  async scheduleCompleteAccountReminder(): Promise<void> {
    try {
      await this.cancelCompleteAccountReminder();

      const { getNotificationPermissionStatus } = await import("./notification-permissions");
      const permission = await getNotificationPermissionStatus();
      if (permission !== "granted") return;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Finish setting up Gutsy",
          body: "You're subscribed, but your account isn't set up yet — open Gutsy to finish and start scanning.",
          data: { type: "complete-account-reminder" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 2 * 60 * 60,
          repeats: false,
        },
      });
    } catch (error) {
      console.error("Error scheduling complete-account reminder:", error);
    }
  }

  async cancelCompleteAccountReminder(): Promise<void> {
    await this.cancelNotificationsByTag("complete-account-reminder");
  }

  async cancelAllNotifications(): Promise<void> {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch (error) {
      console.error("Error canceling all notifications:", error);
    }
  }

  async getScheduledNotificationsCount(): Promise<number> {
    try {
      const notifications = await Notifications.getAllScheduledNotificationsAsync();
      return notifications.length;
    } catch (error) {
      console.error("Error getting scheduled notifications count:", error);
      return 0;
    }
  }
}

// Export singleton instance
export const notificationService = NotificationService.getInstance();
