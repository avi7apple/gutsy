export type NotificationTime = {
  hour: number;
  minute: number;
};

export type NotificationSettings = {
  dailyScanReminders: boolean;
  achievementAlerts: boolean;
  weeklyProgressReports: boolean;
  gutHealthTips: boolean;
  dailyScanTimes?: NotificationTime[];
};

export type PrivacySettings = {
  analyticsTracking: boolean;
  researchDataSharing: boolean;
  personalizedRecommendations: boolean;
};

export type ProfileSettings = {
  fullName: string;
  email: string;
  notifications: NotificationSettings;
  privacy: PrivacySettings;
};

export const DEFAULT_DAILY_SCAN_TIMES: NotificationTime[] = [
  { hour: 8, minute: 0 },   // Breakfast
  { hour: 13, minute: 0 },  // Lunch
  { hour: 19, minute: 0 },  // Dinner
];

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  dailyScanReminders: true,
  achievementAlerts: true,
  weeklyProgressReports: true,
  gutHealthTips: true,
  dailyScanTimes: DEFAULT_DAILY_SCAN_TIMES,
};

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  analyticsTracking: true,
  researchDataSharing: false,
  personalizedRecommendations: true,
};
