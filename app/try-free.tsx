import { Fonts, ScanResultColors } from "@/constants/theme";
import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import { Reveal } from "@/components/onboarding/Reveal";
import { track } from "@/lib/analytics";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { usePaywallFunnelAccessGuard } from "@/lib/hooks/use-paywall-funnel-access-guard";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { useSubscriptionOffer } from "@/lib/hooks/use-subscription-offer";
import { requestNotificationPermissions } from "@/lib/notification-permissions";
import { DEMO_SCAN_PHOTO, DEMO_SCAN_PHOTO_ASPECT } from "@/lib/onboarding-demo-scan";
import { saveTrialReminderDeclined } from "@/lib/onboarding-storage";
import { saveLocalPaywallFunnelStep } from "@/lib/paywall-funnel-storage";
import { recordPaywallFunnelStep } from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { getTrialSchedule, shortDate } from "@/lib/trial-schedule";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BG = "#FAF8F3";
const GREEN = "#325C3A";
const TINT = "#F0F2E8";
const INK = "#2E2E2E";
const LOGO = require("@/assets/images/logo1.png");

function daysLabel(days: number): string {
  return `${days} day${days === 1 ? "" : "s"}`;
}

type TrackStop = { icon: React.ComponentProps<typeof Ionicons>["name"]; when: string; title: string; note: string };

/** The trial on one line: a stop per moment that matters, with the real dates. */
function TrialTrack({ stops }: { stops: TrackStop[] }) {
  const edge = `${50 / stops.length}%` as const;
  const firstLeg = `${100 / stops.length}%` as const;
  return (
    <View style={styles.track}>
      <View style={[styles.trackLine, { left: edge, right: edge }]} />
      <View style={[styles.trackLine, styles.trackLineDone, { left: edge, width: firstLeg }]} />
      {stops.map((stop, i) => (
        <View key={stop.when} style={styles.stop}>
          <View style={[styles.stopDot, i === 0 && styles.stopDotNow]}>
            <Ionicons name={stop.icon} size={rf(16)} color={i === 0 ? "#FFFFFF" : GREEN} />
          </View>
          <Text style={styles.stopWhen} numberOfLines={1}>
            {stop.when}
          </Text>
          <Text style={styles.stopTitle} numberOfLines={1} adjustsFontSizeToFit>
            {stop.title}
          </Text>
          <Text style={styles.stopNote} numberOfLines={2}>
            {stop.note}
          </Text>
        </View>
      ))}
    </View>
  );
}

type Benefit = { icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; note: string };

/**
 * For people with no free trial (past buyers, lapsed subscribers): what Gutsy does,
 * in place of the trial timeline. Only things the app really does, worded like the
 * paywall ("whenever we find one").
 */
const BENEFITS: Benefit[] = [
  { icon: "barcode-outline", title: "Scan any packaged food", note: "Barcode or photo, scored in seconds." },
  { icon: "shield-checkmark-outline", title: "Checked against you", note: "Your allergies, goal and FDA recalls." },
  { icon: "swap-horizontal", title: "Better picks", note: "Higher-scoring swaps, whenever we find one." },
  { icon: "basket-outline", title: "Score your whole cart", note: "Shopping trips add up what you buy." },
];

