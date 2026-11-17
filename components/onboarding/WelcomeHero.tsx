import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import {
  DEMO_SCAN_PHOTO,
  DEMO_SCAN_PHOTO_ASPECT,
  getDemoScores,
} from "@/lib/onboarding-demo-scan";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { getScoreTier } from "@/lib/scan-result/risk-colors";
import React, { useMemo } from "react";
import { Image, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeInDown, FadeInUp, ReduceMotion } from "react-native-reanimated";

function ScoreTag({ label, score, style }: { label: string; score: number; style: object }) {
  const tier = getScoreTier(score);
  return (
    <View style={[styles.tag, style]}>
      <View style={[styles.tagScore, { backgroundColor: tier.bg, borderColor: tier.accent }]}>
        <Text style={[styles.tagScoreText, { color: tier.text }]}>{score}</Text>
      </View>
      <Text style={styles.tagLabel}>{label}</Text>
    </View>
  );
}

/**
 * The product's whole idea in one picture: one real bar, two real scores from
 * the live score engine. Built from code, so it can never drift from the app
 * the way a marketing screenshot does.
 */
export default function WelcomeHero() {
  const { height } = useWindowDimensions();
  const scores = useMemo(
    () => getDemoScores({ allergies: ["milk"], sensitivities: [] } as unknown as OnboardingProfile),
    [],
  );
  const photoHeight = Math.min(height * 0.36, rs(330));
  const photoWidth = photoHeight * DEMO_SCAN_PHOTO_ASPECT;

  return (
    <View style={styles.root}>
      <Animated.View
        entering={FadeInDown.duration(520).reduceMotion(ReduceMotion.System)}
        style={styles.copy}
      >
        <Text style={styles.title}>
          Same food.{"\n"}
          <Text style={styles.titleAccent}>Different score for you.</Text>
        </Text>
        <Text style={styles.subtitle}>
          Scan what you buy. Gutsy checks every label against your allergies and sensitivities.
        </Text>
      </Animated.View>

      <View style={styles.stage}>
        <Animated.View entering={FadeInUp.delay(160).duration(560).reduceMotion(ReduceMotion.System)}>
          <View style={[styles.photoCard, { width: photoWidth, height: photoHeight }]}>
            <Image source={DEMO_SCAN_PHOTO} style={styles.photo} resizeMode="cover" />
          </View>
        </Animated.View>
        <Animated.View
          entering={FadeInDown.delay(620).duration(420).reduceMotion(ReduceMotion.System)}
          style={styles.tags}
        >
          <ScoreTag label="For most people" score={scores.generic} style={styles.tagLeft} />
          <ScoreTag label="With a milk allergy" score={scores.personal} style={styles.tagRight} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "center", paddingHorizontal: rs(24), gap: rs(28) },
  copy: { gap: rs(10), alignItems: "center" },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(33),
    lineHeight: rf(39),
    letterSpacing: rp(-1),
    textAlign: "center",
    color: "#2E2E2E",
  },
  titleAccent: { color: "#325C3A" },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(16),
    lineHeight: rf(23),
    textAlign: "center",
    color: ScanResultColors.textSecondary,
  },
  stage: { alignItems: "center" },
  photoCard: {
    borderRadius: rs(20),
    backgroundColor: "#FFFFFF",
    shadowColor: "#1F3A26",
    shadowOpacity: 0.18,
    shadowRadius: rp(26),
    shadowOffset: { width: 0, height: rp(14) },
    elevation: 8,
  },
  photo: { width: "100%", height: "100%", borderRadius: rs(20) },
  tags: { flexDirection: "row", gap: rs(10), marginTop: rs(-30), alignSelf: "stretch", justifyContent: "center" },
  tag: {
    flex: 1,
    maxWidth: rs(172),
    flexDirection: "row",
    alignItems: "center",
    gap: rs(9),
    padding: rs(9),
    borderRadius: rs(18),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    shadowColor: "#1F3A26",
    shadowOpacity: 0.1,
    shadowRadius: rp(14),
    shadowOffset: { width: 0, height: rp(6) },
    elevation: 3,
  },
  tagLeft: {},
  tagRight: {},
  tagScore: {
    width: rs(42),
    height: rs(42),
    borderRadius: rs(21),
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  tagScoreText: { fontFamily: Fonts.pageTitle, fontSize: rf(16) },
  tagLabel: {
    flex: 1,
    minWidth: 0,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(12.5),
    lineHeight: rf(16),
    color: "#2E2E2E",
  },
});
