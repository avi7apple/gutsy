/**
 * The real product onboarding scans for the user: Nature Valley Protein
 * Peanut Butter Dark Chocolate (UPC 0016000458918). It's a "healthy" protein
 * bar that shows most of what Gutsy catches: allergens (peanuts, milk, soy),
 * seven sugar aliases, seed oils, an emulsifier, a FODMAP fiber (chicory root)
 * and a real past FDA recall.
 *
 * `onboarding-demo-scan.json` is the output of the app's own barcode pipeline
 * (scripts/bake-onboarding-demo.ts), so onboarding works offline and before
 * sign-up. Scores are never read from the bake: they're computed live from the
 * baked record with `scoreCanonicalProduct`, the same call every scan uses, so
 * the generic score and the "scored for you" score are both genuine.
 *
 * When the network allows, `prefetchDemoScanInsights` re-runs the real scan to
 * pick up the AI-written parts (summary, per-ingredient notes) the offline bake
 * can't contain. Scores still come from the baked record either way.
 */
import bakedSeeds from "@/lib/alternative-seeds/baked-products.json";
import { analyzeScan } from "@/lib/analyze-scan";
import { adoptCanonicalProduct, scoreCanonicalProduct } from "@/lib/canonical-product";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import type { ProductInfo } from "@/lib/product-lookup";
import { getUserAdjustments, type UserAdjustment } from "@/lib/scoring-engine";
import type { ScanResult } from "@/types/scan";
import demo from "@/lib/onboarding-demo-scan.json";

/** Real photo of the whole box front (an Open Food Facts upload for this barcode). */
export const DEMO_SCAN_PHOTO = require("@/assets/onboarding/demo-nature-valley-protein-bar-front.jpg");
/** A real hand-held shot of the same box (the product's OFF front photo), used blurred as the camera scene. */
export const DEMO_SCAN_SCENE = require("@/assets/onboarding/demo-nature-valley-protein-bar.jpg");
/** Width / height of DEMO_SCAN_PHOTO. */
export const DEMO_SCAN_PHOTO_ASPECT = 900 / 1212;

export const DEMO_PRODUCT = demo.product as unknown as ProductInfo;
const BAKED_RESULT = demo.result as unknown as ScanResult;

/** Short name for copy ("Nature Valley Protein bar"). */
export const DEMO_PRODUCT_SHORT_NAME = "Nature Valley Protein bar";

/**
 * Real bars from the baked catalog the demo can swap to. The best one for the
 * user's own answers wins, so the swap respects their allergies and diet.
 */
const SWAP_POOL_BARCODES = [
  "0085239121283", // Good & Gather Protein Bars Blueberry
  "0857777004195", // RXBAR Blueberry
  "0842096160615", // Aloha Blueberry Organic Protein Bars
  "0855569110543", // Perfect Bar mini PB&J
  "0810025670979", // JumpstartBAR Nuts and Seeds
  "0850004554869", // Quest Chocolate Brownie Protein Bar
];
/** Same bar as the app's own fallback-pick threshold: a swap must be clearly better. */
const MIN_SWAP_GAIN = 8;

let adopted = false;
/** Register the demo record so cards comparing against it use exactly this record. */
function ensureAdopted(): void {
  if (adopted) return;
  adopted = true;
  adoptCanonicalProduct(DEMO_PRODUCT, { minimum: "data" });
}

// ── Live enrichment (AI text) ────────────────────────────────────────────────

type DemoEnrichment = Pick<ScanResult["analysis"], "summary" | "tips" | "ingredientAnalysis" | "impactDetails"> & {
  insight: NonNullable<ScanResult["analysis"]["productInsight"]>;
};
let enrichment: DemoEnrichment | null = null;
let enrichmentStarted = false;
const enrichmentListeners = new Set<() => void>();

/**
 * Re-run the real scan in the background to pick up the AI-written insight the
 * offline bake doesn't have. Safe to call repeatedly; failures are silent (the
 * baked result is already complete without it).
 */
