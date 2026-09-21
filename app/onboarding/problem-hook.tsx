import OnboardingButton from "@/components/onboarding/OnboardingButton";
import { Fonts, OnboardingButtonBar, Shadows, Spacing } from "@/constants/theme";
import { rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import React, { useEffect } from "react";
import { SafeAreaView, StatusBar, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PRIMARY = "#325C3A";

const STATS = [
  {
    icon: "flask-outline" as const,
    text: "Over 10,000 food additives are FDA-approved — most have never been tested long-term.",
  },
  {
    icon: "cart-outline" as const,
    text: "The average grocery cart contains 4+ ingredients linked to bloating or inflammation.",
  },
  {
    icon: "cube-outline" as const,
    text: '67% of "healthy" packaged foods contain at least one gut-disrupting compound.',
  },
];

export default function ProblemHookScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";

  const card0Opacity = useSharedValue(0);
  const card0Y = useSharedValue(20);
  const card1Opacity = useSharedValue(0);
  const card1Y = useSharedValue(20);
  const card2Opacity = useSharedValue(0);
  const card2Y = useSharedValue(20);
  const headlineOpacity = useSharedValue(0);
  const headlineY = useSharedValue(16);
  const ctaOpacity = useSharedValue(0);

  useEffect(() => {
    const ease = Easing.out(Easing.cubic);
    card0Opacity.value = withDelay(80, withTiming(1, { duration: 500, easing: ease }));
    card0Y.value = withDelay(80, withTiming(0, { duration: 500, easing: ease }));
    card1Opacity.value = withDelay(260, withTiming(1, { duration: 500, easing: ease }));
    card1Y.value = withDelay(260, withTiming(0, { duration: 500, easing: ease }));
    card2Opacity.value = withDelay(440, withTiming(1, { duration: 500, easing: ease }));
    card2Y.value = withDelay(440, withTiming(0, { duration: 500, easing: ease }));
    headlineOpacity.value = withDelay(680, withTiming(1, { duration: 500, easing: ease }));
    headlineY.value = withDelay(680, withTiming(0, { duration: 500, easing: ease }));
    ctaOpacity.value = withDelay(900, withTiming(1, { duration: 460 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const card0Style = useAnimatedStyle(() => ({
    opacity: card0Opacity.value,
    transform: [{ translateY: card0Y.value }],
  }));
  const card1Style = useAnimatedStyle(() => ({
    opacity: card1Opacity.value,
    transform: [{ translateY: card1Y.value }],
  }));
  const card2Style = useAnimatedStyle(() => ({
    opacity: card2Opacity.value,
    transform: [{ translateY: card2Y.value }],
  }));
  const headlineStyle = useAnimatedStyle(() => ({
    opacity: headlineOpacity.value,
    transform: [{ translateY: headlineY.value }],
  }));
  const ctaStyle = useAnimatedStyle(() => ({ opacity: ctaOpacity.value }));

  const cardStyles = [card0Style, card1Style, card2Style];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={[styles.eyebrow, isSmallScreen && styles.eyebrowTight]}>
            DID YOU KNOW?
          </Text>

          <View style={[styles.statsBlock, isSmallScreen && styles.statsBlockTight]}>
            {STATS.map((stat, i) => (
              <Animated.View key={i} style={[styles.statCard, cardStyles[i]]}>
                <View style={styles.statIcon}>
                  <Ionicons name={stat.icon} size={rf(18)} color={PRIMARY} />
                </View>
                <Text style={[styles.statText, isSmallScreen && styles.statTextTight]}>
                  {stat.text}
                </Text>
              </Animated.View>
            ))}
          </View>

          <Animated.View style={headlineStyle}>
            <Text style={[styles.headline, isSmallScreen && styles.headlineTight]}>
              Most people are eating things their body doesn&apos;t recognize.
            </Text>
          </Animated.View>
        </View>

        <Animated.View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, rs(OnboardingButtonBar.paddingBottom)) },
            ctaStyle,
          ]}
        >
          <OnboardingButton
            title="See what's in your food"
            onPress={() => router.push("/onboarding/scan" as Href)}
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
  content: {
    flex: 1,
    paddingHorizontal: rs(Spacing.xxl),
    paddingTop: rs(Spacing.xxxl),
    justifyContent: "center",
  },
  eyebrow: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(12),
    color: PRIMARY,
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: rs(Spacing.xxl),
    textAlign: "center",
  },
  eyebrowTight: {
    fontSize: rf(11),
    marginBottom: rs(Spacing.xl),
  },
  statsBlock: {
    gap: rs(Spacing.lg),
    marginBottom: rs(Spacing.xxxl),
  },
  statsBlockTight: {
    gap: rs(Spacing.md),
    marginBottom: rs(Spacing.xxl),
  },
  statCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    paddingVertical: rs(Spacing.lg),
    paddingHorizontal: rs(Spacing.xl),
    gap: rs(Spacing.md),
    ...Shadows.sm,
  },
  statIcon: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(18),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
  },
  statText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: "#2E2E2E",
    lineHeight: rf(21),
  },
  statTextTight: {
    fontSize: rf(13),
    lineHeight: rf(19),
  },
  headline: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(20),
    color: "#2E2E2E",
    lineHeight: rf(28),
    textAlign: "center",
    paddingHorizontal: rs(Spacing.sm),
  },
  headlineTight: {
    fontSize: rf(17),
    lineHeight: rf(25),
  },
  footer: {
    paddingTop: rs(OnboardingButtonBar.paddingTop),
    paddingHorizontal: rs(OnboardingButtonBar.paddingHorizontal),
  },
  cta: {
    ...Shadows.md,
  },
});
