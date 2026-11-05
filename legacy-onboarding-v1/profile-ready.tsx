import OnboardingButton from "@/components/onboarding/OnboardingButton";
import { Fonts, OnboardingButtonBar, Shadows, Spacing } from "@/constants/theme";
import { rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import { markOnboardingQuestionnaireComplete } from "@/lib/onboarding-progress";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import { saveLocalPaywallFunnelStep } from "@/lib/paywall-funnel-storage";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PRIMARY = "#325C3A";
const RING_SIZE = 140;

function computeGutScore(profile: OnboardingProfile): number {
  let score = 8.5;
  if (profile.bloating === "Almost every meal") score -= 1.8;
  else if (profile.bloating === "Several times a week") score -= 1.0;
  else if (profile.bloating === "A few times a month") score -= 0.4;
  if (profile.processedFood === "Multiple times a day") score -= 1.5;
  else if (profile.processedFood === "Once or twice a day") score -= 0.8;
  else if (profile.processedFood === "A few times a week") score -= 0.3;
  if (profile.digestion === "🤢 Daily discomfort") score -= 1.2;
  else if (profile.digestion === "😟 Frequent issues (several times/week)") score -= 0.7;
  else if (profile.digestion === "🙁 Occasional issues (1–2x/week)") score -= 0.3;
  if (profile.energyMood === "😴 Tired or sluggish") score -= 0.6;
  else if (profile.energyMood === "😣 Bloated or uncomfortable") score -= 0.4;
  return Math.max(4.0, parseFloat(score.toFixed(1)));
}

function scoreColor(score: number): string {
  if (score < 6.5) return "#F59E0B";
  if (score < 7.5) return "#8EB66D";
  return PRIMARY;
}

function ScoreRing({ score, size }: { score: number; size: number }) {
  const radius = (size - 16) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = (score - 4.0) / (8.5 - 4.0);
  const strokeDashoffset = circumference * (1 - Math.min(1, Math.max(0, progress)));
  const color = scoreColor(score);

  return (
    <Svg width={size} height={size}>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke="#ECE7DD"
        strokeWidth={10}
        fill="none"
      />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={color}
        strokeWidth={10}
        fill="none"
        strokeDasharray={`${circumference}`}
        strokeDashoffset={strokeDashoffset}
        strokeLinecap="round"
        rotation="-90"
        origin={`${size / 2}, ${size / 2}`}
      />
    </Svg>
  );
}

function RecapRow({
  icon,
  label,
  value,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: string | null;
}) {
  const display = value && value.trim() !== "" ? value : "Not set";
  return (
    <View style={styles.recapRow}>
      <Ionicons name={icon} size={rf(17)} color={PRIMARY} style={styles.recapIcon} />
      <Text style={styles.recapLabel}>{label}</Text>
      <Text style={styles.recapValue} numberOfLines={1}>
        {display}
      </Text>
    </View>
  );
}

export default function ProfileReadyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);

  useEffect(() => {
    getOnboardingProfile().then(setProfile);
  }, []);

  const ringSize = isSmallScreen ? rs(RING_SIZE * 0.85) : rs(RING_SIZE);
  const score = profile ? computeGutScore(profile) : null;
  const color = score !== null ? scoreColor(score) : PRIMARY;

  const badgeOpacity = useSharedValue(0);
  const badgeScale = useSharedValue(0.8);
  const bodyOpacity = useSharedValue(0);
  const bodyTranslateY = useSharedValue(20);
  const ctaOpacity = useSharedValue(0);

  useEffect(() => {
    badgeOpacity.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.ease) });
    badgeScale.value = withSpring(1, { damping: 12, stiffness: 110 });
    bodyOpacity.value = withDelay(220, withTiming(1, { duration: 540, easing: Easing.out(Easing.cubic) }));
    bodyTranslateY.value = withDelay(220, withSpring(0, { damping: 16, stiffness: 110 }));
    ctaOpacity.value = withDelay(460, withTiming(1, { duration: 460 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const badgeStyle = useAnimatedStyle(() => ({
    opacity: badgeOpacity.value,
    transform: [{ scale: badgeScale.value }],
  }));
  const bodyStyle = useAnimatedStyle(() => ({
    opacity: bodyOpacity.value,
    transform: [{ translateY: bodyTranslateY.value }],
  }));
  const ctaStyle = useAnimatedStyle(() => ({ opacity: ctaOpacity.value }));

  const handleContinue = async () => {
    await markOnboardingQuestionnaireComplete();
    void saveLocalPaywallFunnelStep("try_free");
    router.push("/onboarding/gut-score" as Href);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[styles.badgeWrap, badgeStyle]}>
            <View style={[styles.ringWrap, { width: ringSize, height: ringSize }]}>
              {score !== null && <ScoreRing score={score} size={ringSize} />}
              <View style={styles.ringCenter}>
                <Text style={[styles.scoreNumber, { color }]}>
                  {score !== null ? score.toFixed(1) : "—"}
                </Text>
                <Text style={styles.scoreDenom}>/10</Text>
              </View>
            </View>
            <Text style={styles.scoreLabel}>Your Gut Health Score</Text>
          </Animated.View>

          <Animated.View style={bodyStyle}>
            <Text style={[styles.title, isSmallScreen && styles.titleTight]}>
              Here&apos;s where you stand.
            </Text>
            <Text style={[styles.subtitle, isSmallScreen && styles.subtitleTight]}>
              {score !== null
                ? `Based on your answers, your gut health score is ${score.toFixed(1)}/10. The good news: users with your profile see real improvement in 2–3 weeks.`
                : "Based on your answers, your profile is ready. Every scan is now tuned to you."}
            </Text>

            <View style={styles.recapCard}>
              <RecapRow icon="flag-outline" label="Goal" value={profile?.goal ?? null} />
              <View style={styles.recapDivider} />
              <RecapRow icon="alert-circle-outline" label="Trigger" value={profile?.trigger ?? null} />
              <View style={styles.recapDivider} />
              <RecapRow icon="cloudy-outline" label="Bloating" value={profile?.bloating ?? null} />
              <View style={styles.recapDivider} />
              <RecapRow icon="fast-food-outline" label="Processed" value={profile?.processedFood ?? null} />
            </View>
          </Animated.View>
        </ScrollView>

        <Animated.View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, rs(OnboardingButtonBar.paddingBottom)) },
            ctaStyle,
          ]}
        >
          <View style={styles.teaserCard}>
            <Text style={styles.teaserText}>
              {"In your first scan, you'll likely find at least one ingredient you'll want to avoid."}
            </Text>
          </View>
          <OnboardingButton
            title="See My Full Breakdown"
            onPress={handleContinue}
            style={styles.cta}
          />
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF8F3",
  },
  safeArea: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: rs(Spacing.xxl),
    paddingTop: rs(Spacing.xxxl),
    paddingBottom: rs(Spacing.xl),
  },
  badgeWrap: {
    alignItems: "center",
    marginBottom: rs(Spacing.xl),
  },
  ringWrap: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  ringCenter: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 2,
  },
  scoreNumber: {
    fontFamily: Fonts.scoreNumber,
    fontSize: rf(38),
    lineHeight: rf(44),
  },
  scoreDenom: {
    fontFamily: Fonts.body,
    fontSize: rf(16),
    color: "#9CA3AF",
    alignSelf: "flex-end",
    marginBottom: rs(4),
  },
  scoreLabel: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#6B7280",
    marginTop: rs(Spacing.sm),
    textAlign: "center",
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(26),
    color: "#2E2E2E",
    textAlign: "center",
    lineHeight: rf(34),
  },
  titleTight: {
    fontSize: rf(22),
    lineHeight: rf(30),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: "#6B7280",
    textAlign: "center",
    lineHeight: rf(22),
    marginTop: rs(Spacing.sm),
    marginBottom: rs(Spacing.xxl),
    paddingHorizontal: rs(Spacing.xs),
  },
  subtitleTight: {
    fontSize: rf(13),
    lineHeight: rf(20),
    marginBottom: rs(Spacing.xl),
  },
  recapCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    paddingVertical: rs(Spacing.sm),
    paddingHorizontal: rs(Spacing.xl),
    ...Shadows.sm,
  },
  recapDivider: {
    height: 1,
    backgroundColor: "#F0EDE5",
  },
  recapRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: rs(Spacing.md),
    gap: rs(Spacing.md),
  },
  recapIcon: {
    width: rf(20),
  },
  recapLabel: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: "#6B7280",
    minWidth: rs(80),
  },
  recapValue: {
    flex: 1,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: "#2E2E2E",
    textAlign: "right",
  },
  footer: {
    paddingTop: rs(OnboardingButtonBar.paddingTop),
    paddingHorizontal: rs(OnboardingButtonBar.paddingHorizontal),
    gap: rs(12),
  },
  teaserCard: {
    backgroundColor: "#EAF3DE",
    borderRadius: rs(16),
    paddingVertical: rs(10),
    paddingHorizontal: rs(14),
    borderWidth: 1,
    borderColor: "#C8E0B0",
  },
  teaserText: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#325C3A",
    lineHeight: rf(18),
    textAlign: "center",
  },
  cta: {
    ...Shadows.md,
  },
});
