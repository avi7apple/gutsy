import DemoScanStage from "@/components/onboarding/DemoScanStage";
import { HowScoresLink } from "@/components/onboarding/HowScoresSheet";
import { splitFlags } from "@/components/scan-result/FlagListCard";
import { track } from "@/lib/analytics";
import {
  getDemoAdjustments,
  getDemoScanResult,
  getDemoScores,
  getDemoSwap,
  subscribeDemoScanInsights,
} from "@/lib/onboarding-demo-scan";
import {
  getOnboardingProfile,
  type OnboardingProfile,
} from "@/lib/onboarding-storage";
import { prefetchSubscriptionOffer } from "@/lib/hooks/use-subscription-offer";
import { getProductInsightFromScan } from "@/lib/scan-result/map-legacy-scan";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";

/**
 * The re-score reveal: the same real product from the hook, scanned again with
 * the user's answers. Every number and reason comes from the score engine.
 */
export default function GutScoreScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const [insightsVersion, setInsightsVersion] = useState(0);

  // Re-read on every focus, not just first mount: expo-router can keep this
  // screen's instance alive in the stack, so going back to change an earlier
  // answer and returning here must not show a stale, pre-edit profile/score.
  useFocusEffect(
    useCallback(() => {
      getOnboardingProfile().then(setProfile);
    }, []),
  );

  useEffect(() => {
    prefetchSubscriptionOffer();
    return subscribeDemoScanInsights(() => setInsightsVersion((v) => v + 1));
  }, []);

  const result = useMemo(
    () => (profile ? getDemoScanResult(profile) : null),
    // insightsVersion re-reads the live AI insight; not read directly in the body.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, insightsVersion],
  );
  const swap = useMemo(
    () => (profile ? getDemoSwap(profile) : null),
    [profile],
  );
  const scores = useMemo(() => getDemoScores(profile), [profile]);
  const adjustments = useMemo(() => getDemoAdjustments(profile), [profile]);

  // Real, non-personal concern-flag count (sugar aliases, seed oils, additives,
  // etc. — the same generic flags problem-hook.tsx shows). Used only when
  // nothing on the user's own list matched, so that case still shows something
  // true and concrete about the bar instead of a flat "nothing happened".
  const genericResult = useMemo(
    () => getDemoScanResult(null),
    // insightsVersion re-reads the live AI insight; not read directly in the body.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [insightsVersion],
  );
  const genericConcernCount = useMemo(() => {
    const insight = getProductInsightFromScan(genericResult, [], null);
    return splitFlags(insight.healthFlags).concerns.length;
  }, [genericResult]);

  // Whether the re-score actually moved is the key signal for whether this
  // "aha" moment landed — segment reveal→plan conversion on this property.
  // Fired once profile is loaded (not on the earlier null-profile render).
  const trackedRef = useRef(false);
  useEffect(() => {
    if (!profile || trackedRef.current) return;
    trackedRef.current = true;
    track("onboarding_gut_score_reveal", {
      generic_score: scores.generic,
      personal_score: scores.personal,
      score_changed: scores.personal !== scores.generic,
      adjustment_count: adjustments.length,
      generic_concern_count: genericConcernCount,
    });
  }, [profile, scores, adjustments, genericConcernCount]);

  if (!profile || !result) {
    return <View style={{ flex: 1, backgroundColor: "#0B0F0C" }} />;
  }

  return (
    <DemoScanStage
      result={result}
      profile={profile}
      alternatives={swap ? [swap] : []}
      eyebrow="Same bar · your answers"
      title="Here it is again, scored for you"
      scanningLabel="Re-scoring with your answers…"
      foundLabel={
        scores.personal === scores.generic
          ? `Still ${scores.personal} for you`
          : `${scores.generic} → ${scores.personal} for you`
      }
      verdict={{
        genericScore: scores.generic,
        personalScore: scores.personal,
        adjustments,
        genericConcernCount,
      }}
      foundPillNeutral
      onBack={router.canGoBack() ? () => router.back() : undefined}
      ctaTitle={swap ? "See my swap" : "See what's next"}
      ctaAccessory={<HowScoresLink source="reveal" />}
      onContinue={() => {
        track("onboarding_gut_score_continue", {
          score_changed: scores.personal !== scores.generic,
        });
        router.push("/onboarding/your-swap" as Href);
      }}
    />
  );
}
