/**
 * Industry-standard ingredient presentation: presence-based hazard flags
 * cross-linked to per-serving nutrition and label position for relevance.
 */

import { lookupAdditiveProfile } from "@/lib/additive-profiles";
import { hasPotassiumBromate, splitOutBromate } from "@/lib/bromate";
import { isSameIngredient } from "@/lib/ingredient-analysis";
import { splitOilBlend } from "@/lib/seed-oils";
import { stripIngredientMarkup } from "@/lib/ingredient-normalize";
import { isKnownAdditiveName } from "@/lib/scan-result/additive-detection";
import { getIngredientLevelStyles } from "@/lib/scan-result/risk-colors";
import type { IngredientLevel, ProductIngredient } from "@/types/product-scan";
import type { ScanNutrition } from "@/types/scan";

export type QuantityTier = "major" | "moderate" | "trace";

type NutritionLink = "sugar" | "sodium";
type ServingTier = "low" | "moderate" | "high";

const LEVEL_SEVERITY: Record<IngredientLevel, number> = {
  hi: 0,
  med: 1,
  lo: 2,
  ben: 3,
  neutral: 4,
};

export function parsePercentFromLabel(raw: string): number | undefined {
  // "Contains 2% or less of…" is a ceiling for the rest of the label, not this item's amount.
  const match = raw.match(/(\d+(?:[.,]\d+)?)\s*%(?!\s*or\s+less)/i);
  if (!match) return undefined;
  const value = parseFloat(match[1].replace(",", "."));
  return Number.isFinite(value) ? value : undefined;
}

/** Label-order weight (1st ingredient weighs most). Index is 0-based. */
export function labelPositionWeight(index: number): number {
  if (index <= 0) return 1;
  if (index <= 2) return 0.8;
  if (index <= 5) return 0.5;
  return 0.2;
}

export function quantityTierFromPosition(index: number, percent?: number): QuantityTier {
  if (percent != null) {
    if (percent >= 15) return "major";
    if (percent >= 5) return "moderate";
    return "trace";
  }
  if (index <= 2) return "major";
  if (index <= 7) return "moderate";
  return "trace";
}

function sugarServingTier(sugarG?: number): ServingTier | undefined {
  if (sugarG == null || Number.isNaN(sugarG)) return undefined;
  if (sugarG < 5) return "low";
  if (sugarG <= 15) return "moderate";
  return "high";
}

function sodiumServingTier(sodiumMg?: number): ServingTier | undefined {
  if (sodiumMg == null || Number.isNaN(sodiumMg)) return undefined;
  if (sodiumMg < 200) return "low";
  if (sodiumMg <= 600) return "moderate";
  return "high";
}

function detectNutritionLink(name: string): NutritionLink | null {
  const n = name.toLowerCase();
  if (
    /\bsugar\b|sucrose|fructose|glucose|dextrose|maltose|syrup|hfcs|honey|molasses|agave|invert sugar/.test(
      n,
    )
  ) {
    return "sugar";
  }
  if (/\bsalt\b|sodium|sodium chloride/.test(n)) return "sodium";
  return null;
}

function ordinal(index: number): string {
  const i = index + 1;
  const v = i % 100;
  if (v >= 11 && v <= 13) return `${i}th`;
  switch (i % 10) {
    case 1:
      return `${i}st`;
    case 2:
      return `${i}nd`;
    case 3:
      return `${i}rd`;
    default:
      return `${i}th`;
  }
}

/** 22 → "22", 4.55 → "4.6": whole grams from 10 up, one decimal below. */
function roundGrams(value: number): string {
  if (value >= 10) return String(Math.round(value));
  return String(Math.round(value * 10) / 10);
}

