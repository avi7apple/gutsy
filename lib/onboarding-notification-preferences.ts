import AsyncStorage from "@react-native-async-storage/async-storage";
import { NotificationSettings } from "@/types/profile";

const KEY = "gutsy:onboarding_notification_preferences";

/** Save the user's notification choice from the pre-signup preference screen. */
export async function saveOnboardingNotificationPreferences(
  settings: NotificationSettings,
): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(settings));
}

/** Returns null if the user hasn't been through the preference screen yet. */
export async function getOnboardingNotificationPreferences(): Promise<NotificationSettings | null> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      dailyScanReminders: parsed.dailyScanReminders !== false,
      achievementAlerts: parsed.achievementAlerts !== false,
      weeklyProgressReports: parsed.weeklyProgressReports !== false,
      gutHealthTips: parsed.gutHealthTips !== false,
    };
  } catch {
    return null;
  }
}

/** Clear the pre-signup notification preference choice — call on sign-out. */
export async function clearOnboardingNotificationPreferences(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
