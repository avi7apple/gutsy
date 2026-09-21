import OnboardingButton from "@/components/onboarding/OnboardingButton";
import { Fonts, OnboardingButtonBar, Shadows, Spacing } from "@/constants/theme";
import { rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import React, { useEffect } from "react";
import { SafeAreaView, StatusBar, StyleSheet, Text, View } from "react-native";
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

const SCANNED_POINTS = [
  { icon: "scan-outline" as const, text: "Unlocks your full scan results" },
  { icon: "create-outline" as const, text: "Personalized to your exact health goal" },
  { icon: "time-outline" as const, text: "Takes under 60 seconds" },
];

const SKIP_POINTS = [
  { icon: "create-outline" as const, text: "Personalized to your exact health goal" },
  { icon: "time-outline" as const, text: "Takes under 60 seconds" },
  { icon: "stats-chart-outline" as const, text: "Smarter scores for every food you scan" },
];

export default function PersonalizeIntroScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";
  const { scanned } = useLocalSearchParams<{ scanned?: string }>();
  const didScan = scanned === "1";

  const badgeOpacity = useSharedValue(0);
  const badgeScale = useSharedValue(0.8);
  const textOpacity = useSharedValue(0);
  const textTranslateY = useSharedValue(20);
  const pointsOpacity = useSharedValue(0);
  const pointsTranslateY = useSharedValue(20);
  const ctaOpacity = useSharedValue(0);

  useEffect(() => {
    badgeOpacity.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.ease) });
    badgeScale.value = withSpring(1, { damping: 12, stiffness: 110 });
    textOpacity.value = withDelay(200, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
    textTranslateY.value = withDelay(200, withSpring(0, { damping: 16, stiffness: 110 }));
    pointsOpacity.value = withDelay(360, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
    pointsTranslateY.value = withDelay(360, withSpring(0, { damping: 16, stiffness: 110 }));
    ctaOpacity.value = withDelay(540, withTiming(1, { duration: 460 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const badgeStyle = useAnimatedStyle(() => ({
    opacity: badgeOpacity.value,
    transform: [{ scale: badgeScale.value }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [{ translateY: textTranslateY.value }],
  }));
  const pointsStyle = useAnimatedStyle(() => ({
    opacity: pointsOpacity.value,
    transform: [{ translateY: pointsTranslateY.value }],
  }));
  const ctaStyle = useAnimatedStyle(() => ({ opacity: ctaOpacity.value }));

  const points = didScan ? SCANNED_POINTS : SKIP_POINTS;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Animated.View style={[styles.badge, badgeStyle]}>
            <Ionicons
              name={didScan ? "scan-outline" : "sparkles"}
              size={rf(40)}
              color={PRIMARY}
            />
          </Animated.View>

          <Animated.View style={textStyle}>
            <Text style={[styles.eyebrow, isSmallScreen && styles.eyebrowTight]}>
              {didScan ? "YOUR SCAN IS READY" : "LET'S GET PERSONAL"}
            </Text>
            <Text style={[styles.title, isSmallScreen && styles.titleTight]}>
              {didScan ? "Unlock your full analysis." : "Your gut profile starts here."}
            </Text>
            <Text style={[styles.subtitle, isSmallScreen && styles.subtitleTight]}>
              {didScan
                ? "Answer 6 quick questions and we'll show you exactly what that product means for YOUR body — not generic advice."
                : "6 quick questions so every scan you run is analyzed for YOUR body, not a generic average."}
            </Text>
          </Animated.View>

          <Animated.View style={[styles.points, pointsStyle]}>
            {points.map((p) => (
              <View key={p.text} style={styles.point}>
                <View style={styles.pointIcon}>
                  <Ionicons name={p.icon} size={rf(18)} color={PRIMARY} />
                </View>
                <Text style={[styles.pointText, isSmallScreen && styles.pointTextTight]}>
                  {p.text}
                </Text>
              </View>
            ))}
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
            title={didScan ? "Personalize my results" : "Build my profile"}
            onPress={() => router.push("/onboarding/goal" as Href)}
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
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    width: rs(96),
    height: rs(96),
    borderRadius: rs(48),
    backgroundColor: "#E6EFE9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: rs(Spacing.xxl),
  },
  eyebrow: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(12),
    color: "#325C3A",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    textAlign: "center",
    marginBottom: rs(Spacing.sm),
  },
  eyebrowTight: {
    fontSize: rf(10),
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
    marginTop: rs(Spacing.md),
    paddingHorizontal: rs(Spacing.sm),
  },
  subtitleTight: {
    fontSize: rf(13),
    lineHeight: rf(20),
  },
  points: {
    alignSelf: "stretch",
    gap: rs(Spacing.lg),
    marginTop: rs(Spacing.massive),
  },
  point: {
    flexDirection: "row",
    alignItems: "center",
  },
  pointIcon: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(10),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
    marginRight: rs(Spacing.lg),
  },
  pointText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: "#2E2E2E",
    lineHeight: rf(20),
  },
  pointTextTight: {
    fontSize: rf(13),
    lineHeight: rf(18),
  },
  footer: {
    paddingTop: rs(OnboardingButtonBar.paddingTop),
    paddingHorizontal: rs(OnboardingButtonBar.paddingHorizontal),
  },
  cta: {
    ...Shadows.md,
  },
});