export function prefetchDemoScanInsights(): void {
  if (enrichmentStarted) return;
  enrichmentStarted = true;
  ensureAdopted();
  void analyzeScan({ scan_type: "barcode", barcode: DEMO_PRODUCT.barcode }, null)
    .then((live) => {
      const insight = live.analysis.productInsight;
      // Only worth using if the AI part actually ran (per-ingredient notes present).
      if (!insight || !insight.ingredients?.length) return;
      enrichment = {
        summary: live.analysis.summary,
        tips: live.analysis.tips,
        ingredientAnalysis: live.analysis.ingredientAnalysis,
        impactDetails: live.analysis.impactDetails,
        insight,
      };
      enrichmentListeners.forEach((l) => l());
    })
    .catch(() => undefined);
}

export function subscribeDemoScanInsights(listener: () => void): () => void {
  enrichmentListeners.add(listener);
  return () => enrichmentListeners.delete(listener);
}

// ── Result + rescore ─────────────────────────────────────────────────────────

const ALLERGY_LABELS: Record<string, string> = {
  milk: "milk",
  eggs: "eggs",
  peanuts: "peanuts",
  treenuts: "tree nuts",
  wheat: "wheat",
  soy: "soy",
  fish: "fish",
  shellfish: "shellfish",
  sesame: "sesame",
};
const SENSITIVITY_LABELS: Record<string, string> = {
  lactose: "lactose",
  gluten: "gluten",
  fodmap: "high-FODMAP foods",
  sweeteners: "artificial sweeteners",
  gums: "gums and emulsifiers",
  caffeine: "caffeine",
  ibs: "IBS",
};

/** Plain-English label for the answer a rule relates to ("peanuts", "high-FODMAP foods"). */
export function adjustmentAnswerLabel(a: UserAdjustment): string {
  return a.kind === "allergy" ? (ALLERGY_LABELS[a.answer] ?? a.answer) : (SENSITIVITY_LABELS[a.answer] ?? a.answer);
}

/** The deductions the user's answers make on the demo product — the exact rules the score applied. */
export function getDemoAdjustments(profile: OnboardingProfile | null): UserAdjustment[] {
  return getUserAdjustments(DEMO_PRODUCT, profile);
}

function personalizedSummary(score: number, baseline: number, adjustments: UserAdjustment[]): string {
  if (adjustments.length === 0) {
    return `Nothing in this bar clashes with your answers, so it stays at ${baseline}. It's still sugary and processed.`;
  }
  const allergy = adjustments.find((a) => a.kind === "allergy");
  if (allergy) {
    return `Not for you: it contains ${adjustmentAnswerLabel(allergy)}, which is on your allergy list. That takes it from ${baseline} to ${score}.`;
  }
  const names = adjustments.map(adjustmentAnswerLabel);
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
  return `Lower for you: it has ${list}, which you told us bother you. That takes it from ${baseline} to ${score}.`;
}

/**
 * The demo scan result. With no profile it's the generic scan anyone would
 * get; with the user's answers the scores (and flags, via the result screen)
 * are personalized.
 *
 * Pass `showRecall: true` (problem-hook only) to surface the real 2016
 * Class I recall so the locked banner appears in the first example scan.
 * The rescored scan (gut-score) omits this flag, so the banner is gone there.
 */
