import DemoScanStage from "@/components/onboarding/DemoScanStage";
import NotAboutYouCard from "@/components/onboarding/NotAboutYouCard";
import { track, useTrackScreen } from "@/lib/analytics";
import { splitFlags } from "@/components/scan-result/FlagListCard";
import {
  DEMO_PRODUCT_SHORT_NAME,
  getDemoScanResult,
  getDemoSwap,
  prefetchDemoScanInsights,
  subscribeDemoScanInsights,
} from "@/lib/onboarding-demo-scan";
import { getProductInsightFromScan } from "@/lib/scan-result/map-legacy-scan";
import { useRouter, type Href } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";

/**
 * Onboarding hook: Gutsy scans a real product in front of the user and the
 * real result sheet pops up with just the generic score. Everything else (flags,
 * swap, ingredients) is held back for the rescore after the questions.
 */
export default function ProblemHookScreen() {
  const router = useRouter();
  const [insightsVersion, setInsightsVersion] = useState(0);

  useTrackScreen("onboarding_problem_hook");

  useEffect(() => {
    prefetchDemoScanInsights();
    return subscribeDemoScanInsights(() => setInsightsVersion((v) => v + 1));
  }, []);

  // insightsVersion re-reads the result once the live AI insight arrives.
  const result = useMemo(() => getDemoScanResult(null), [insightsVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const swap = useMemo(() => getDemoSwap(null), []);
  const counts = useMemo(() => {
    const insight = getProductInsightFromScan(result, swap ? [swap] : [], null);
    return {
      flags: splitFlags(insight.healthFlags).concerns.length,
      // Same count the result's Ingredients dropdown shows.
      ingredients:
        insight.ingredients.length || result.ingredients?.length || 0,
    };
  }, [result, swap]);

  return (
    <DemoScanStage
      result={result}
      profile={null}
      alternatives={swap ? [swap] : []}
      eyebrow="Live demo · real product"
      title="Watch Gutsy scan a protein bar"
      scanningLabel="Scanning…"
      foundLabel={`Found: ${DEMO_PRODUCT_SHORT_NAME}`}
      hideDetails
      afterScoreSlot={
        <NotAboutYouCard
          productNoun="protein bar"
          flagCount={counts.flags}
          ingredientCount={counts.ingredients}
        />
      }
      ctaTitle="Make it about me"
      ctaCaption="6 quick questions · about a minute"
      onContinue={() => {
        track("onboarding_problem_hook_continue", counts);
        router.push("/onboarding/goal" as Href);
      }}
      onBack={router.canGoBack() ? () => router.back() : undefined}
    />
  );
}
