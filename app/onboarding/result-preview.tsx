import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingFlagList, { type OnboardingFlagItem } from "@/components/onboarding/OnboardingFlagList";
import { Fonts, ScanResultColors, Spacing } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BG = ScanResultColors.background;

const LOCKED_FLAGS: OnboardingFlagItem[] = [
  {
    id: "allergy",
    icon: "lock-closed-outline",
    name: "Your allergies",
    detail: "Not checked yet",
    tone: "amber",
    pill: "Locked",
  },
  {
    id: "sensitivity",
    icon: "lock-closed-outline",
    name: "Your sensitivities",
    detail: "Not checked yet",
    tone: "amber",
    pill: "Locked",
  },
  { id: "goal", icon: "lock-closed-outline", name: "Your goal", detail: "Not set yet", tone: "amber", pill: "Locked" },
];

export default function ResultPreviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { scanned } = useLocalSearchParams<{ scanned?: string }>();
  const didScan = scanned === "1";

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.eyebrow}>{didScan ? "YOUR SCAN IS READY" : "LET'S GET PERSONAL"}</Text>
          <Text style={styles.title}>{didScan ? "That score is generic." : "Every score starts generic."}</Text>
          <Text style={styles.subtitle}>
            {didScan
              ? "What you just saw is what everyone sees. 6 quick questions and we'll re-score it for your body — allergies, sensitivities, and goal included."
              : "Scores only mean something once they're about you. 6 quick questions and every scan gets re-calculated for your body."}
          </Text>

          <OnboardingFlagList title="This score isn't about you yet" items={LOCKED_FLAGS} />
        </ScrollView>

        <LinearGradient
          colors={["rgba(248,249,246,0)", BG]}
          locations={[0, 0.35]}
          style={[styles.stickyBar, { paddingBottom: rs(16) + insets.bottom }]}
          pointerEvents="box-none"
        >
          <OnboardingCTA
            title="Make it about me"
            caption="6 quick questions · about 40 seconds"
            onPress={() => router.push("/onboarding/goal" as Href)}
          />
        </LinearGradient>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  safeArea: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: rs(Spacing.lg),
    paddingTop: rs(Spacing.xxxl),
    paddingBottom: rs(Spacing.massive) * 2,
    gap: rs(Spacing.lg),
  },
  eyebrow: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(12),
    color: ScanResultColors.primary,
    letterSpacing: 1.3,
    textTransform: "uppercase",
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(28),
    lineHeight: rf(34),
    color: ScanResultColors.textPrimary,
    letterSpacing: -0.5,
    marginTop: rs(4),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    lineHeight: rf(22),
    color: ScanResultColors.textSecondary,
    marginTop: rs(6),
  },
  stickyBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: rs(Spacing.lg),
    paddingTop: rs(28),
  },
});
