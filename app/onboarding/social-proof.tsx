import BloatingGoalChart from "@/components/onboarding/BloatingGoalChart";
import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import { track } from "@/lib/analytics";
import { useSubscriptionOffer } from "@/lib/hooks/use-subscription-offer";
import { Fonts, ScanResultColors, Spacing } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import {
  adjustmentAnswerLabel,
  getDemoAdjustments,
  getDemoScores,
  getDemoSwap,
} from "@/lib/onboarding-demo-scan";
import {
  getOnboardingProfile,
  type OnboardingProfile,
} from "@/lib/onboarding-storage";
import { saveLocalPaywallFunnelStep } from "@/lib/paywall-funnel-storage";
import {
  SCORE_TIER_ACCENT,
  SCORE_TIER_INK,
  getScoreTierKey,
} from "@/lib/scan-result/score-tiers";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BG = ScanResultColors.background;

/** Goal answer → how the title reads ("Your plan: less bloating"). */
const GOAL_PHRASES: Record<string, string> = {
  "Less bloating": "Less bloating",
  "Better digestion": "Better digestion",
  "Steadier energy": "Steadier energy",
  "Clearer skin": "Clearer skin",
  "Fewer additives": "Fewer additives",
};

/** Bloating answer label → the chart's starting level (matches app/onboarding/bloating.tsx). */
const BLOATING_LEVEL: Record<string, number> = {
  "After most meals": 4,
  "A few times a week": 3,
  "A few times a month": 2,
  Rarely: 1,
};

/** Colored by the same score tiers every other screen uses — a 70 reads as good here too, not always red. */
function ScoreBar({ label, score }: { label: string; score: number }) {
  const tier = getScoreTierKey(score);
  return (
    <View style={styles.barRow}>
      <Text style={styles.barLabel} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.barTrack}>
        <View
          style={[
            styles.barFill,
            {
              width: `${Math.max(score, 4)}%`,
              backgroundColor: SCORE_TIER_ACCENT[tier],
            },
          ]}
        />
      </View>
      <Text style={[styles.barScore, { color: SCORE_TIER_INK[tier] }]}>
        {score}
      </Text>
    </View>
  );
}

/**
 * "Your plan": two graphs instead of a wall of cards — a goal line from the
 * user's own bloating answer, and a bar chart of the bar they scanned, before
 * and after their plan. Everything on it traces back to their own answers.
 */
