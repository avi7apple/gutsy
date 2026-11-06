import DemoScanStage from "@/components/onboarding/DemoScanStage";
import NotAboutYouCard from "@/components/onboarding/NotAboutYouCard";
import { track } from "@/lib/analytics";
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


  useEffect(() => {
    prefetchDemoScanInsights();
    return subscribeDemoScanInsights(() => setInsightsVersion((v) => v + 1));
  }, []);

  // insightsVersion re-reads the result once the live AI insight arrives.
  const result = useMemo(() => getDemoScanResult(null, { showRecall: true }), [insightsVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  // What the collapsed sheet shows: a short name, and the reason to answer the questions.
  const hookResult = useMemo(() => {
    const hook = "That's for most people. Yours may differ.";
    const insight = result.analysis.productInsight;
    return {
      ...result,
      analysis: {
        ...result.analysis,
        productInsight: insight
          ? { ...insight, productName: "Protein Bar", healthSummary: hook, gutReaction: hook }
          : insight,
      },
    };
  }, [result]);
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
      result={hookResult}
      profile={null}
      alternatives={swap ? [swap] : []}
      eyebrow="Sample scan · real product"
      title="Watch Gutsy scan a protein bar"
      titleAfterScan={`A ${Math.round(result.gut_score ?? 0)} for most people. What about you?`}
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
      ctaCaption="Under a minute · no account needed"
      onContinue={() => {
        track("onboarding_problem_hook_continue", counts);
        router.push("/onboarding/goal" as Href);
      }}
      onBack={router.canGoBack() ? () => router.back() : undefined}
    />
  );
}
