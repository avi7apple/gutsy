import { Fonts, Shadows, Spacing } from "@/constants/theme";
import { isShortScreen, rp, rf, rs } from "@/lib/hooks/use-responsive";
import {
  getOnboardingProfile,
  type OnboardingProfile,
} from "@/lib/onboarding-storage";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter, type Href } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

const PRIMARY = "#325C3A";
const MUTED = "#6B7280";
const TRACK = "#E8E4DC";

const TOTAL_DURATION_MS = 4000;
const RING_SIZE = 148;
const RING_STROKE = 7;

const PERSONALIZATION_STEPS = [
  {
    label: "Saving your goal",
    detail: "Used when we explain your scans",
    completeAt: 25,
  },
  {
    label: "Adding your allergies",
    detail: "Checked first on every scan",
    completeAt: 50,
  },
  {
    label: "Adding sensitivities and diet",
    detail: "Every label read against your list",
    completeAt: 75,
  },
  {
    label: "Re-scoring your first scan",
    detail: "Same label, your answers",
    completeAt: 100,
  },
] as const;

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

function getActiveStepIndex(progress: number): number {
  for (let i = 0; i < PERSONALIZATION_STEPS.length; i += 1) {
    const prevComplete = i === 0 ? 0 : PERSONALIZATION_STEPS[i - 1].completeAt;
    if (progress < PERSONALIZATION_STEPS[i].completeAt) {
      return progress >= prevComplete ? i : Math.max(0, i - 1);
    }
  }
  return PERSONALIZATION_STEPS.length - 1;
}

function ProgressRing({
  progress,
  size,
  children,
}: {
  progress: number;
  size: number;
  children?: React.ReactNode;
}) {
  const stroke = (RING_STROKE / RING_SIZE) * size;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset =
    circumference -
    (Math.min(100, Math.max(0, progress)) / 100) * circumference;

  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg style={StyleSheet.absoluteFill} width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={TRACK}
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={PRIMARY}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      {children}
    </View>
  );
}

