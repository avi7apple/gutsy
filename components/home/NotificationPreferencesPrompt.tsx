import { BorderRadius, Colors, Fonts, Shadows, Spacing } from "@/constants/theme";
import { rp, rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import { notificationService } from "@/lib/notification-service";
import {
  markNotificationPrefsPrompted,
  updateNotificationSettings,
} from "@/lib/profile-settings";
import { DEFAULT_NOTIFICATION_SETTINGS, NotificationSettings } from "@/types/profile";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Modal } from "@/components/FramedModal";

type ToggleRowProps = {
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  value: boolean;
  onToggle: () => void;
};

function ToggleRow({ title, description, icon, value, onToggle }: ToggleRowProps) {
  return (
    <TouchableOpacity style={styles.row} onPress={onToggle} activeOpacity={0.7}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={rp(20)} color={Colors.primary} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDescription}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onToggle}
        trackColor={{ false: Colors.border, true: Colors.primaryLight }}
        thumbColor="#F4F3F4"
        pointerEvents="none"
      />
    </TouchableOpacity>
  );
}

interface NotificationPreferencesPromptProps {
  visible: boolean;
  userId: string;
  /** Called once the user has completed (or the flag has been marked) — parent should stop showing this. */
  onDone: () => void;
}

/**
 * One-time prompt shown on Home right after a fresh signup, asking which
 * reminders the user wants. Moved out of the paywall funnel deliberately —
 * that flow should be a fast, uninterrupted path to subscribing, not a place
 * to collect settings preferences.
 */
export function NotificationPreferencesPrompt({
  visible,
  userId,
  onDone,
}: NotificationPreferencesPromptProps) {
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_NOTIFICATION_SETTINGS);
  const [saving, setSaving] = useState(false);

  function toggle(key: keyof NotificationSettings) {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const handleContinue = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateNotificationSettings(settings);
      await notificationService.updateNotificationSettings(settings).catch((error) => {
        console.warn("[NotificationPreferencesPrompt] Failed to schedule notifications:", error);
      });
    } catch (error) {
      console.warn("[NotificationPreferencesPrompt] Failed to save settings:", error);
    } finally {
      await markNotificationPrefsPrompted(userId);
      setSaving(false);
      onDone();
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => {
        // Android hardware back — require Continue instead of letting the
        // sheet close in a half-answered state.
      }}
    >
      <SafeAreaView style={styles.container}>
        <View style={[styles.content, isSmallScreen && styles.contentTight]}>
          <Text style={[styles.headline, isSmallScreen && styles.headlineTight]}>
            Which reminders would{"\n"}you like from{" "}
            <Text style={styles.headlineHighlight}>Gutsy</Text>?
          </Text>
          <Text style={styles.subheadline}>
            You&apos;re in control — turn any of these off now, or change them anytime in Settings.
          </Text>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            <ToggleRow
              title="Daily Scan Reminders"
              description="A nudge at breakfast, lunch, and dinner to scan your meal."
              icon="time-outline"
              value={settings.dailyScanReminders}
              onToggle={() => toggle("dailyScanReminders")}
            />
            <ToggleRow
              title="Achievement Alerts"
              description="Celebrate streaks and milestones as you reach them."
              icon="trophy-outline"
              value={settings.achievementAlerts}
              onToggle={() => toggle("achievementAlerts")}
            />
            <ToggleRow
              title="Weekly Progress Reports"
              description="A Sunday summary of your gut health progress."
              icon="bar-chart-outline"
              value={settings.weeklyProgressReports}
              onToggle={() => toggle("weeklyProgressReports")}
            />
            <ToggleRow
              title="Gut Health Tips"
              description="Occasional tips on nutrition and digestion."
              icon="bulb-outline"
              value={settings.gutHealthTips}
              onToggle={() => toggle("gutHealthTips")}
            />
          </ScrollView>

          <View style={styles.bottomZone}>
            <TouchableOpacity
              style={[styles.primaryBtn, saving && styles.primaryBtnDisabled]}
              onPress={handleContinue}
              activeOpacity={0.85}
              disabled={saving}
            >
              <Text style={styles.primaryBtnText}>{saving ? "Saving…" : "Continue"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.xxl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  contentTight: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  headline: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(24),
    lineHeight: rf(32),
    color: Colors.text,
    marginTop: Spacing.lg,
  },
  headlineTight: {
    fontSize: rf(22),
    lineHeight: rf(30),
    marginTop: Spacing.md,
  },
  headlineHighlight: {
    color: Colors.primary,
    fontStyle: "italic",
  },
  subheadline: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    lineHeight: rf(20),
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: Spacing.lg,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.md,
    ...Shadows.sm,
  },
  rowIcon: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(18),
    backgroundColor: Colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(15),
    color: Colors.text,
  },
  rowDescription: {
    marginTop: Spacing.xs,
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
    lineHeight: rf(18),
  },
  bottomZone: {
    alignItems: "center",
    paddingTop: Spacing.md,
  },
  primaryBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.xxxl,
    borderRadius: BorderRadius.lg,
    width: "100%",
    alignItems: "center",
    ...Shadows.md,
  },
  primaryBtnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(18),
    color: "#FFFFFF",
  },
});
