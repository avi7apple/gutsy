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
 * The bake includes the ingredient cards (from the bundled ingredient library),
 * so onboarding's demo makes no network or AI calls.
 */
import bakedSeeds from "@/lib/alternative-seeds/baked-products.json";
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
 * The one swap everyone sees, like the bar itself: Aloha Blueberry Organic
 * Protein Bar. Same 25 g protein, a third of the sugar, and none of the demo
 * bar's allergens; it scores 66 under every answer except a tree-nut allergy
 * (it has cashews). Picking the best per user meant answers that penalised
 * every bar got a red "swap".
 */
const SWAP_BARCODE = "0842096160615";
/** Same bar as the app's own fallback-pick threshold: a swap must be clearly better. */
const MIN_SWAP_GAIN = 8;

let adopted = false;
/** Register the demo record so cards comparing against it use exactly this record. */
function ensureAdopted(): void {
  if (adopted) return;
  adopted = true;
  adoptCanonicalProduct(DEMO_PRODUCT, { minimum: "data" });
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
 */
export function getDemoScanResult(profile: OnboardingProfile | null): ScanResult {
  ensureAdopted();
  const scores = scoreCanonicalProduct(DEMO_PRODUCT, profile);
  const baseline = Math.round(scoreCanonicalProduct(DEMO_PRODUCT, null).gut_score);
  const bakedInsight = BAKED_RESULT.analysis.productInsight!;
  const adjustments = profile ? getDemoAdjustments(profile) : [];
  const score = Math.round(scores.gut_score);
  const summary = profile ? personalizedSummary(score, baseline, adjustments) : undefined;

  return {
    ...BAKED_RESULT,
    gut_score: scores.gut_score,
    bloat_score: scores.bloat_score,
    skin_score: scores.skin_score,
    energy_score: scores.energy_score,
    digestion_score: scores.digestion_score,
    analysis: {
      ...BAKED_RESULT.analysis,
      productInsight: {
        ...bakedInsight,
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
  vegan: /milk|whey|casein|cream|butter|cheese|yogurt|\beggs?\b|honey|gelatin|collagen/,
  vegetarian: /gelatin|collagen|beef|pork|chicken|fish|anchov/,
  "dairy-free": /milk|whey|casein|cream|butter|cheese|yogurt|lactose/,
  "gluten-free": /wheat|barley|\brye\b|malt/,
};

/**
 * Plant ingredients named like dairy ("sunflower seed butter", "oat milk", "cocoa
 * butter"). Removed before the diet check, so a vegan bar isn't turned away for them.
 */
const PLANT_LOOKALIKES =
  /\b(?:sunflower|pumpkin|sesame|hemp|seed|nut|peanut|almond|cashew|hazelnut|pecan|walnut|pistachio|macadamia|cocoa|cacao|shea|coconut|soy|oat|rice)(?:\s+seed)?\s+(?:butter|milk|cream)s?\b|\bcream of tartar\b|\bbutternut\b/g;

function fitsDiet(product: ProductInfo, diet: string | null | undefined): boolean {
  const key = (diet ?? "").toLowerCase();
  const ing = (product.ingredients ?? "").toLowerCase().replace(PLANT_LOOKALIKES, " ");
  if (key.startsWith("keto")) return (product.nutrition?.sugar_g ?? 100) <= 10;
  const exclude = Object.entries(DIET_EXCLUDES).find(([k]) => key.startsWith(k))?.[1];
  return exclude ? !exclude.test(ing) : true;
}

/** The fixed swap, scored under the user's answers. Never offered when it holds one of their allergens. */
export function getDemoSwap(profile: OnboardingProfile | null): AlternativeProduct | null {
  const current = scoreCanonicalProduct(DEMO_PRODUCT, profile).gut_score;
  const product = (bakedSeeds as unknown as Record<string, ProductInfo>)[SWAP_BARCODE];
  if (!product || !fitsDiet(product, profile?.diet)) return null;
  if (profile && getUserAdjustments(product, profile).some((a) => a.kind === "allergy")) return null;
  const best: AlternativeProduct = { product, scores: scoreCanonicalProduct(product, profile), mode: "better" };
  if (best.scores.gut_score - current < MIN_SWAP_GAIN) return null;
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
