import OnboardingButton from "@/components/onboarding/OnboardingButton";
import ProgressBar from "@/components/onboarding/ProgressBar";
import { Fonts, OnboardingButtonBar, Shadows, Spacing } from "@/constants/theme";
import { rp, rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect } from "react";
import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";

const ONBOARDING_BG = "#FAF8F3";
const PRIMARY = "#325C3A";

interface OnboardingScreenLayoutProps {
  /** 1-based current step. Omit to hide the progress bar. */
  step?: number;
  totalSteps?: number;
  title: string;
  subtitle?: string;
  /** Small contextual line above the title (e.g. "Now let's personalize"). */
  eyebrow?: string;
  onBack?: () => void;
  showBack?: boolean;
  children: React.ReactNode;
  /** Sticky footer (e.g. a Continue button). */
  footer?: React.ReactNode;
  /** Convenience primary CTA rendered in the footer when `footer` is not set. */
  primaryLabel?: string;
  onPrimaryPress?: () => void;
  primaryDisabled?: boolean;
  scrollContentStyle?: ViewStyle;
}

/**
 * Shared onboarding screen scaffold: header (back + progress), animated
 * title/subtitle, scrollable body, and an optional sticky footer CTA.
 * Keeps every onboarding screen visually consistent with the Gutsy palette.
 */
export default function OnboardingScreenLayout({
  step,
  totalSteps,
  title,
  subtitle,
  eyebrow,
  onBack,
  showBack = true,
  children,
  footer,
  primaryLabel,
  onPrimaryPress,
  primaryDisabled,
  scrollContentStyle,
}: OnboardingScreenLayoutProps) {
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";
  const isCompactScreen = breakpoint === "small" || breakpoint === "medium";

  const headerOpacity = useSharedValue(0);
  const titleOpacity = useSharedValue(0);
  const titleTranslateY = useSharedValue(20);
  const bodyOpacity = useSharedValue(0);
  const bodyTranslateY = useSharedValue(24);
  const footerOpacity = useSharedValue(0);

  useEffect(() => {
    headerOpacity.value = withTiming(1, { duration: 400, easing: Easing.out(Easing.ease) });
    titleOpacity.value = withDelay(80, withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }));
    titleTranslateY.value = withDelay(80, withSpring(0, { damping: 16, stiffness: 120 }));
    bodyOpacity.value = withDelay(200, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
    bodyTranslateY.value = withDelay(200, withSpring(0, { damping: 16, stiffness: 110 }));
    footerOpacity.value = withDelay(360, withTiming(1, { duration: 460, easing: Easing.out(Easing.ease) }));
    // Run entrance once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const headerStyle = useAnimatedStyle(() => ({ opacity: headerOpacity.value }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleTranslateY.value }],
  }));
  const bodyStyle = useAnimatedStyle(() => ({
    opacity: bodyOpacity.value,
    transform: [{ translateY: bodyTranslateY.value }],
  }));
  const footerStyle = useAnimatedStyle(() => ({ opacity: footerOpacity.value }));

  const showProgress = typeof step === "number" && typeof totalSteps === "number";

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <Animated.View
          style={[styles.header, isSmallScreen ? styles.headerTight : undefined, headerStyle]}
        >
          {showBack ? (
            <TouchableOpacity
              onPress={onBack}
              style={[styles.backButton, isSmallScreen ? styles.backButtonTight : undefined]}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="arrow-back" size={rp(24)} color="#2E2E2E" />
            </TouchableOpacity>
          ) : (
            <View style={[styles.backButton, isSmallScreen ? styles.backButtonTight : undefined]} />
          )}
          {showProgress ? (
            <View style={styles.progressWrapper}>
              <ProgressBar current={step} total={totalSteps} fillColor={PRIMARY} />
            </View>
          ) : (
            <View style={styles.progressWrapper} />
          )}
        </Animated.View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            isCompactScreen ? styles.scrollContentCompact : undefined,
            scrollContentStyle,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View style={titleStyle}>
            {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
            <Text
              style={[styles.title, isCompactScreen ? styles.titleCompact : undefined, isSmallScreen ? styles.titleTight : undefined]}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                style={[styles.subtitle, isSmallScreen ? styles.subtitleTight : undefined]}
              >
                {subtitle}
              </Text>
            ) : null}
          </Animated.View>

          <Animated.View style={[styles.body, bodyStyle]}>{children}</Animated.View>
        </ScrollView>

        {footer || (primaryLabel && onPrimaryPress) ? (
          <Animated.View
            style={[
              styles.footer,
              isSmallScreen ? styles.footerTight : undefined,
              footerStyle,
            ]}
          >
            {footer ?? (
              <OnboardingButton
                title={primaryLabel as string}
                onPress={onPrimaryPress as () => void}
                disabled={primaryDisabled}
                style={styles.primaryButton}
                disabledBackgroundColor="#A8B8AD"
              />
            )}
          </Animated.View>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ONBOARDING_BG,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: rs(Spacing.lg),
    paddingTop: rs(Spacing.md),
    paddingBottom: rs(Spacing.lg),
    gap: rs(Spacing.lg),
  },
  headerTight: {
    paddingHorizontal: rs(Spacing.md),
    paddingTop: rs(Spacing.sm),
    paddingBottom: rs(Spacing.md),
    gap: rs(Spacing.md),
  },
  backButton: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    alignItems: "center",
    justifyContent: "center",
  },
  backButtonTight: {
    width: rs(38),
    height: rs(38),
    borderRadius: rs(19),
  },
  progressWrapper: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: rs(Spacing.xxl),
    paddingTop: rs(Spacing.xl),
    paddingBottom: rs(Spacing.massive),
    flexGrow: 1,
  },
  scrollContentCompact: {
    paddingHorizontal: rs(Spacing.xl),
  },
  eyebrow: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(13),
    letterSpacing: rp(0.6),
    textTransform: "uppercase",
    color: PRIMARY,
    marginBottom: rs(Spacing.sm),
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(24),
    color: "#2E2E2E",
    lineHeight: rf(32),
  },
  titleCompact: {
    fontSize: rf(22),
    lineHeight: rf(30),
  },
  titleTight: {
    fontSize: rf(20),
    lineHeight: rf(28),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: "#6B7280",
    lineHeight: rf(22),
    marginTop: rs(Spacing.sm),
  },
  subtitleTight: {
    fontSize: rf(13),
    lineHeight: rf(20),
  },
  body: {
    marginTop: rs(Spacing.xxl),
  },
  footer: {
    paddingTop: rs(OnboardingButtonBar.paddingTop),
    paddingBottom: rs(OnboardingButtonBar.paddingBottom),
    paddingHorizontal: rs(OnboardingButtonBar.paddingHorizontal),
  },
  footerTight: {
    paddingHorizontal: rs(OnboardingButtonBar.paddingHorizontal - Spacing.md),
    paddingBottom: rs(OnboardingButtonBar.paddingBottom - Spacing.sm),
  },
  primaryButton: {
    ...Shadows.md,
  },
});
