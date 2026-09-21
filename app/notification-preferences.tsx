import { BorderRadius, Colors, Fonts, Shadows, Spacing } from "@/constants/theme";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { usePaywallFunnelAccessGuard } from "@/lib/hooks/use-paywall-funnel-access-guard";
import { rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import {
  getOnboardingNotificationPreferences,
  saveOnboardingNotificationPreferences,
} from "@/lib/onboarding-notification-preferences";
import { saveLocalPaywallFunnelStep } from "@/lib/paywall-funnel-storage";
import { recordPaywallFunnelStep } from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { DEFAULT_NOTIFICATION_SETTINGS, NotificationSettings } from "@/types/profile";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type ToggleRowProps = {
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  value: boolean;
  onToggle: () => void;
};

function ToggleRow({ title, description, icon, value, onToggle }: ToggleRowProps) {
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onToggle}
      activeOpacity={0.7}
    >
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={20} color={Colors.primary} />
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

export default function NotificationPreferencesScreen() {
  const router = useRouter();
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";
  const checkingAccess = usePaywallFunnelAccessGuard();
  useBlockBack();

  const [settings, setSettings] = useState<NotificationSettings>(
    DEFAULT_NOTIFICATION_SETTINGS,
  );

  useEffect(() => {
    getOnboardingNotificationPreferences().then((saved) => {
      if (saved) setSettings(saved);
    });
  }, []);

  useEffect(() => {
    void saveLocalPaywallFunnelStep("notification_preferences");
    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await recordPaywallFunnelStep(user.id, "notification_preferences");
      }
    })();
  }, []);

  function toggle(key: keyof NotificationSettings) {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = async () => {
    await saveOnboardingNotificationPreferences(settings);
    router.push("/trial-timeline");
  };

  if (checkingAccess) {
    return <View style={styles.accessCheck} />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={[styles.content, isSmallScreen && styles.contentTight]}>
        <View style={styles.nav}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.navBtn}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="arrow-back" size={24} color={Colors.text} />
          </TouchableOpacity>
        </View>

        <Text style={[styles.headline, isSmallScreen && styles.headlineTight]}>
          Which reminders would{"\n"}you like from{" "}
          <Text style={styles.headlineHighlight}>Gutsy</Text>?
        </Text>
        <Text style={styles.subheadline}>
          You're in control — turn any of these off now, or change them anytime in Settings.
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
            style={styles.primaryBtn}
            onPress={handleContinue}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Continue</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  accessCheck: {
    flex: 1,
    backgroundColor: Colors.background,
  },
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
  nav: {
    flexDirection: "row",
    alignItems: "center",
  },
  navBtn: {
    padding: Spacing.sm,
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
  primaryBtnText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(18),
    color: "#FFFFFF",
  },
});