function StepRow({
  label,
  detail,
  status,
  isSmallScreen,
}: {
  label: string;
  detail: string;
  status: "complete" | "active" | "pending";
  isSmallScreen: boolean;
}) {
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (status !== "active") {
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.55, { duration: 700, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 700, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [pulse, status]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: status === "active" ? pulse.value : 1,
  }));

  return (
    <View
      style={[
        styles.stepRow,
        status === "active" && styles.stepRowActive,
        status === "pending" && styles.stepRowPending,
      ]}
    >
      <View style={styles.stepIconWrap}>
        {status === "complete" ? (
          <Ionicons name="checkmark-circle" size={rf(20)} color={PRIMARY} />
        ) : status === "active" ? (
          <Animated.View style={[styles.stepDotActive, dotStyle]} />
        ) : (
          <View style={styles.stepDotPending} />
        )}
      </View>
      <View style={styles.stepText}>
        <Text
          style={[
            styles.stepLabel,
            status === "active" && styles.stepLabelActive,
            status === "pending" && styles.stepLabelPending,
            isSmallScreen && styles.stepLabelTight,
          ]}
        >
          {label}
        </Text>
        {status !== "pending" ? (
          <Text
            style={[styles.stepDetail, isSmallScreen && styles.stepDetailTight]}
          >
            {detail}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export default function BuildingProfileScreen() {
  const router = useRouter();
  // Sizes scale with width, so only the shorter SE-style screens need the tight layout.
  const isSmallScreen = isShortScreen;
  const [progress, setProgress] = useState(1);
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const completedStepsRef = useRef<Set<number>>(new Set());
  const hasNavigatedRef = useRef(false);


  const ringSize = isSmallScreen ? rs(RING_SIZE * 0.88) : rs(RING_SIZE);
  const activeStepIndex = getActiveStepIndex(progress);
  const activeStep = PERSONALIZATION_STEPS[activeStepIndex];

  const personalizedSubtitle = useMemo(() => {
    const list = [...(profile?.allergies ?? []), ...(profile?.sensitivities ?? [])]
      .filter((item) => item && !["none", "unsure"].includes(item.toLowerCase()))
      .map((item) => item.toLowerCase());
    if (list.length > 0) {
      const shown = list.slice(0, 3);
      const named = shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}` : shown[0];
      return `Checking the bar against ${named}.`;
    }
    return "Checking the bar against your answers.";
  }, [profile?.allergies, profile?.sensitivities]);

  useEffect(() => {
    getOnboardingProfile().then(setProfile);
  }, []);

  useEffect(() => {
    let frame = 0;
    let start: number | null = null;

    const tick = (timestamp: number) => {
      if (start === null) start = timestamp;
      const elapsed = timestamp - start;
      const t = Math.min(1, elapsed / TOTAL_DURATION_MS);
      const nextProgress = Math.max(
        1,
        Math.min(100, Math.round(easeOutCubic(t) * 100)),
      );
      setProgress(nextProgress);

      PERSONALIZATION_STEPS.forEach((step, index) => {
        if (
          nextProgress >= step.completeAt &&
          !completedStepsRef.current.has(index)
        ) {
          completedStepsRef.current.add(index);
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      });

      if (t >= 1 && !hasNavigatedRef.current) {
        hasNavigatedRef.current = true;
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        );
        router.replace("/onboarding/gut-score" as Href);
        return;
      }

      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [router]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.content,
            isSmallScreen && styles.contentTight,
          ]}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <Animated.View entering={FadeIn.duration(420)} style={styles.header}>
            <Text
              style={[styles.eyebrow, isSmallScreen && styles.eyebrowTight]}
            >
              Almost there
            </Text>
            <Text style={[styles.title, isSmallScreen && styles.titleTight]}>
              Personalizing Gutsy
            </Text>
            <Text
              style={[styles.subtitle, isSmallScreen && styles.subtitleTight]}
            >
              {personalizedSubtitle}
            </Text>
          </Animated.View>

          <Animated.View
            entering={FadeIn.delay(120).duration(480)}
            style={styles.ringSection}
          >
            <ProgressRing progress={progress} size={ringSize}>
              <View style={styles.ringCenter}>
                <Text
                  style={[
                    styles.percentValue,
                    isSmallScreen && styles.percentValueTight,
                  ]}
                >
                  {progress}
                </Text>
                <Text style={styles.percentSymbol}>%</Text>
              </View>
            </ProgressRing>
            <Text
              style={[
                styles.statusLabel,
                isSmallScreen && styles.statusLabelTight,
              ]}
            >
              {activeStep.label}
            </Text>
            <Text
              style={[
                styles.statusDetail,
                isSmallScreen && styles.statusDetailTight,
              ]}
            >
              {activeStep.detail}
            </Text>
          </Animated.View>

          <Animated.View
            entering={FadeIn.delay(240).duration(520)}
            style={styles.stepsCard}
          >
            {PERSONALIZATION_STEPS.map((step, index) => {
              let status: "complete" | "active" | "pending" = "pending";
              if (progress >= step.completeAt) status = "complete";
              else if (index === activeStepIndex) status = "active";

              return (
                <StepRow
                  key={step.label}
                  label={step.label}
                  detail={step.detail}
                  status={status}
                  isSmallScreen={isSmallScreen}
                />
              );
            })}
          </Animated.View>
        </ScrollView>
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
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: rs(Spacing.xxl),
    paddingTop: rs(Spacing.xxxl),
    paddingBottom: rs(Spacing.xxl),
    justifyContent: "center",
    gap: rs(Spacing.xxl),
  },
  contentTight: {
    paddingHorizontal: rs(Spacing.xl),
    paddingTop: rs(Spacing.xl),
    gap: rs(Spacing.xl),
  },
  header: {
    alignItems: "center",
  },
  eyebrow: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(12),
    color: PRIMARY,
    letterSpacing: rp(1.5),
    textTransform: "uppercase",
    marginBottom: rs(Spacing.sm),
  },
  eyebrowTight: {
    fontSize: rf(11),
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
    color: MUTED,
    textAlign: "center",
    lineHeight: rf(22),
    marginTop: rs(Spacing.sm),
    paddingHorizontal: rs(Spacing.md),
  },
  subtitleTight: {
    fontSize: rf(13),
    lineHeight: rf(19),
  },
  ringSection: {
    alignItems: "center",
  },
  ringCenter: {
    flexDirection: "row",
    alignItems: "baseline",
    paddingBottom: rs(2),
  },
  percentValue: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(40),
    color: PRIMARY,
    lineHeight: rf(44),
  },
  percentValueTight: {
    fontSize: rf(34),
    lineHeight: rf(38),
  },
  percentSymbol: {
    fontFamily: Fonts.body,
    fontSize: rf(16),
    color: MUTED,
    marginTop: rs(10),
    marginLeft: rs(2),
  },
  statusLabel: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(16),
    color: "#2E2E2E",
    textAlign: "center",
    marginTop: rs(Spacing.lg),
  },
  statusLabelTight: {
    fontSize: rf(15),
  },
  statusDetail: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: MUTED,
    textAlign: "center",
    marginTop: rs(Spacing.xs),
  },
  statusDetailTight: {
    fontSize: rf(12),
  },
  stepsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    paddingVertical: rs(Spacing.sm),
    paddingHorizontal: rs(Spacing.md),
    gap: rs(2),
    ...Shadows.sm,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: rs(Spacing.sm),
    paddingHorizontal: rs(Spacing.sm),
    borderRadius: rs(12),
  },
  stepRowActive: {
    backgroundColor: "#EAF3DE",
  },
  stepRowPending: {
    opacity: 0.55,
  },
  stepIconWrap: {
    width: rs(24),
    alignItems: "center",
    paddingTop: rs(2),
  },
  stepDotActive: {
    width: rs(10),
    height: rs(10),
    borderRadius: rs(5),
    backgroundColor: PRIMARY,
  },
  stepDotPending: {
    width: rs(10),
    height: rs(10),
    borderRadius: rs(5),
    borderWidth: 1.5,
    borderColor: "#C8C2B8",
  },
  stepText: {
    flex: 1,
    marginLeft: rs(Spacing.sm),
  },
  stepLabel: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: "#2E2E2E",
    lineHeight: rf(19),
  },
  stepLabelActive: {
    color: PRIMARY,
  },
  stepLabelPending: {
    color: MUTED,
  },
  stepLabelTight: {
    fontSize: rf(13),
    lineHeight: rf(18),
  },
  stepDetail: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: MUTED,
    lineHeight: rf(16),
    marginTop: rs(2),
  },
  stepDetailTight: {
    fontSize: rf(11),
    lineHeight: rf(15),
  },
});
