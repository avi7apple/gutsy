import { Fonts, ScanResultColors } from "@/constants/theme";
import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import { track } from "@/lib/analytics";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { usePaywallFunnelAccessGuard } from "@/lib/hooks/use-paywall-funnel-access-guard";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { useSubscriptionOffer } from "@/lib/hooks/use-subscription-offer";
import { requestNotificationPermissions } from "@/lib/notification-permissions";
import { DEMO_SCAN_PHOTO } from "@/lib/onboarding-demo-scan";
import { saveTrialReminderDeclined } from "@/lib/onboarding-storage";
import { saveLocalPaywallFunnelStep } from "@/lib/paywall-funnel-storage";
import { recordPaywallFunnelStep } from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeInUp, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BG = "#FAF8F3";

/** Same timing as notificationService.scheduleTrialEndReminders: the first reminder lands a third before the end. */
function reminderLeadLabel(trialDays: number): string {
  const days = Math.max(1, Math.round(trialDays * 0.33));
  return `${days} day${days === 1 ? "" : "s"}`;
}

/**
 * The trial, explained before anyone sees a price list: how long it is, what it
 * costs after, and the reminder. Every number comes from the live offer, and
 * people without a trial get a page that doesn't mention one.
 */
export default function TryFreeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const checkingAccess = usePaywallFunnelAccessGuard();
  const { loading, yearly, weekly, leadTrialDays } = useSubscriptionOffer();
  const [asking, setAsking] = useState(false);
  const leaving = useRef(false);
  useBlockBack();

  useEffect(() => {
    void saveLocalPaywallFunnelStep("try_free");
    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) await recordPaywallFunnelStep(user.id, "try_free");
    })();
  }, []);

  const leadPackage = yearly ?? weekly;
  const period = yearly ? "year" : "week";

  const goToPlans = (reminder: "granted" | "denied" | "declined" | "not_offered") => {
    track("try_free_continue", { reminder, trial_days: leadTrialDays });
    router.push("/trial-timeline");
  };

  const handleRemind = async () => {
    if (leaving.current) return;
    leaving.current = true;
    setAsking(true);
    void saveTrialReminderDeclined(false);
    const status = await requestNotificationPermissions();
    track("trial_reminder_choice", { choice: "remind", status });
    setAsking(false);
    leaving.current = false;
    goToPlans(status === "granted" ? "granted" : "denied");
  };

  const handleNoReminder = () => {
    if (leaving.current) return;
    void saveTrialReminderDeclined(true);
    track("trial_reminder_choice", { choice: "no_reminder" });
    goToPlans("declined");
  };

  if (checkingAccess) {
    return <View style={styles.container} />;
  }

  const enter = (delay: number) =>
    FadeInDown.delay(delay).duration(420).reduceMotion(ReduceMotion.System);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + rs(6) }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.nav}>
          {router.canGoBack() ? (
            <Pressable
              onPress={() => router.back()}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Ionicons name="chevron-back" size={rf(24)} color="#2E2E2E" />
            </Pressable>
          ) : (
            <View />
          )}
          <Pressable
            onPress={() => {
              track("try_free_sign_in_clicked");
              router.push("/create-account");
            }}
            hitSlop={12}
            accessibilityRole="button"
          >
            <Text style={styles.signIn}>Sign in</Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color="#325C3A" />
          </View>
        ) : (
          <>
            <Animated.View entering={enter(0)} style={styles.head}>
              <Text style={styles.title}>
                {leadTrialDays
                  ? `Try Gutsy free\nfor ${leadTrialDays} days.`
                  : "Put Gutsy to work on your food."}
              </Text>
              <Text style={styles.subtitle}>
                {leadTrialDays && leadPackage
                  ? `No payment today. Then ${leadPackage.product.priceString} a ${period} unless you cancel.`
                  : "You'll see your plan options and exact prices next."}
              </Text>
            </Animated.View>

            <Animated.View
              entering={FadeInUp.delay(120).duration(480).reduceMotion(ReduceMotion.System)}
              style={styles.stage}
            >
              <View style={styles.photoCard}>
                <Image source={DEMO_SCAN_PHOTO} style={styles.photo} resizeMode="cover" />
              </View>
              {leadTrialDays ? (
                <Animated.View
                  entering={FadeInDown.delay(520).duration(420).reduceMotion(ReduceMotion.System)}
                  style={styles.notice}
                >
                  <View style={styles.noticeIcon}>
                    <Ionicons name="notifications" size={rf(16)} color="#FFFFFF" />
                  </View>
                  <View style={styles.noticeText}>
                    <Text style={styles.noticeTitle}>Gutsy</Text>
                    <Text style={styles.noticeBody}>
                      Your Gutsy free trial ends in {reminderLeadLabel(leadTrialDays)}. Cancel anytime in
                      Settings if you don&apos;t want to continue.
                    </Text>
                  </View>
                </Animated.View>
              ) : null}
            </Animated.View>

            {leadTrialDays ? (
              <Animated.View entering={enter(240)} style={styles.facts}>
                <Text style={styles.fact}>We&apos;ll send this before your trial ends.</Text>
                <Text style={styles.factMuted}>Cancel in your Apple ID settings, any time.</Text>
              </Animated.View>
            ) : null}
          </>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: rs(10) + insets.bottom }]}>
        {leadTrialDays ? (
          <>
            <OnboardingCTA
              title={asking ? "One moment…" : "Remind me and continue"}
              disabled={asking}
              onPress={() => void handleRemind()}
            />
            <Pressable
              onPress={handleNoReminder}
              hitSlop={8}
              style={styles.secondary}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryText}>Continue without a reminder</Text>
            </Pressable>
          </>
        ) : (
          <OnboardingCTA
            title="See plans"
            disabled={loading}
            onPress={() => goToPlans("not_offered")}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  content: { flexGrow: 1, paddingHorizontal: rs(20), paddingBottom: rs(16), gap: rs(14) },
  nav: {
    minHeight: rs(32),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  signIn: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: "#325C3A" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  head: { gap: rs(8) },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(34),
    lineHeight: rf(40),
    letterSpacing: -0.9,
    color: "#2E2E2E",
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(16),
    lineHeight: rf(23),
    color: ScanResultColors.textSecondary,
  },
  stage: { flex: 1, minHeight: rs(250), alignItems: "center", justifyContent: "center" },
  photoCard: {
    width: rs(190),
    height: rs(232),
    borderRadius: rs(20),
    backgroundColor: "#FFFFFF",
    shadowColor: "#1F3A26",
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 6,
  },
  photo: { width: "100%", height: "100%", borderRadius: rs(20) },
  notice: {
    alignSelf: "stretch",
    marginTop: rs(-58),
    flexDirection: "row",
    gap: rs(10),
    padding: rs(12),
    borderRadius: rs(18),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    shadowColor: "#1F3A26",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  noticeIcon: {
    width: rs(34),
    height: rs(34),
    borderRadius: rs(9),
    backgroundColor: "#325C3A",
    alignItems: "center",
    justifyContent: "center",
  },
  noticeText: { flex: 1, minWidth: 0, gap: rs(1) },
  noticeTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(13.5), color: "#2E2E2E" },
  noticeBody: { fontFamily: Fonts.body, fontSize: rf(13), lineHeight: rf(18), color: "#2E2E2E" },
  facts: { alignItems: "center", gap: rs(3) },
  fact: { fontFamily: Fonts.cardTitle, fontSize: rf(15), textAlign: "center", color: "#2E2E2E" },
  factMuted: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    textAlign: "center",
    color: ScanResultColors.textSecondary,
  },
  footer: { paddingHorizontal: rs(20), paddingTop: rs(10), backgroundColor: BG },
  secondary: { alignItems: "center", paddingTop: rs(12), paddingBottom: rs(4) },
  secondaryText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: ScanResultColors.textSecondary,
  },
});
