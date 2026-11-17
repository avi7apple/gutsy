import { Fonts, ScanResultColors } from "@/constants/theme";
import { track } from "@/lib/analytics";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Modal } from "@/components/FramedModal";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const FACTS = [
  {
    icon: "document-text-outline" as const,
    title: "It starts with the label",
    body: "We read the product's ingredients and nutrition facts, mainly from Open Food Facts, a public food database.",
  },
  {
    icon: "analytics-outline" as const,
    title: "Then we score what's in it",
    body: "The score weighs additives, sugars, oils and how processed the food is. Every flag names the ingredient behind it.",
  },
  {
    icon: "person-outline" as const,
    title: "Your answers change it",
    body: "Anything on your allergy or sensitivity list takes points off, so the same food can score differently for you.",
  },
  {
    icon: "shield-checkmark-outline" as const,
    title: "Recalls come from the FDA",
    body: "We match products against FDA recall records and show you any we find.",
  },
];

/** Plain facts about the score, for people who want to know before they trust it. */
export function HowScoresLink({ source, tone = "light" }: { source: string; tone?: "light" | "dark" }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const progress = useSharedValue(0);

  // The backdrop fades in place and only the sheet slides; Modal's own "slide" moved the backdrop too.
  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - progress.value) * height }] }));

  const show = () => {
    track("how_scores_work_opened", { source });
    progress.value = 0;
    setOpen(true);
    progress.value = withTiming(1, {
      duration: reduceMotion ? 0 : 380,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  };

  const hide = () => {
    progress.value = withTiming(
      0,
      { duration: reduceMotion ? 0 : 240, easing: Easing.bezier(0.4, 0, 0.6, 1) },
      (finished) => {
        if (finished) runOnJS(setOpen)(false);
      },
    );
  };

  return (
    <>
      <Pressable onPress={show} hitSlop={8} accessibilityRole="button">
        <Text style={[styles.link, tone === "dark" && styles.linkDark]}>How scores work</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={hide}>
        <Animated.View style={[styles.scrim, scrimStyle]}>
          <Pressable style={styles.fill} onPress={hide} accessibilityLabel="Close" />
        </Animated.View>
        <Animated.View style={[styles.sheet, { paddingBottom: rs(20) + insets.bottom }, sheetStyle]}>
          <View style={styles.handle} />
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <Text style={styles.title}>How your score is made</Text>
            {FACTS.map((fact) => (
              <View key={fact.title} style={styles.row}>
                <View style={styles.icon}>
                  <Ionicons name={fact.icon} size={rf(18)} color="#325C3A" />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{fact.title}</Text>
                  <Text style={styles.rowBody}>{fact.body}</Text>
                </View>
              </View>
            ))}
            <Text style={styles.limits}>
              Gutsy gives information about food labels. It isn&apos;t medical advice, and product data can be
              incomplete, so check the package if an allergy is serious.
            </Text>
          </ScrollView>
          <Pressable style={styles.done} onPress={hide} accessibilityRole="button">
            <Text style={styles.doneText}>Got it</Text>
          </Pressable>
        </Animated.View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  link: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(13),
    color: ScanResultColors.textSecondary,
    textDecorationLine: "underline",
    textAlign: "center",
  },
  linkDark: { color: "#325C3A" },
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(20,28,22,0.45)" },
  fill: { flex: 1 },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: "82%",
    backgroundColor: "#FAF8F3",
    borderTopLeftRadius: rs(26),
    borderTopRightRadius: rs(26),
    paddingHorizontal: rs(24),
    paddingTop: rs(10),
  },
  handle: {
    alignSelf: "center",
    width: rs(38),
    height: rs(5),
    borderRadius: rs(3),
    backgroundColor: "#D9DDD3",
    marginBottom: rs(14),
  },
  content: { gap: rs(16), paddingBottom: rs(16) },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(24), letterSpacing: rp(-0.5), color: "#2E2E2E" },
  row: { flexDirection: "row", gap: rs(12) },
  icon: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(12),
    backgroundColor: "#F0F2E8",
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1, minWidth: 0, gap: rs(2) },
  rowTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: "#2E2E2E" },
  rowBody: { fontFamily: Fonts.body, fontSize: rf(14), lineHeight: rf(20), color: ScanResultColors.textSecondary },
  limits: { fontFamily: Fonts.body, fontSize: rf(12.5), lineHeight: rf(18), color: ScanResultColors.textSecondary },
  done: {
    height: rs(52),
    borderRadius: rs(26),
    backgroundColor: "#325C3A",
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: { fontFamily: Fonts.cardTitle, fontSize: rf(16), color: "#FFFFFF" },
});
