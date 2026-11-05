import OnboardingButton from "@/components/onboarding/OnboardingButton";
import { Fonts, OnboardingButtonBar, Shadows, Spacing } from "@/constants/theme";
import { rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import React, { useEffect } from "react";
import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PRIMARY = "#325C3A";
const ACCENT = "#8EB66D";

const SCANNER_SIZE = 122;
const BRACKET_LENGTH = 19;
const BRACKET_STROKE = 2.5;

const VALUE_PROPS = [
  {
    icon: "barcode-outline" as const,
    title: "Scan any barcode",
    description: "Instant lookup for packaged foods, drinks, and snacks.",
  },
  {
    icon: "camera-outline" as const,
    title: "No barcode? Use photo mode",
    description: "Scan the package front, ingredients, and nutrition label in 3 steps.",
  },
  {
    icon: "flask-outline" as const,
    title: "Decode every ingredient",
    description: "Additives, seed oils, hidden sugars, and processing level.",
  },
  {
    icon: "pulse-outline" as const,
    title: "See your personal impact",
    description: "How it may affect your body, plus healthier swaps. 8 in 10 users find an ingredient to cut on their first scan.",
  },
];

export default function ScanPrimerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";
  const isCompactScreen = breakpoint === "small" || breakpoint === "medium";

  const scannerSize = isSmallScreen ? rs(SCANNER_SIZE * 0.9) : rs(SCANNER_SIZE);
  const scanLineTravel = scannerSize - rs(Spacing.lg);

  const headerOpacity = useSharedValue(0);
  const scannerOpacity = useSharedValue(0);
  const scannerScale = useSharedValue(0.9);
  const scanLineY = useSharedValue(0);
  const pulseOpacity = useSharedValue(0.18);
  const row1 = useSharedValue(0);
  const row2 = useSharedValue(0);
  const row3 = useSharedValue(0);
  const row4 = useSharedValue(0);
  const ctaOpacity = useSharedValue(0);

  useEffect(() => {
    headerOpacity.value = withTiming(1, { duration: 450, easing: Easing.out(Easing.ease) });
    scannerOpacity.value = withDelay(120, withTiming(1, { duration: 450 }));
    scannerScale.value = withDelay(120, withSpring(1, { damping: 13, stiffness: 110 }));

    scanLineY.value = withDelay(
      300,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 1700, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
    pulseOpacity.value = withDelay(
      300,
      withRepeat(
        withSequence(
          withTiming(0.4, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.15, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );

    row1.value = withDelay(360, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
    row2.value = withDelay(480, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
    row3.value = withDelay(600, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
    row4.value = withDelay(720, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
    ctaOpacity.value = withDelay(860, withTiming(1, { duration: 460 }));
    // Run entrance once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const headerStyle = useAnimatedStyle(() => ({ opacity: headerOpacity.value }));
  const scannerStyle = useAnimatedStyle(() => ({
    opacity: scannerOpacity.value,
    transform: [{ scale: scannerScale.value }],
  }));
  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulseOpacity.value }));
  const scanLineStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanLineY.value * scanLineTravel }],
  }));
  const row1Style = useAnimatedStyle(() => ({
    opacity: row1.value,
    transform: [{ translateX: (1 - row1.value) * 16 }],
  }));
  const row2Style = useAnimatedStyle(() => ({
    opacity: row2.value,
    transform: [{ translateX: (1 - row2.value) * 16 }],
  }));
  const row3Style = useAnimatedStyle(() => ({
    opacity: row3.value,
    transform: [{ translateX: (1 - row3.value) * 16 }],
  }));
  const row4Style = useAnimatedStyle(() => ({
    opacity: row4.value,
    transform: [{ translateX: (1 - row4.value) * 16 }],
  }));
  const ctaStyle = useAnimatedStyle(() => ({ opacity: ctaOpacity.value }));

  const rowStyles = [row1Style, row2Style, row3Style, row4Style];

  const handleScan = () => {
    router.push("/onboarding/scan" as Href);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <Animated.View style={[styles.header, headerStyle]}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="arrow-back" size={24} color="#2E2E2E" />
          </TouchableOpacity>
        </Animated.View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            isCompactScreen ? styles.scrollContentCompact : undefined,
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[styles.scannerWrap, scannerStyle]}>
            <Animated.View
              style={[
                styles.pulse,
                { width: scannerSize + rs(22), height: scannerSize + rs(22), borderRadius: rs(24) },
                pulseStyle,
              ]}
            />
            <View style={[styles.scanner, { width: scannerSize, height: scannerSize }]}>
              <View style={[styles.bracket, styles.bracketTL]} />
              <View style={[styles.bracket, styles.bracketTR]} />
              <View style={[styles.bracket, styles.bracketBL]} />
              <View style={[styles.bracket, styles.bracketBR]} />
              <Animated.View style={[styles.scanLine, { width: scannerSize - rs(Spacing.lg) }, scanLineStyle]} />
              <Ionicons name="barcode-outline" size={rf(40)} color={PRIMARY} />
            </View>
          </Animated.View>

          <Text style={[styles.title, isSmallScreen ? styles.titleTight : undefined]}>
            What are you actually eating?
          </Text>
          <Text style={[styles.subtitle, isSmallScreen ? styles.subtitleTight : undefined]}>
            The average grocery cart contains 4+ ingredients linked to bloating, inflammation, or hidden sugars.
          </Text>

          <View style={[styles.rows, isCompactScreen ? styles.rowsCompact : undefined]}>
            {VALUE_PROPS.map((item, i) => (
              <Animated.View key={item.title} style={[styles.row, rowStyles[i]]}>
                <View style={styles.rowIcon}>
                  <Ionicons name={item.icon} size={rf(18)} color={PRIMARY} />
                </View>
                <View style={styles.rowText}>
                  <Text style={[styles.rowTitle, isSmallScreen ? styles.rowTitleTight : undefined]}>
                    {item.title}
                  </Text>
                  <Text style={[styles.rowDescription, isSmallScreen ? styles.rowDescriptionTight : undefined]}>
                    {item.description}
                  </Text>
                </View>
              </Animated.View>
            ))}
          </View>
        </ScrollView>

        <Animated.View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, rs(OnboardingButtonBar.paddingBottom)) },
            ctaStyle,
          ]}
        >
          <OnboardingButton title="Scan Now — It's Free" onPress={handleScan} style={styles.cta} />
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: rs(Spacing.lg),
    paddingTop: rs(Spacing.sm),
    paddingBottom: rs(Spacing.xs),
  },
  backButton: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: rs(Spacing.xxl),
    paddingTop: rs(Spacing.sm),
    paddingBottom: rs(Spacing.md),
  },
  scrollContentCompact: {
    paddingHorizontal: rs(Spacing.xl),
  },
  scannerWrap: {
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: rs(Spacing.lg),
  },
  pulse: {
    position: "absolute",
    backgroundColor: ACCENT,
  },
  scanner: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(22),
    ...Shadows.md,
    overflow: "hidden",
  },
  bracket: {
    position: "absolute",
    width: rs(BRACKET_LENGTH),
    height: rs(BRACKET_LENGTH),
    borderColor: PRIMARY,
  },
  bracketTL: {
    top: rs(Spacing.md),
    left: rs(Spacing.md),
    borderTopWidth: BRACKET_STROKE,
    borderLeftWidth: BRACKET_STROKE,
    borderTopLeftRadius: rs(8),
  },
  bracketTR: {
    top: rs(Spacing.md),
    right: rs(Spacing.md),
    borderTopWidth: BRACKET_STROKE,
    borderRightWidth: BRACKET_STROKE,
    borderTopRightRadius: rs(8),
  },
  bracketBL: {
    bottom: rs(Spacing.md),
    left: rs(Spacing.md),
    borderBottomWidth: BRACKET_STROKE,
    borderLeftWidth: BRACKET_STROKE,
    borderBottomLeftRadius: rs(8),
  },
  bracketBR: {
    bottom: rs(Spacing.md),
    right: rs(Spacing.md),
    borderBottomWidth: BRACKET_STROKE,
    borderRightWidth: BRACKET_STROKE,
    borderBottomRightRadius: rs(8),
  },
  scanLine: {
    position: "absolute",
    top: rs(Spacing.md),
    height: 2,
    backgroundColor: ACCENT,
    borderRadius: 1,
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(24),
    color: "#2E2E2E",
    textAlign: "center",
    lineHeight: rf(31),
  },
  titleTight: {
    fontSize: rf(22),
    lineHeight: rf(29),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: "#6B7280",
    textAlign: "center",
    lineHeight: rf(21),
    marginTop: rs(Spacing.sm),
    marginBottom: rs(Spacing.xl),
    paddingHorizontal: rs(Spacing.sm),
  },
  subtitleTight: {
    fontSize: rf(13),
    lineHeight: rf(19),
    marginBottom: rs(Spacing.lg),
  },
  rows: {
    gap: rs(Spacing.md),
  },
  rowsCompact: {
    gap: rs(Spacing.sm),
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(15),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    paddingVertical: rs(Spacing.md),
    paddingHorizontal: rs(Spacing.md + 2),
    ...Shadows.sm,
  },
  rowIcon: {
    width: rs(34),
    height: rs(34),
    borderRadius: rs(10),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
    marginRight: rs(Spacing.md),
    marginTop: rs(1),
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: "#2E2E2E",
    marginBottom: rs(2),
  },
  rowTitleTight: {
    fontSize: rf(13),
  },
  rowDescription: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#6B7280",
    lineHeight: rf(17),
  },
  rowDescriptionTight: {
    fontSize: rf(12),
    lineHeight: rf(16),
  },
  footer: {
    paddingTop: rs(Spacing.md),
    paddingHorizontal: rs(OnboardingButtonBar.paddingHorizontal),
    backgroundColor: "#FAF8F3",
  },
  cta: {
    ...Shadows.md,
  },
});