function formatNutritionPhrase(
  link: NutritionLink,
  nutrition: ScanNutrition,
  tier: ServingTier,
): string {
  if (link === "sugar" && nutrition.sugar_g != null) {
    return `${roundGrams(nutrition.sugar_g)}g sugar/serving (${tier})`;
  }
  if (link === "sodium" && nutrition.sodium_mg != null) {
    return `${Math.round(nutrition.sodium_mg)}mg sodium/serving (${tier})`;
  }
  return link === "sugar"
    ? `sugar ${tier} per serving`
    : `sodium ${tier} per serving`;
}

function baseConcernScore(level: IngredientLevel): number {
  switch (level) {
    case "hi":
      return 100;
    case "med":
      return 60;
    case "lo":
      return 30;
    case "ben":
      return 0;
    default:
      return 5;
  }
}

function isAdditiveIngredient(name: string, role?: string): boolean {
  if (role === "Additive") return true;
  return isKnownAdditiveName(name) || Boolean(lookupAdditiveProfile(name));
}

function adjustDisplayLevelForNutrition(
  intrinsicLevel: IngredientLevel,
  link: NutritionLink | null,
  servingTier: ServingTier | undefined,
  qtyTier: QuantityTier,
  isAdditive: boolean,
): IngredientLevel {
  if (isAdditive || intrinsicLevel === "ben" || intrinsicLevel === "neutral") {
    return intrinsicLevel;
  }
  if (!link || !servingTier) return intrinsicLevel;

  if (link === "sugar") {
    if (intrinsicLevel === "hi" && servingTier === "low") {
      if (qtyTier === "trace") return "lo";
      if (qtyTier === "moderate") return "med";
      return "med";
    }
    if (intrinsicLevel === "hi" && servingTier === "moderate" && qtyTier === "trace") {
      return "lo";
    }
    if (intrinsicLevel === "med" && servingTier === "low" && qtyTier === "trace") {
      return "lo";
    }
  }

  if (link === "sodium") {
    if (intrinsicLevel === "hi" && servingTier === "low" && qtyTier === "trace") {
      return "lo";
    }
    if (intrinsicLevel === "med" && servingTier === "low" && qtyTier === "trace") {
      return "neutral";
    }
  }

  return intrinsicLevel;
}

function effectivePositionWeight(index: number, name: string, role?: string): number {
  const base = labelPositionWeight(index);
  if (isAdditiveIngredient(name, role)) return Math.max(base, 0.7);
  return base;
}

function ingredientKey(name: string): string {
  return stripIngredientMarkup(name).toLowerCase().replace(/\s+/g, " ").trim();
}

function namesMatchLoose(a: string, b: string): boolean {
  const ka = ingredientKey(a);
  const kb = ingredientKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  if (ka.length > 3 && kb.length > 3 && (ka.includes(kb) || kb.includes(ka))) return true;
  return false;
}