export function getDemoScanResult(profile: OnboardingProfile | null, { showRecall = false } = {}): ScanResult {
  ensureAdopted();
  const scores = scoreCanonicalProduct(DEMO_PRODUCT, profile);
  const baseline = Math.round(scoreCanonicalProduct(DEMO_PRODUCT, null).gut_score);
  const bakedInsight = BAKED_RESULT.analysis.productInsight!;
  const insight = enrichment?.insight ?? bakedInsight;
  const adjustments = profile ? getDemoAdjustments(profile) : [];
  const score = Math.round(scores.gut_score);
  const summary = profile ? personalizedSummary(score, baseline, adjustments) : undefined;

  const demoRecallDetails =
    showRecall && bakedInsight.recallHistory
      ? { ...bakedInsight.recallHistory, status: "found" as const }
      : undefined;

  return {
    ...BAKED_RESULT,
    gut_score: scores.gut_score,
    bloat_score: scores.bloat_score,
    skin_score: scores.skin_score,
    energy_score: scores.energy_score,
    digestion_score: scores.digestion_score,
    analysis: {
      ...BAKED_RESULT.analysis,
      ...(enrichment
        ? {
            summary: enrichment.summary,
            tips: enrichment.tips,
            ingredientAnalysis: enrichment.ingredientAnalysis,
            impactDetails: enrichment.impactDetails,
          }
        : {}),
      productInsight: {
        ...insight,
        recallStatus: demoRecallDetails ? "found" : bakedInsight.recallStatus,
        recallDetails: demoRecallDetails,
        recallHistory: bakedInsight.recallHistory,
        recallMatchVersion: bakedInsight.recallMatchVersion,
        recallMatchKind: demoRecallDetails ? "upc" : insight.recallMatchKind,
        productImageSource: DEMO_SCAN_PHOTO,
        gutsyScore: scores.gut_score,
        alternatives: [],
        ...(summary ? { healthSummary: summary, gutReaction: summary } : {}),
      },
    },
  };
}

export function getDemoScores(profile: OnboardingProfile | null): { generic: number; personal: number } {
  return {
    generic: Math.round(scoreCanonicalProduct(DEMO_PRODUCT, null).gut_score),
    personal: Math.round(scoreCanonicalProduct(DEMO_PRODUCT, profile).gut_score),
  };
}

// ── Swap ─────────────────────────────────────────────────────────────────────

const DIET_EXCLUDES: Record<string, RegExp> = {
  vegan: /milk|whey|casein|cream|butter|cheese|yogurt|egg|honey|gelatin|collagen/,
  vegetarian: /gelatin|collagen|beef|pork|chicken|fish|anchov/,
  "dairy-free": /milk|whey|casein|cream|butter|cheese|yogurt|lactose/,
  "gluten-free": /wheat|barley|\brye\b|malt/,
};

function fitsDiet(product: ProductInfo, diet: string | null | undefined): boolean {
  const key = (diet ?? "").toLowerCase();
  const ing = (product.ingredients ?? "").toLowerCase();
  if (key.startsWith("keto")) return (product.nutrition?.sugar_g ?? 100) <= 10;
  const exclude = Object.entries(DIET_EXCLUDES).find(([k]) => key.startsWith(k))?.[1];
  return exclude ? !exclude.test(ing) : true;
}

/** The best real swap for this user: highest score under their answers, fits their diet, clearly better. */
export function getDemoSwap(profile: OnboardingProfile | null): AlternativeProduct | null {
  const current = scoreCanonicalProduct(DEMO_PRODUCT, profile).gut_score;
  const seeds = bakedSeeds as unknown as Record<string, ProductInfo>;
  let best: AlternativeProduct | null = null;
  for (const barcode of SWAP_POOL_BARCODES) {
    const product = seeds[barcode];
    if (!product || !fitsDiet(product, profile?.diet)) continue;
    const scores = scoreCanonicalProduct(product, profile);
    if (!best || scores.gut_score > best.scores.gut_score) {
      best = { product, scores, mode: "better" };
    }
  }
  if (!best || best.scores.gut_score - current < MIN_SWAP_GAIN) return null;
  // Only claim what the two records actually show.
  const reasons: string[] = [];
  if (profile && getDemoAdjustments(profile).length > 0 && getUserAdjustments(best.product, profile).length === 0) {
    reasons.push("nothing on your watch list");
  }
  const demoSugar = DEMO_PRODUCT.nutrition?.sugar_g;
  const swapSugar = best.product.nutrition?.sugar_g;
  if (typeof demoSugar === "number" && typeof swapSugar === "number" && swapSugar <= demoSugar / 2) {
    reasons.push("less than half the sugar");
  }
  const why =
    reasons.length > 0 ? reasons.join(", ") : `scores ${Math.round(best.scores.gut_score - current)} points higher`;
  best.whyBetter = why[0].toUpperCase() + why.slice(1) + ".";
  return best;
}
