/**
 * Product scan result model for the health-focused scan results screen.
 */

import type { ImageSourcePropType } from "react-native";
import type { RecallDetails, RecallStatus } from "@/lib/product-recalls";

export type HealthGrade = "Excellent" | "Good" | "Okay" | "Poor" | "Avoid";

export type IngredientLevel = "hi" | "med" | "lo" | "ben" | "neutral";

export interface AtAGlanceAdditive {
  name: string;
  category: string;
}

export interface AtAGlance {
  /** Shown to people: matches the rows tagged "Additive". The score has its own, shorter list. */
  additivesCount: number;
  additives: AtAGlanceAdditive[];
  topFlags: string[];
  seedOils: string | null;
  processingLevel: string;
  sugarAliasCount: number;
  allergens: string[];
  /** What the product record lists ("Glass"), or "Not listed". */
  packaging: string;
  /** The record's own tags. Missing on scans saved when packaging was still a guess, so those stay unlisted. */
  packagingTags?: string[];
  realFoodRatio: number;
  /** Ingredient lines classified as recognizable whole-food (per real-food heuristic). */
  naturalIngredients?: string[];
  /** Ingredient lines classified as ultra-processed / additive-like. */
  processedIngredients?: string[];
}

export interface RegulatoryStatus {
  body: string;
  flag: string;
  status: string;
}

export type QuantityTier = "major" | "moderate" | "trace";

export interface ProductIngredient {
  name: string;
  role: string;
  /** Additives printed only inside this ingredient's brackets, so they have no row of their own. */
  additivesInside?: string[];
  level: IngredientLevel;
  badge: string;
  /** 0-based position on the ingredients label. */
  labelIndex?: number;
  /** Parsed from label text when present, e.g. "cocoa (12%)". */
  percentEstimate?: number;
  quantityTier?: QuantityTier;
  /** Label position + nutrition cross-link for the card subtitle. */
  quantityContext?: string;
  /** risk tier × label position weight — used for filtered sorting. */
  relevanceScore?: number;
  /** Presence-based level before nutrition/position display adjustment. */
  intrinsicLevel?: IngredientLevel;
  whatItIs: string;
  /** Primary health-impact copy (holistic framing). */
  gutImpact: string;
  /** Preferred alias for gutImpact in newer payloads. */
  healthImpact?: string;
  positives: string[];
  concerns: string[];
  riskContext: string;
  regulatoryStatus: RegulatoryStatus[];
}

export interface HealthFlag {
  name: string;
  severity: "High" | "Medium" | "Low" | "Low–Med" | "Benefit";
  dotColor: "red" | "amber" | "green";
  detail: string;
  isRelevant: boolean;
}

export interface ProductAlternative {
  productName: string;
  brandName: string;
  imageUrl?: string;
  gutsyScore: number;
  reason: string;
  barcode?: string;
  mode?: "better" | "peer" | "best_available";
}

/** Grounding for the AI-written scan summary: the rule text it replaces and the facts block it may use. */
export interface SummaryFacts {
  v: 1;
  ruleText: string;
  text: string;
}

export interface ProductInsight {
  productName: string;
  brandName: string;
  parentCompany?: string;
  productImageUrl?: string;
  /** Bundled asset for local menu photos — faster than URI round-trip. */
  productImageSource?: ImageSourcePropType;
  /** cover for food photos; contain for chain-logo fallback thumbnails */
  productImageContentFit?: "cover" | "contain";
  gutsyScore: number;
  healthGrade: HealthGrade;
  /** One-line overall health summary (legacy field name). */
  gutReaction: string;
  /** Preferred alias for gutReaction in newer payloads. */
  healthSummary?: string;
  /** What the AI summary may use (lib/ai-scan-summary.ts). Absent on older scans: they keep their text. */
  summaryFacts?: SummaryFacts;
  /**
   * The AI rewrite of the rule text, fetched during the scan so the card shows its
   * final words at once. Absent when the AI was off, slow or failed its checks.
   */
  aiSummary?: string;
  /** Result of the openFDA recall lookup; "unknown" when not checked. */
  recallStatus: RecallStatus;
  recallDetails?: RecallDetails;
  /** Present only when recallStatus is "clear": a past, now-resolved recall on this product/brand. */
  recallHistory?: RecallDetails;
  /**
   * Present only when recallStatus is "found": how the match was made.
   * "upc" = barcode confirmed this exact product; "name" = probable match by brand/name.
   */
  recallMatchKind?: "upc" | "name";
  /**
   * The RECALL_MATCH_VERSION at the time this insight was built.
   * Absent on results stored before versioning was added.
   * Components use this to decide whether to re-run a live recall check.
   */
  recallMatchVersion?: number;
  atAGlance: AtAGlance;
  ingredients: ProductIngredient[];
  /** Total on-label ingredients analyzed; may exceed displayed card count. */
  ingredientsAnalyzedCount?: number;
  healthFlags: HealthFlag[];
  alternatives: ProductAlternative[];
}
