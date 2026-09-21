import OnboardingButton from "@/components/onboarding/OnboardingButton";
import { Fonts, OnboardingButtonBar, Shadows, Spacing } from "@/constants/theme";
import { rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PRIMARY = "#325C3A";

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

function getInsightBullets(profile: OnboardingProfile): string[] {
  const bullets: string[] = [];

  if (profile.goal === "Reduce bloating" || profile.goal?.includes("bloat")) {
    bullets.push("Your patterns suggest seed oils or emulsifiers may be affecting you daily.");
  } else if (profile.goal === "More energy" || profile.goal?.includes("energy")) {
    bullets.push("Post-meal fatigue often traces back to refined sugars and high-glycemic fillers.");
  } else if (profile.goal?.includes("skin")) {
    bullets.push("Several common additives are linked to inflammatory skin responses.");
  } else {
    bullets.push("Most processed foods contain 3–8 additives your body may struggle to process.");
  }

  if (
    profile.bloating === "Almost every meal" ||
    profile.bloating === "Several times a week"
  ) {
    bullets.push("Frequent bloating is often linked to specific additives — we'll flag them on every scan.");
  } else if (
    profile.energyMood === "😴 Tired or sluggish" ||
    profile.energyMood === "😣 Bloated or uncomfortable"
  ) {
    bullets.push("Energy crashes after meals are commonly caused by hidden sweeteners and fillers.");
  }

  if (
    profile.digestion === "🤢 Daily discomfort" ||
    profile.digestion === "😟 Frequent issues (several times/week)"
  ) {
    bullets.push("Digestive issues often improve within 2–3 weeks of identifying trigger ingredients.");
  } else if (bullets.length < 3) {
    bullets.push("Your personalized profile means every scan score is calculated for YOUR body.");
  }

  return bullets.slice(0, 3);
}

export default function GutScoreScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);

  useEffect(() => {
    getOnboardingProfile().then(setProfile);
  }, []);

  const score = profile ? computeGutScore(profile) : null;
  const color = score !== null ? scoreColor(score) : PRIMARY;
  const bullets = profile ? getInsightBullets(profile) : [];

  const badgeOpacity = useSharedValue(0);
  const badgeScale = useSharedValue(0.85);
  const bodyOpacity = useSharedValue(0);
  const bodyY = useSharedValue(20);
  const ctaOpacity = useSharedValue(0);

  useEffect(() => {
    badgeOpacity.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.ease) });
    badgeScale.value = withSpring(1, { damping: 12, stiffness: 100 });
    bodyOpacity.value = withDelay(280, withTiming(1, { duration: 540, easing: Easing.out(Easing.cubic) }));
    bodyY.value = withDelay(280, withSpring(0, { damping: 16, stiffness: 110 }));
    ctaOpacity.value = withDelay(560, withTiming(1, { duration: 460 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const badgeStyle = useAnimatedStyle(() => ({
    opacity: badgeOpacity.value,
    transform: [{ scale: badgeScale.value }],
  }));
  const bodyStyle = useAnimatedStyle(() => ({
    opacity: bodyOpacity.value,
    transform: [{ translateY: bodyY.value }],
  }));
  const ctaStyle = useAnimatedStyle(() => ({ opacity: ctaOpacity.value }));

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[styles.scoreWrap, badgeStyle]}>
            <View style={[styles.scoreBadge, { borderColor: color + "40", backgroundColor: color + "12" }]}>
              <Text style={[styles.scoreNumber, { color }]}>
                {score !== null ? score.toFixed(1) : "—"}
              </Text>
              <Text style={[styles.scoreDenom, { color: color + "99" }]}>/10</Text>
            </View>
            <Text style={styles.scoreSubtitle}>Your gut health score</Text>
          </Animated.View>

          <Animated.View style={bodyStyle}>
            <Text style={[styles.title, isSmallScreen && styles.titleTight]}>
              Here&apos;s what your score means.
            </Text>

            <View style={styles.bulletsBlock}>
              {bullets.map((b, i) => (
                <View key={i} style={styles.bulletRow}>
                  <Text style={[styles.bulletText, isSmallScreen && styles.bulletTextTight]}>{b}</Text>
                </View>
              ))}
            </View>

            <View style={styles.goodNewsCard}>
              <Text style={styles.goodNewsLabel}>The good news</Text>
              <Text style={[styles.goodNewsText, isSmallScreen && styles.goodNewsTextTight]}>
                Gutsy users with a score like yours typically see noticeable improvement within{" "}
                <Text style={styles.goodNewsAccent}>14 days</Text> of identifying their trigger foods.
              </Text>
            </View>

            <View style={styles.socialProofStrip}>
              <Text style={styles.socialProofText}>
                {"14,000+ additives analyzed · Personalized to your answers"}
              </Text>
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
          <OnboardingButton
            title="Start improving my score"
            onPress={() => router.push("/onboarding/social-proof" as Href)}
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
    alignItems: "center",
  },
  scoreWrap: {
    alignItems: "center",
    marginBottom: rs(Spacing.xxxl),
  },
  scoreBadge: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: rs(Spacing.xxl),
    paddingVertical: rs(Spacing.xl),
    borderRadius: rs(24),
    borderWidth: 2,
    gap: rs(4),
    marginBottom: rs(Spacing.md),
    ...Shadows.sm,
  },
  scoreNumber: {
    fontFamily: Fonts.scoreNumber,
    fontSize: rf(56),
    lineHeight: rf(64),
  },
  scoreDenom: {
    fontFamily: Fonts.body,
    fontSize: rf(22),
    marginBottom: rs(8),
  },
  scoreSubtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: "#6B7280",
    textAlign: "center",
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(26),
    color: "#2E2E2E",
    textAlign: "center",
    lineHeight: rf(34),
    marginBottom: rs(Spacing.xxl),
  },
  titleTight: {
    fontSize: rf(22),
    lineHeight: rf(30),
    marginBottom: rs(Spacing.xl),
  },
  bulletsBlock: {
    alignSelf: "stretch",
    gap: rs(Spacing.md),
    marginBottom: rs(Spacing.xxl),
  },
  bulletRow: {
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    paddingVertical: rs(Spacing.md),
    paddingHorizontal: rs(Spacing.lg),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    ...Shadows.sm,
  },
  bulletText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: "#2E2E2E",
    lineHeight: rf(21),
  },
  bulletTextTight: {
    fontSize: rf(13),
    lineHeight: rf(19),
  },
  goodNewsCard: {
    alignSelf: "stretch",
    backgroundColor: "#EAF3DE",
    borderRadius: rs(16),
    padding: rs(Spacing.xl),
    borderWidth: 1,
    borderColor: "#C8E0B0",
    marginBottom: rs(Spacing.xl),
  },
  goodNewsLabel: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(13),
    color: PRIMARY,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: rs(Spacing.sm),
  },
  goodNewsText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: "#2E2E2E",
    lineHeight: rf(22),
  },
  goodNewsTextTight: {
    fontSize: rf(13),
    lineHeight: rf(20),
  },
  goodNewsAccent: {
    fontFamily: Fonts.cardTitle,
    color: PRIMARY,
  },
  socialProofStrip: {
    alignSelf: "stretch",
    alignItems: "center",
    paddingVertical: rs(Spacing.md),
  },
  socialProofText: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#6B7280",
    textAlign: "center",
  },
  footer: {
    paddingTop: rs(OnboardingButtonBar.paddingTop),
    paddingHorizontal: rs(OnboardingButtonBar.paddingHorizontal),
  },
  cta: {
    ...Shadows.md,
  },
});