export default function SocialProofScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const { leadTrialDays } = useSubscriptionOffer();

  // Re-read on every focus, not just first mount: expo-router can keep this
  // screen's instance alive in the stack, so going back to change an earlier
  // answer and returning here must not show a stale, pre-edit profile/score.
  useFocusEffect(
    useCallback(() => {
      getOnboardingProfile().then(setProfile);
    }, []),
  );

  const goalPhrase =
    (profile?.goal && GOAL_PHRASES[profile.goal]) || "A healthier gut";
  const startLevel =
    (profile?.bloating && BLOATING_LEVEL[profile.bloating]) || 3;
  const demoScores = useMemo(() => getDemoScores(profile), [profile]);
  const swap = useMemo(
    () => (profile ? getDemoSwap(profile) : null),
    [profile],
  );
  const swapScore = swap ? Math.round(swap.scores.gut_score) : null;
  const adjustments = useMemo(() => getDemoAdjustments(profile), [profile]);

  // Real "what to do" list: the exact ingredients that hit the user's own
  // allergy/sensitivity list, never a generic claim the bar doesn't back up.
  const avoidItems = useMemo(() => {
    const answersByIngredient = new Map<string, string[]>();
    for (const adjustment of adjustments) {
      const ingredient = adjustment.matched ?? "";
      answersByIngredient.set(ingredient, [
        ...(answersByIngredient.get(ingredient) ?? []),
        adjustmentAnswerLabel(adjustment),
      ]);
    }
    return [...answersByIngredient]
      .slice(0, 2)
      .map(([ingredient, answers]) =>
        ingredient
          ? `${ingredient} — ${answers.join(", ")}`
          : answers.join(", "),
      );
  }, [adjustments]);

  const handleContinue = () => {
    track("onboarding_social_proof_continue", { goal: profile?.goal ?? null });
    void saveLocalPaywallFunnelStep("reminder_promise");
    router.push("/reminder-promise" as Href);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.eyebrow}>YOUR PLAN IS READY</Text>
          <Text style={styles.title}>Your plan: {goalPhrase.toLowerCase()}</Text>

          <BloatingGoalChart
            startLevel={startLevel}
            goalLabel={profile?.goal}
          />

          <View style={styles.barsCard}>
            <Text style={styles.barsTitle}>Your bar, through your plan</Text>
            <ScoreBar label="Most people" score={demoScores.generic} />
            <ScoreBar label="You" score={demoScores.personal} />
            {swapScore !== null ? (
              <ScoreBar label="Your swap" score={swapScore} />
            ) : null}
          </View>

          <View style={styles.weekCard}>
            <Text style={styles.barsTitle}>Your first week</Text>
            {avoidItems.length > 0 ? (
              <View style={styles.weekRow}>
                <Text style={styles.weekRowLabel}>Avoid</Text>
                <Text style={styles.weekRowDetail}>
                  {avoidItems.join(" · ")}
                </Text>
              </View>
            ) : null}
            {swap ? (
              <View style={styles.weekRow}>
                <Text style={styles.weekRowLabel}>Try</Text>
                <Text style={styles.weekRowDetail}>
                  {swap.product.name}
                  {swap.whyBetter
                    ? ` — ${swap.whyBetter.replace(/\.$/, "")}`
                    : ""}
                </Text>
              </View>
            ) : null}
            <View style={styles.weekRow}>
              <Text style={styles.weekRowLabel}>Do</Text>
              <Text style={styles.weekRowDetail}>
                Scan your own pantry and see how it scores for you.
              </Text>
            </View>
          </View>
        </ScrollView>

        <LinearGradient
          colors={["rgba(248,249,246,0)", BG]}
          locations={[0, 0.3]}
          style={[styles.stickyBar, { paddingBottom: rs(16) + insets.bottom }]}
          pointerEvents="box-none"
        >
          <OnboardingCTA
            title="Start my plan"
            caption={
              leadTrialDays
                ? `${leadTrialDays} days free · we remind you before it ends`
                : undefined
            }
            onPress={handleContinue}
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
    paddingTop: rs(Spacing.xl),
    paddingBottom: rs(Spacing.massive) * 2,
    gap: rs(Spacing.lg),
  },
  eyebrow: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(11),
    letterSpacing: 1,
    textTransform: "uppercase",
    color: ScanResultColors.riskGreenDark,
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(28),
    lineHeight: rf(34),
    color: ScanResultColors.textPrimary,
    letterSpacing: -0.6,
    marginTop: rs(4),
  },
  barsCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    borderRadius: rs(22),
    padding: rs(16),
    gap: rs(12),
  },
  barsTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: ScanResultColors.textPrimary,
  },
  weekCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    borderRadius: rs(22),
    padding: rs(16),
    gap: rs(12),
  },
  weekRow: {
    flexDirection: "row",
    gap: rs(10),
  },
  weekRowLabel: {
    flexShrink: 0,
    width: rs(48),
    fontFamily: Fonts.body,
    fontSize: rf(12),
    fontWeight: "700",
    color: ScanResultColors.riskGreenDark,
  },
  weekRowDetail: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(18),
    color: ScanResultColors.textSecondary,
  },
  barRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
  },
  barLabel: {
    flexShrink: 0,
    width: rs(82),
    fontFamily: Fonts.body,
    fontSize: rf(12),
    fontWeight: "700",
    color: ScanResultColors.textSecondary,
  },
  barTrack: {
    flex: 1,
    height: rs(14),
    borderRadius: rs(7),
    backgroundColor: "#F1F4F1",
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: rs(7),
  },
  barScore: {
    flexShrink: 0,
    width: rs(26),
    textAlign: "right",
    fontFamily: Fonts.pageTitle,
    fontSize: rf(15),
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