function BenefitList() {
  return (
    <View style={styles.benefits}>
      {BENEFITS.map((b) => (
        <View key={b.title} style={styles.benefit}>
          <View style={styles.benefitIcon}>
            <Ionicons name={b.icon} size={rf(18)} color={GREEN} />
          </View>
          <View style={styles.benefitText}>
            <Text style={styles.benefitTitle}>{b.title}</Text>
            <Text style={styles.benefitNote}>{b.note}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * The trial, explained before anyone sees a price list: how long it is, what it
 * costs after, and the reminder. Every number comes from the live offer, and
 * people without a trial get a page that doesn't mention one (what Gutsy does instead).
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

  const schedule = leadTrialDays ? getTrialSchedule(leadTrialDays) : null;
  const price = leadPackage?.product.priceString;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + rs(6) }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.nav}>
          {router.canGoBack() ? (
            <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
              <Ionicons name="chevron-back" size={rf(24)} color={INK} />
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
            <ActivityIndicator color={GREEN} />
          </View>
        ) : (
          <>
            <Reveal delay={0} style={styles.head}>
              {leadTrialDays ? (
                <View style={styles.eyebrow}>
                  <Ionicons name="gift-outline" size={rf(13)} color={GREEN} />
                  <Text style={styles.eyebrowText}>{leadTrialDays}-day free trial</Text>
                </View>
              ) : null}
              <Text style={styles.title}>
                {leadTrialDays ? `Try Gutsy free\nfor ${leadTrialDays} days.` : "Put Gutsy to work on your food."}
              </Text>
              <Text style={styles.subtitle}>
                {leadTrialDays && price
                  ? "No payment today. Cancel anytime."
                  : "You'll see your plan options and exact prices next."}
              </Text>
            </Reveal>

            <Reveal delay={100} style={styles.stage}>
              <View style={[styles.glow, !schedule && styles.glowSmall]} />
              <View style={[styles.photoCard, !schedule && styles.photoCardSmall]}>
                <Image source={DEMO_SCAN_PHOTO} style={[styles.photo, !schedule && styles.photoSmall]} resizeMode="cover" />
              </View>
              {schedule ? (
                <View style={styles.notice}>
                  <View style={styles.noticeIcon}>
                    <Image source={LOGO} style={styles.noticeLogo} resizeMode="contain" />
                  </View>
                  <View style={styles.noticeText}>
                    <View style={styles.noticeTop}>
                      <Text style={styles.noticeApp}>GUTSY</Text>
                      <Text style={styles.noticeTime}>{shortDate(schedule.reminderAt)}</Text>
                    </View>
                    <Text style={styles.noticeTitle}>Your free trial ends {schedule.reminderLeadDays === 1 ? "tomorrow" : `in ${daysLabel(schedule.reminderLeadDays)}`}</Text>
                    <Text style={styles.noticeBody} numberOfLines={2}>
                      Cancel anytime in Settings if you don&apos;t want to continue.
                    </Text>
                  </View>
                </View>
              ) : null}
              {schedule ? <Text style={styles.noticeCaption}>Example of the reminder we send</Text> : null}
            </Reveal>

            {schedule ? (
              <Reveal delay={220} style={styles.timeline}>
                <Text style={styles.timelineTitle}>How your free trial works</Text>
                <TrialTrack
                  stops={[
                    { icon: "lock-open", when: "TODAY", title: "Full access", note: "No payment" },
                    ...(schedule.reminderDay >= 2
                      ? [
                          {
                            icon: "notifications" as const,
                            when: shortDate(schedule.reminderAt).toUpperCase(),
                            title: "Reminder",
                            note: "Before it ends",
                          },
                        ]
                      : []),
                    {
                      icon: "card",
                      when: shortDate(schedule.chargeAt).toUpperCase(),
                      title: price ? `${price}/${period}` : "Plan starts",
                      note: "Unless you cancel",
                    },
                  ]}
                />
              </Reveal>
            ) : (
              <Reveal delay={220} style={styles.timeline}>
                <Text style={styles.timelineTitle}>What you get</Text>
                <BenefitList />
              </Reveal>
            )}
          </>
        )}
      </ScrollView>
      <View pointerEvents="none" style={[styles.statusCover, { height: insets.top }]} />

      <View style={[styles.footer, { paddingBottom: rs(10) + insets.bottom }]}>
        {leadTrialDays ? (
          <>
            <OnboardingCTA
              title={asking ? "One moment…" : "Start my free trial"}
              disabled={asking}
              onPress={() => void handleRemind()}
            />
            <Pressable onPress={handleNoReminder} hitSlop={8} style={styles.secondary} accessibilityRole="button">
              <Text style={styles.secondaryText}>Start without a reminder</Text>
            </Pressable>
          </>
        ) : (
          <OnboardingCTA title="See plans" disabled={loading} onPress={() => goToPlans("not_offered")} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  content: { flexGrow: 1, paddingHorizontal: rs(20), paddingBottom: rs(18), gap: rs(14) },
  nav: { minHeight: rs(32), flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  signIn: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: GREEN },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  head: { gap: rs(8), alignItems: "flex-start" },
  eyebrow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(6),
    paddingHorizontal: rs(10),
    paddingVertical: rs(5),
    borderRadius: rp(999),
    backgroundColor: TINT,
  },
  eyebrowText: { fontFamily: Fonts.cardTitle, fontSize: rf(12.5), color: GREEN },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(32), lineHeight: rf(38), letterSpacing: rp(-0.9), color: INK },
  subtitle: { fontFamily: Fonts.body, fontSize: rf(16), lineHeight: rf(23), color: ScanResultColors.textSecondary },
  stage: { alignItems: "center", paddingTop: rs(8) },
  glow: {
    position: "absolute",
    top: rs(-6),
    width: rs(260),
    height: rs(260),
    borderRadius: rs(130),
    backgroundColor: "#EEF1E4",
  },
  photoCard: {
    width: rs(168),
    height: rs(168 / DEMO_SCAN_PHOTO_ASPECT),
    borderRadius: rs(24),
    backgroundColor: "#FFFFFF",
    transform: [{ rotate: "-3deg" }],
    shadowColor: "#1F3A26",
    shadowOpacity: 0.2,
    shadowRadius: rp(26),
    shadowOffset: { width: 0, height: rp(14) },
    elevation: 6,
  },
  // No trial: no reminder card overlaps the photo, so it's smaller to leave room for the list.
  glowSmall: { width: rs(200), height: rs(200), borderRadius: rs(100) },
  photoCardSmall: { width: rs(124), height: rs(124 / DEMO_SCAN_PHOTO_ASPECT), borderRadius: rs(20) },
  photo: { width: "100%", height: "100%", borderRadius: rs(24) },
  photoSmall: { borderRadius: rs(20) },
  notice: {
    flexDirection: "row",
    alignSelf: "stretch",
    gap: rs(10),
    marginTop: rs(-70),
    padding: rs(12),
    borderRadius: rs(20),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    shadowColor: "#1F3A26",
    shadowOpacity: 0.14,
    shadowRadius: rp(18),
    shadowOffset: { width: 0, height: rp(8) },
    elevation: 4,
  },
  noticeIcon: {
    width: rs(38),
    height: rs(38),
    borderRadius: rs(10),
    backgroundColor: TINT,
    alignItems: "center",
    justifyContent: "center",
  },
  noticeLogo: { width: rs(26), height: rs(26) },
  noticeText: { flex: 1, minWidth: 0, gap: rs(1) },
  noticeTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  noticeApp: { fontFamily: Fonts.cardTitle, fontSize: rf(11.5), letterSpacing: rp(0.6), color: ScanResultColors.textSecondary },
  noticeTime: { fontFamily: Fonts.body, fontSize: rf(11.5), color: ScanResultColors.textSecondary },
  noticeTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: INK },
  noticeBody: { fontFamily: Fonts.body, fontSize: rf(13), lineHeight: rf(18), color: INK },
  noticeCaption: {
    marginTop: rs(8),
    fontFamily: Fonts.body,
    fontSize: rf(11.5),
    fontStyle: "italic",
    color: ScanResultColors.textSecondary,
  },
  timeline: {
    paddingHorizontal: rs(8),
    paddingTop: rs(14),
    paddingBottom: rs(16),
    borderRadius: rs(22),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
  },
  timelineTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: INK, textAlign: "center", marginBottom: rs(14) },
  track: { flexDirection: "row" },
  trackLine: { position: "absolute", top: rs(17), height: rp(3), borderRadius: rp(2), backgroundColor: "#E3E8DC" },
  trackLineDone: { backgroundColor: "#8EB66D" },
  stop: { flex: 1, minWidth: 0, alignItems: "center", paddingHorizontal: rs(4) },
  stopDot: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(18),
    backgroundColor: TINT,
    borderWidth: 3,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: rs(8),
  },
  stopDotNow: { backgroundColor: GREEN },
  stopWhen: { fontFamily: Fonts.cardTitle, fontSize: rf(11), letterSpacing: rp(0.6), color: GREEN },
  stopTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: INK, marginTop: rs(2) },
  stopNote: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    lineHeight: rf(16),
    color: ScanResultColors.textSecondary,
    textAlign: "center",
    marginTop: rs(1),
  },
  benefits: { paddingHorizontal: rs(8), gap: rs(12) },
  benefit: { flexDirection: "row", alignItems: "center", gap: rs(12) },
  benefitIcon: {
    width: rs(38),
    height: rs(38),
    borderRadius: rs(12),
    backgroundColor: TINT,
    alignItems: "center",
    justifyContent: "center",
  },
  benefitText: { flex: 1, minWidth: 0, gap: rs(1) },
  benefitTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: INK },
  benefitNote: { fontFamily: Fonts.body, fontSize: rf(13), lineHeight: rf(18), color: ScanResultColors.textSecondary },
  statusCover: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: BG },
  footer: { paddingHorizontal: rs(20), paddingTop: rs(10), backgroundColor: BG },
  secondary: { alignItems: "center", paddingTop: rs(12), paddingBottom: rs(4) },
  secondaryText: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ScanResultColors.textSecondary },
});
