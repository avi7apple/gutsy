import { DiscoverProductThumbnail } from "@/components/discover/DiscoverProductThumbnail";
import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { track } from "@/lib/analytics";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import {
  DEMO_SCAN_PHOTO,
  getDemoScores,
  getDemoSwap,
} from "@/lib/onboarding-demo-scan";
import {
  getOnboardingProfile,
  type OnboardingProfile,
} from "@/lib/onboarding-storage";
import { getScoreTier } from "@/lib/scan-result/risk-colors";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeInDown,
  ReduceMotion,
  useReducedMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BG = "#FAF8F3";
const COUNT_UP_MS = 900;

const NEXT_STEPS = [
  "Scan five things from your kitchen",
  "See which ingredients get flagged for you",
  "Find a better pick for the ones that score low",
];

/** Counts from `from` to `to` once both are known, so the jump is felt rather than read. */
function useCountUp(from: number, to: number | null) {
  const reduceMotion = useReducedMotion();
  const [value, setValue] = useState(from);

  useEffect(() => {
    if (to === null) return;
    if (reduceMotion) {
      setValue(to);
      return;
    }
    let frame = 0;
    const started = Date.now();
    const tick = () => {
      const progress = Math.min((Date.now() - started) / COUNT_UP_MS, 1);
      const eased = 1 - (1 - progress) ** 3;
      setValue(Math.round(from + (to - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [from, to, reduceMotion]);

  return value;
}

function ScoreCircle({ score, tierScore }: { score: number; tierScore?: number }) {
  const tier = getScoreTier(tierScore ?? score);
  return (
    <View style={[styles.score, { backgroundColor: tier.bg, borderColor: tier.accent }]}>
      <Text style={[styles.scoreText, { color: tier.text }]}>{score}</Text>
    </View>
  );
}

/**
 * Proof of the part people pay for: the bar they just saw, next to a real
 * product that suits them better. Scores come from the same engine as a scan.
 */
export default function YourSwapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);

  // Re-read on every focus: going back to change an answer must not leave a stale swap here.
  useFocusEffect(
    useCallback(() => {
      getOnboardingProfile().then(setProfile);
    }, []),
  );

  const scores = useMemo(() => getDemoScores(profile), [profile]);
  const swap = useMemo(() => (profile ? getDemoSwap(profile) : null), [profile]);
  const swapScore = swap ? Math.round(swap.scores.gut_score) : null;
  const shownSwapScore = useCountUp(scores.personal, swapScore);

  const handleScan = () => {
    track("first_scan_started", { has_swap: Boolean(swap) });
    router.push("/onboarding/scan" as Href);
  };

  const handleSkip = () => {
    track("first_scan_skipped", { from: "swap" });
    router.push("/try-free" as Href);
  };

  const enter = (delay: number) =>
    FadeInDown.delay(delay).duration(420).reduceMotion(ReduceMotion.System);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + rs(6) }]}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={rf(24)} color="#2E2E2E" />
        </Pressable>

        <Animated.View entering={enter(0)} style={styles.head}>
          <Text style={styles.title}>{swap ? "Your bar, swapped." : "Now try your own food."}</Text>
          <Text style={styles.subtitle}>
            {swap
              ? "A real product that fits you better."
              : "None of our sample bars beat this one for you. Your kitchen is the real test."}
          </Text>
        </Animated.View>

        {profile && swap ? (
          <Animated.View entering={enter(120)} style={styles.compare}>
            <View style={styles.half}>
              <Image source={DEMO_SCAN_PHOTO} style={styles.photo} resizeMode="contain" />
              <ScoreCircle score={scores.personal} />
              <Text style={styles.productName} numberOfLines={2}>
                Protein bar
              </Text>
              <Text style={styles.productNote}>Nature Valley</Text>
            </View>
            <View style={styles.arrow}>
              <Ionicons name="arrow-forward" size={rf(16)} color="#FFFFFF" />
            </View>
            <View style={styles.half}>
              <DiscoverProductThumbnail
                barcode={swap.product.barcode ?? ""}
                name={swap.product.name ?? ""}
                brand={swap.product.brand ?? undefined}
                imageUrl={swap.product.imageUrl ?? undefined}
                style={[styles.photo, styles.swapPhoto]}
                contentFit="contain"
                transition={160}
              />
              <ScoreCircle score={shownSwapScore} tierScore={swapScore ?? undefined} />
              <Text style={styles.productName} numberOfLines={2}>
                {swap.product.name}
              </Text>
              <Text style={styles.productNote} numberOfLines={1}>
                {swap.product.brand ?? "Your swap"}
              </Text>
            </View>
          </Animated.View>
        ) : null}

        {swap?.whyBetter ? (
          <Animated.View entering={enter(240)} style={styles.why}>
            <Ionicons name="checkmark-circle" size={rf(20)} color="#325C3A" />
            <Text style={styles.whyText}>{swap.whyBetter}</Text>
          </Animated.View>
        ) : null}

        <Animated.View entering={enter(340)} style={styles.next}>
          <Text style={styles.nextTitle}>What to do next</Text>
          {NEXT_STEPS.map((step, index) => (
            <View key={step} style={styles.nextRow}>
              <View style={styles.nextNumber}>
                <Text style={styles.nextNumberText}>{index + 1}</Text>
              </View>
              <Text style={styles.nextText}>{step}</Text>
            </View>
          ))}
        </Animated.View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: rs(10) + insets.bottom }]}>
        <OnboardingCTA title="Scan something from your kitchen" onPress={handleScan} />
        <Pressable onPress={handleSkip} hitSlop={8} style={styles.skip} accessibilityRole="button">
          <Text style={styles.skipText}>Skip for now</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  content: { paddingHorizontal: rs(20), paddingBottom: rs(20), gap: rs(16) },
  back: { width: rs(32), height: rs(32), justifyContent: "center", marginLeft: rs(-6) },
  head: { gap: rs(6) },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(32),
    lineHeight: rf(38),
    letterSpacing: rp(-0.8),
    color: "#2E2E2E",
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(16),
    lineHeight: rf(23),
    color: ScanResultColors.textSecondary,
  },
  compare: {
    flexDirection: "row",
    alignItems: "stretch",
    paddingVertical: rs(16),
    paddingHorizontal: rs(10),
    borderRadius: rs(24),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
  },
  half: { flex: 1, minWidth: 0, alignItems: "center", gap: rs(6), paddingHorizontal: rs(6) },
  photo: { width: "100%", height: rs(128), borderRadius: rs(12) },
  swapPhoto: { backgroundColor: "transparent" },
  arrow: {
    position: "absolute",
    alignSelf: "center",
    left: "50%",
    top: rs(62),
    marginLeft: rs(-15),
    width: rs(30),
    height: rs(30),
    borderRadius: rs(15),
    backgroundColor: "#325C3A",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  score: {
    width: rs(54),
    height: rs(54),
    borderRadius: rs(27),
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
    marginTop: rs(-20),
  },
  scoreText: { fontFamily: Fonts.pageTitle, fontSize: rf(20) },
  productName: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    lineHeight: rf(18),
    textAlign: "center",
    color: "#2E2E2E",
  },
  productNote: {
    fontFamily: Fonts.body,
    fontSize: rf(12.5),
    textAlign: "center",
    color: ScanResultColors.textSecondary,
  },
  why: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    padding: rs(14),
    borderRadius: rs(16),
    backgroundColor: "#F0F2E8",
  },
  whyText: {
    flex: 1,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14.5),
    lineHeight: rf(20),
    color: "#325C3A",
  },
  next: { gap: rs(10), paddingTop: rs(4) },
  nextTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(17), color: "#2E2E2E" },
  nextRow: { flexDirection: "row", alignItems: "center", gap: rs(10) },
  nextNumber: {
    width: rs(24),
    height: rs(24),
    borderRadius: rs(12),
    backgroundColor: "#F0F2E8",
    alignItems: "center",
    justifyContent: "center",
  },
  nextNumberText: { fontFamily: Fonts.cardTitle, fontSize: rf(12.5), color: "#325C3A" },
  nextText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(15),
    lineHeight: rf(21),
    color: "#2E2E2E",
  },
  footer: {
    paddingHorizontal: rs(20),
    paddingTop: rs(10),
    backgroundColor: BG,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ScanResultColors.border,
  },
  skip: { alignItems: "center", paddingTop: rs(12), paddingBottom: rs(4) },
  skipText: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ScanResultColors.textSecondary },
});
