import LiveDemoScore from "@/components/onboarding/LiveDemoScore";
import { Fonts, ScanResultColors, Shadows, Spacing } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { quizPosition, type QuizQuestion } from "@/lib/onboarding-quiz";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BG = "#FAF8F3";
const PRIMARY = ScanResultColors.primary;

interface OnboardingQuestionLayoutProps {
  /** Which question this is. The step count follows the user's own path. */
  question?: QuizQuestion;
  title: string;
  subtitle?: string;
  /** Small pill above the title (e.g. the chosen goal, carried through later questions). */
  contextPill?: string;
  onBack?: () => void;
  children: React.ReactNode;
  /** Sticky footer, usually the Continue button. */
  footer?: React.ReactNode;
  scrollContentStyle?: ViewStyle;
  /** This screen's not-yet-saved picks, so the live score moves as they're ticked. */
  liveDraft?: Partial<Pick<OnboardingProfile, "allergies" | "sensitivities">>;
}

/**
 * Shared scaffold for the 5-question onboarding flow: header (back circle +
 * segmented progress bar + "N of 5"), title/subtitle, scrollable body, and a
 * sticky gradient footer — matching the real scan-result screen's visual
 * language (same card radius, colors, spacing) instead of the old onboarding
 * look. Pure flexbox + rs()/rf(), so it holds up on any screen size.
 */
export default function OnboardingQuestionLayout({
  question,
  title,
  subtitle,
  contextPill,
  onBack,
  children,
  footer,
  scrollContentStyle,
  liveDraft,
}: OnboardingQuestionLayoutProps) {
  const insets = useSafeAreaInsets();
  const showProgress = Boolean(question);
  const [footerHeight, setFooterHeight] = useState(0);

  const [saved, setSaved] = useState<OnboardingProfile | null>(null);
  useEffect(() => {
    if (showProgress) void getOnboardingProfile().then(setSaved);
  }, [showProgress]);
  // Only answers already given in this run count: storage may still hold a previous run's picks.
  const liveProfile = useMemo<OnboardingProfile | null>(() => {
    if (!saved || !showProgress) return null;
    return {
      ...saved,
      allergies: question === "triggers" || question === "country" || question === "diet" ? saved.allergies : [],
      sensitivities: question === "country" || question === "diet" ? saved.sensitivities : [],
      ...liveDraft,
    };
  }, [saved, showProgress, question, liveDraft]);

  // Progress fills from the previous step to this one on arrival.
  const { step, total: totalSteps } = quizPosition(question ?? "goal", saved?.goal);
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!showProgress || !saved) return;
    progress.setValue((step - 1) / totalSteps);
    Animated.timing(progress, {
      toValue: step / totalSteps,
      duration: 450,
      delay: 120,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progress, saved, showProgress, step, totalSteps]);
  const progressWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          {onBack ? (
            <TouchableOpacity
              onPress={onBack}
              style={styles.backButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Ionicons name="arrow-back" size={rf(20)} color="#1A1A1A" />
            </TouchableOpacity>
          ) : (
            // Keeps the header in place; no back here, so nothing to draw.
            <View style={styles.backSpacer} />
          )}
          {showProgress ? (
            <>
              <View
                style={styles.track}
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: totalSteps, now: step }}
              >
                <Animated.View style={[styles.fill, { width: progressWidth }]} />
              </View>
              <Text style={styles.stepCounter}>
                {step} of {totalSteps}
              </Text>
            </>
          ) : (
            <View style={styles.track} />
          )}
        </View>

        {showProgress ? (
          <View style={styles.liveScore}>
            <LiveDemoScore profile={liveProfile} />
          </View>
        ) : null}

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            // Room for the whole footer, however tall it is (a note above the button, a
            // small phone), so the last option can always be scrolled into view.
            footerHeight > 0 && { paddingBottom: Math.max(DEFAULT_BOTTOM_SPACE, footerHeight + rs(12)) },
            scrollContentStyle,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.titleBlock}>
            {contextPill ? (
              <View style={styles.contextPill}>
                <Text style={styles.contextPillText}>{contextPill}</Text>
              </View>
            ) : null}
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>

          <View style={styles.body}>{children}</View>
        </ScrollView>

        {footer ? (
          <LinearGradient
            colors={["rgba(250,248,243,0)", BG]}
            locations={[0, 0.35]}
            style={[styles.stickyBar, { paddingBottom: rs(16) + insets.bottom }]}
            pointerEvents="box-none"
            onLayout={(e) => setFooterHeight(Math.round(e.nativeEvent.layout.height))}
          >
            {footer}
          </LinearGradient>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

const DEFAULT_BOTTOM_SPACE = rs(Spacing.massive) * 2;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: rs(Spacing.lg),
    paddingTop: rs(Spacing.sm),
    gap: rs(Spacing.md),
  },
  backSpacer: { width: rs(44), height: rs(44) },
  backButton: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E8E4",
    alignItems: "center",
    justifyContent: "center",
  },
  track: {
    flex: 1,
    height: rs(6),
    borderRadius: rs(3),
    backgroundColor: "#E3E8E4",
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: rs(3),
    backgroundColor: PRIMARY,
  },
  liveScore: {
    paddingHorizontal: rs(Spacing.lg),
    paddingTop: rs(14),
  },
  stepCounter: {
    flexShrink: 0,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(13),
    color: ScanResultColors.textSecondary,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: rs(Spacing.lg),
    paddingTop: rs(22),
    paddingBottom: DEFAULT_BOTTOM_SPACE,
    flexGrow: 1,
  },
  titleBlock: {
    gap: rs(6),
  },
  contextPill: {
    alignSelf: "flex-start",
    height: rs(24),
    paddingHorizontal: rs(9),
    borderRadius: rs(12),
    backgroundColor: ScanResultColors.riskGreenBg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: rs(2),
  },
  contextPillText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(12),
    color: ScanResultColors.riskGreenText,
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(30),
    lineHeight: rf(36),
    color: "#2E2E2E",
    letterSpacing: rp(-0.7),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    lineHeight: rf(22),
    color: ScanResultColors.textSecondary,
  },
  body: {
    marginTop: rs(22),
    gap: rs(Spacing.lg),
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

export const onboardingCtaStyles = StyleSheet.create({
  cta: {
    height: rs(54),
    borderRadius: rs(27),
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    ...Shadows.md,
  },
  ctaDisabled: {
    backgroundColor: "#A8B8AD",
  },
  ctaText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(16),
    color: "#FFFFFF",
  },
  ctaCaption: {
    marginTop: rs(10),
    textAlign: "center",
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textSecondary,
  },
});