function resolveLabelIndex(
  name: string,
  fallbackIndex: number,
  rawLabel: string[],
): { labelIndex: number; rawLine?: string; insideLine?: boolean } {
  // The same ingredient under another name first, so "High Fructose Corn Syrup" isn't
  // placed at the "corn syrup" line just because it contains those words.
  const same = rawLabel.findIndex((line) => splitOilBlend(String(line)).flatMap(splitOutBromate).some((part) => isSameIngredient(name, part)));
  if (same >= 0) {
    const rawLine = String(rawLabel[same]);
    // Printed inside the flour's brackets: the flour's place and percentage aren't its own.
    const insideLine = hasPotassiumBromate(name) && splitOutBromate(rawLine).length > 1 && !hasPotassiumBromate(rawLine.split(/[([]/)[0]);
    return insideLine ? { labelIndex: same, insideLine } : { labelIndex: same, rawLine };
  }
  for (let i = 0; i < rawLabel.length; i++) {
    const line = String(rawLabel[i]);
    if (namesMatchLoose(name, stripIngredientMarkup(line))) {
      return { labelIndex: i, rawLine: line };
    }
  }
  return {
    labelIndex: Math.min(fallbackIndex, Math.max(0, rawLabel.length - 1)),
    rawLine: rawLabel[fallbackIndex],
  };
}

export function computeQuantityAwarePresentation(
  name: string,
  intrinsicLevel: IngredientLevel,
  options: {
    labelIndex: number;
    rawLabelLine?: string;
    /** Part of another ingredient ("flour (…, potassium bromate)"), so a small amount. */
    insideLine?: boolean;
    nutrition?: ScanNutrition;
    role?: string;
  },
): Pick<
  ProductIngredient,
  | "labelIndex"
  | "percentEstimate"
  | "quantityTier"
  | "quantityContext"
  | "relevanceScore"
  | "intrinsicLevel"
  | "level"
  | "badge"
> {
  const percent = options.rawLabelLine
    ? parsePercentFromLabel(options.rawLabelLine)
    : undefined;
  const qtyTier = options.insideLine ? "trace" : quantityTierFromPosition(options.labelIndex, percent);
  const nutrition = options.nutrition ?? {};
  const link = detectNutritionLink(name);
  const isAdditive = isAdditiveIngredient(name, options.role);

  const contextParts: string[] = [
    options.insideLine ? `Inside the ${ordinal(options.labelIndex)} ingredient` : `Listed ${ordinal(options.labelIndex)}`,
  ];
  if (percent != null) contextParts.push(`${percent}% of product`);

  let servingTier: ServingTier | undefined;
  if (link === "sugar") servingTier = sugarServingTier(nutrition.sugar_g);
  else if (link === "sodium") servingTier = sodiumServingTier(nutrition.sodium_mg);

  if (link && servingTier) {
    contextParts.push(formatNutritionPhrase(link, nutrition, servingTier));
  }

  const displayLevel = adjustDisplayLevelForNutrition(
    intrinsicLevel,
    link,
    servingTier,
    qtyTier,
    isAdditive,
  );
  const positionWeight = effectivePositionWeight(options.labelIndex, name, options.role);
  const relevanceScore = baseConcernScore(intrinsicLevel) * positionWeight;
  const styles = getIngredientLevelStyles(displayLevel);

  return {
    labelIndex: options.labelIndex,
    percentEstimate: percent,
    quantityTier: qtyTier,
    quantityContext: contextParts.join(" · "),
    relevanceScore,
    intrinsicLevel,
    level: displayLevel,
    badge: styles.badgeLabel,
  };
}

/**
 * `servingNutrition` must be per serving (not per 100 g): the rows say
 * "sugar/serving" and the low/moderate/high cut-offs are per serving. Leave it
 * out when the serving weight isn't known; rows then show label order only.
 */
export function enrichProductIngredientsWithQuantityContext(
  ingredients: ProductIngredient[],
  rawLabelIngredients: string[] | undefined,
  servingNutrition: ScanNutrition | undefined,
): ProductIngredient[] {
  const nutrition = servingNutrition;
  const raw = rawLabelIngredients ?? [];

  return ingredients.map((item, fallbackIndex) => {
    const intrinsicLevel = item.intrinsicLevel ?? item.level;
    const { labelIndex, rawLine, insideLine } = resolveLabelIndex(item.name, fallbackIndex, raw);
    const fields = computeQuantityAwarePresentation(item.name, intrinsicLevel, {
      labelIndex,
      rawLabelLine: rawLine,
      insideLine,
      nutrition,
      role: item.role,
    });

    return {
      ...item,
      ...fields,
    };
  });
}

export function compareIngredientsByLabelOrder(a: ProductIngredient, b: ProductIngredient): number {
  const ai = a.labelIndex ?? 999;
  const bi = b.labelIndex ?? 999;
  if (ai !== bi) return ai - bi;
  return LEVEL_SEVERITY[a.level] - LEVEL_SEVERITY[b.level];
}

export function compareIngredientsByRelevance(a: ProductIngredient, b: ProductIngredient): number {
  const scoreDelta = (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0);
  if (scoreDelta !== 0) return scoreDelta;
  return LEVEL_SEVERITY[a.level] - LEVEL_SEVERITY[b.level];
}
