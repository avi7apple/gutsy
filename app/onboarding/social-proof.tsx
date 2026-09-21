import OnboardingButton from "@/components/onboarding/OnboardingButton";
import { Fonts, OnboardingButtonBar, Shadows, Spacing } from "@/constants/theme";
import { rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import { getOnboardingProfile } from "@/lib/onboarding-storage";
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
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PRIMARY = "#325C3A";

type ValueCard = {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  headline: string;
  body: string;
};

const DEFAULT_CARDS: ValueCard[] = [
  {
    icon: "flask-outline",
    headline: "14,000+ additives decoded",
    body: "Every ingredient on the label is cross-referenced against a comprehensive additive database — not just the ones with scary names.",
  },
  {
    icon: "person-outline",
    headline: "Personalized to your body",
    body: "Your goal, your triggers, your digestion profile. Every scan score is calculated for you, not for the average person.",
  },
  {
    icon: "swap-horizontal-outline",
    headline: "Better alternatives, instantly",
    body: "When a product doesn't score well, Gutsy finds a cleaner swap in the same category — so you never have to guess.",
  },
];

const GOAL_CARDS: Record<string, ValueCard[]> = {
  "Reduce bloating": [
    {
      icon: "alert-circle-outline",
      headline: "Bloat triggers flagged automatically",
      body: "Emulsifiers, gums, and seed oils are highlighted on every scan — the ones most commonly linked to bloating.",
    },
    ...DEFAULT_CARDS.slice(1),
  ],
  "More energy": [
    {
      icon: "flash-outline",
      headline: "Hidden sugar spikes exposed",
      body: "Maltodextrin, HFCS, and high-glycemic fillers are flagged so you can avoid the post-meal crash cycle.",
    },
    ...DEFAULT_CARDS.slice(1),
  ],
  "Clear skin": [
    {
      icon: "sunny-outline",
      headline: "Inflammatory additives highlighted",
      body: "Artificial dyes, carrageenan, and other additives linked to inflammatory responses are surfaced first.",
    },
    ...DEFAULT_CARDS.slice(1),
  ],
};

function getCards(goal: string | null | undefined): ValueCard[] {
  if (!goal) return DEFAULT_CARDS;
  for (const [key, cards] of Object.entries(GOAL_CARDS)) {
    if (goal.toLowerCase().includes(key.toLowerCase().split(" ")[0])) {
      return cards;
    }
  }
  return DEFAULT_CARDS;
}

function ValuePropCard({ card, delay }: { card: ValueCard; delay: number }) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(18);

  useEffect(() => {
    opacity.value = withDelay(delay, withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }));
    translateY.value = withDelay(delay, withTiming(0, { duration: 500, easing: Easing.out(Easing.cubic) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={[styles.card, animStyle]}>
      <View style={styles.cardIcon}>
        <Ionicons name={card.icon} size={rf(18)} color={PRIMARY} />
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.cardHeadline}>{card.headline}</Text>
        <Text style={styles.cardText}>{card.body}</Text>
      </View>
    </Animated.View>
  );
}

export default function SocialProofScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";
  const [goal, setGoal] = useState<string | null>(null);

  useEffect(() => {
    getOnboardingProfile().then((p) => {
      if (p?.goal) setGoal(p.goal);
    });
  }, []);

  const cards = getCards(goal);

  const headerOpacity = useSharedValue(0);
  const headerY = useSharedValue(16);
  const ctaOpacity = useSharedValue(0);

  useEffect(() => {
    headerOpacity.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.ease) });
    headerY.value = withTiming(0, { duration: 480, easing: Easing.out(Easing.ease) });
    ctaOpacity.value = withDelay(900, withTiming(1, { duration: 460 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const headerStyle = useAnimatedStyle(() => ({
    opacity: headerOpacity.value,
    transform: [{ translateY: headerY.value }],
  }));
  const ctaStyle = useAnimatedStyle(() => ({ opacity: ctaOpacity.value }));

  const handleContinue = () => {
    void saveLocalPaywallFunnelStep("try_free");
    router.push("/try-free" as Href);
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
          <Animated.View style={[styles.headerBlock, headerStyle]}>
            <Text style={styles.eyebrow}>WHAT YOU GET</Text>
            <Text style={[styles.title, isSmallScreen && styles.titleTight]}>
              {goal
                ? `Built for your goal: ${goal.toLowerCase()}.`
                : "Everything in one scan."}
            </Text>
          </Animated.View>

          <View style={styles.cards}>
            {cards.map((card, i) => (
              <ValuePropCard key={card.headline} card={card} delay={120 + i * 180} />
            ))}
          </View>

          <View style={styles.trialStrip}>
            <Text style={styles.trialText}>{"Free for 3 days. No payment due now."}</Text>
          </View>
        </ScrollView>

        <Animated.View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, rs(OnboardingButtonBar.paddingBottom)) },
            ctaStyle,
          ]}
        >
          <OnboardingButton
            title="Start my free trial"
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
  headerBlock: {
    marginBottom: rs(Spacing.xxl),
  },
  eyebrow: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(12),
    color: PRIMARY,
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: rs(Spacing.sm),
    textAlign: "center",
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(26),
    color: "#2E2E2E",
    lineHeight: rf(34),
    textAlign: "center",
  },
  titleTight: {
    fontSize: rf(22),
    lineHeight: rf(30),
  },
  cards: {
    gap: rs(Spacing.lg),
    marginBottom: rs(Spacing.xxl),
  },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: rs(Spacing.lg),
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    padding: rs(Spacing.xl),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    ...Shadows.sm,
  },
  cardIcon: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(18),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
  },
  cardBody: {
    flex: 1,
  },
  cardHeadline: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: "#2E2E2E",
    marginBottom: rs(Spacing.xs),
    lineHeight: rf(21),
  },
  cardText: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#6B7280",
    lineHeight: rf(20),
  },
  trialStrip: {
    alignItems: "center",
    paddingVertical: rs(Spacing.md),
  },
  trialText: {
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
