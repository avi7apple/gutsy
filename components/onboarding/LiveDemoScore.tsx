import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { adjustmentAnswerLabel, DEMO_SCAN_PHOTO, getDemoAdjustments, getDemoScores } from "@/lib/onboarding-demo-scan";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { getScoreTier } from "@/lib/scan-result/risk-colors";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useRef } from "react";
import { AccessibilityInfo, Animated, Image, StyleSheet, Text, View } from "react-native";

interface LiveDemoScoreProps {
  /** Answers so far (null while loading). Only allergies and sensitivities move the score. */
  profile: OnboardingProfile | null;
}

/**
 * The bar from the demo scan, pinned above every question. Its score is the
 * real engine's output for the answers so far, so ticking "Soy" visibly drops
 * it: each answer shows what it powers.
 */
export default function LiveDemoScore({ profile }: LiveDemoScoreProps) {
  const { generic, personal } = useMemo(() => getDemoScores(profile), [profile]);
  const adjustments = useMemo(() => getDemoAdjustments(profile), [profile]);
  const tier = getScoreTier(personal);
  const changed = personal !== generic;

  const bump = useRef(new Animated.Value(1)).current;
  const lastScore = useRef(personal);
  const loaded = useRef(false);
  useEffect(() => {
    // The saved answers arriving isn't a change the user made: take that score silently.
    if (!loaded.current) {
      if (profile) loaded.current = true;
      lastScore.current = personal;
      return;
    }
    if (lastScore.current === personal) return;
    const dropped = personal < lastScore.current;
    lastScore.current = personal;
    if (process.env.EXPO_OS === "ios") {
      void Haptics.notificationAsync(
        dropped ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success,
      );
    }
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return;
      bump.setValue(1.18);
      Animated.spring(bump, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
    });
  }, [bump, personal, profile]);

  const names = adjustments.map(adjustmentAnswerLabel);
  const list = `${names.slice(0, 2).join(", ")}${names.length > 2 ? ` +${names.length - 2}` : ""}`;
  const detail =
    adjustments.length === 0
      ? `${generic} for most people. Yours next.`
      : `${list[0].toUpperCase()}${list.slice(1)} · −${generic - personal} for you`;

  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`Your protein bar: ${personal} out of 100${changed ? `, down from ${generic}` : ""}`}
    >
      <Image source={DEMO_SCAN_PHOTO} style={styles.thumb} resizeMode="cover" />
      <View style={styles.text}>
        <Text style={styles.eyebrow}>THE SAMPLE BAR</Text>
        <Text style={[styles.detail, changed && styles.detailChanged]} numberOfLines={1}>
          {detail}
        </Text>
      </View>
      {changed ? <Text style={styles.was}>{generic}</Text> : null}
      <Animated.View
        style={[styles.score, { backgroundColor: tier.bg, borderColor: tier.accent, transform: [{ scale: bump }] }]}
      >
        <Text style={[styles.scoreText, { color: tier.text }]}>{personal}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    padding: rs(10),
    paddingRight: rs(12),
    borderRadius: rs(18),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    shadowColor: "#1F3A26",
    shadowOpacity: 0.06,
    shadowRadius: rp(12),
    shadowOffset: { width: 0, height: rp(4) },
    elevation: 2,
  },
  thumb: {
    width: rs(40),
    height: rs(48),
    borderRadius: rs(8),
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(10),
    letterSpacing: rp(0.8),
    color: ScanResultColors.textSecondary,
  },
  detail: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(13),
    lineHeight: rf(17),
    color: ScanResultColors.textPrimary,
    marginTop: rs(2),
  },
  detailChanged: {
    color: ScanResultColors.riskRedText,
  },
  was: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: ScanResultColors.textMuted,
    textDecorationLine: "line-through",
  },
  score: {
    width: rs(46),
    height: rs(46),
    borderRadius: rs(23),
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreText: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(18),
  },
});
