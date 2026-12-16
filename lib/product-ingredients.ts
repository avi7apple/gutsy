/**
 * Shared mapping from scan analysis → ProductIngredient cards for the UI.
 * Merges rich LLM insight copy onto the full analysis list (no display cap).
 */

import { lookupAdditiveProfile } from "@/lib/additive-profiles";
import {
  getGenericHonestPositives,
  getStaplePositives,
  getCategoryWhatItIs,
  getStapleWhatItIs,
  isThinWhatItIs,
} from "@/lib/ingredient-staple-copy";
import {
  isInsideLabelLine,
  isSameIngredient,
  reconcileAnalysisItems,
  ruleBasedAnalyzeIngredients,
  type AnalyzedIngredient,
  type IngredientImpact,
} from "@/lib/ingredient-analysis";
import { matchIngredientDbEntry } from "@/lib/ingredient-db";
import { stripIngredientMarkup } from "@/lib/ingredient-normalize";
import { isKnownAdditiveName } from "@/lib/scan-result/additive-detection";
import { getIngredientLevelStyles } from "@/lib/scan-result/risk-colors";
import { uniquePhrases } from "@/lib/ingredient-detail-content";
import { labelAmounts } from "@/lib/scan-description";
import { enrichProductIngredientsWithQuantityContext } from "@/lib/ingredient-quantity-context";
import type { IngredientLevel, ProductIngredient } from "@/types/product-scan";
import type { ScanNutrition, ScanResult } from "@/types/scan";

const LEVEL_SEVERITY: Record<IngredientLevel, number> = {
  hi: 0,
  med: 1,
  lo: 2,
  ben: 3,
  neutral: 4,
};

function impactToLevel(impact: string): IngredientLevel {
  if (impact === "negative") return "hi";
  if (impact === "moderate") return "med";
  if (impact === "positive") return "ben";
  if (impact === "neutral") return "neutral";
  return "neutral";
}

function additiveRiskToLevel(risk: string): IngredientLevel {
  if (risk === "high") return "hi";
  if (risk === "moderate") return "med";
  if (risk === "low") return "lo";
  return "neutral";
}

function pickMoreSevereLevel(a: IngredientLevel, b: IngredientLevel): IngredientLevel {
  return LEVEL_SEVERITY[a] <= LEVEL_SEVERITY[b] ? a : b;
}

const ADDITIVE_ROLE_RE = /\badditive\b/i;

/**
 * Whole foods and food proteins (egg, dried egg, milk, nuts, fruit) are
 * ingredients, not additives, even when they sit in the "2% or less" part of
 * the label or an AI pass called them one.
 */
export function isWholeFoodIngredient(name: string): boolean {
  const clean = stripIngredientMarkup(name);
  if (isKnownAdditiveName(clean) || lookupAdditiveProfile(clean)) return false;
  const entry = matchIngredientDbEntry(clean.toLowerCase());
  return entry?.category === "whole_food" || entry?.category === "protein";
}

function sanitizeProductIngredient(item: ProductIngredient): ProductIngredient {
  const name = stripIngredientMarkup(item.name);
  const whatItIs = item.whatItIs ? stripIngredientMarkup(item.whatItIs) : item.whatItIs;
  const role =
    item.role && ADDITIVE_ROLE_RE.test(item.role) && isWholeFoodIngredient(name) ? "Ingredient" : item.role;
  if (name === item.name && whatItIs === item.whatItIs && role === item.role) return item;
  return { ...item, name, whatItIs, role };
}

function ingredientKey(name: string): string {
  return stripIngredientMarkup(name).toLowerCase().replace(/\s+/g, " ").trim();
}

function namesMatch(a: string, b: string): boolean {
  const ka = ingredientKey(a);
  const kb = ingredientKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  if (ka.length > 3 && kb.length > 3 && (ka.includes(kb) || kb.includes(ka))) return true;
  return false;
}

function isListedInBase(item: ProductIngredient, base: ProductIngredient[]): boolean {
  return base.some((b) => namesMatch(b.name, item.name) || isSameIngredient(b.name, item.name));
}

function isRichInsightItem(item: ProductIngredient): boolean {
  const hasBullets = (item.concerns?.length ?? 0) >= 2 || (item.positives?.length ?? 0) >= 2;
  const whatLen = item.whatItIs?.trim().length ?? 0;
  return hasBullets || whatLen >= 120;
}

/** True when LLM or raw-list fallback produced thin, all-neutral cards. */
export function isWeakIngredientList(items: ProductIngredient[]): boolean {
  if (items.length === 0) return true;
  if (items.some((item) => /<[^>]+>/.test(item.name))) return true;

  const neutralCount = items.filter((item) => item.level === "neutral").length;
  const mostlyNeutral = neutralCount >= Math.ceil(items.length * 0.8);
  const avgCopyLen =
    items.reduce((sum, item) => sum + (item.whatItIs?.trim().length ?? 0), 0) / items.length;

  const hasActionableCopy = items.some(
    (item) =>
      item.level !== "neutral" ||
      (item.concerns?.length ?? 0) > 0 ||
      (item.positives?.length ?? 0) > 0,
  );

  if (hasActionableCopy && !mostlyNeutral) return false;

  const richBullets =
    items.some((item) => (item.concerns?.length ?? 0) >= 2) ||
    items.some((item) => (item.positives?.length ?? 0) >= 2);

  return (
    mostlyNeutral ||
    (!richBullets && avgCopyLen < 80) ||
    items.every((item) => /^Component of /i.test(item.whatItIs ?? ""))
  );
}

function enrichWithInsightCopy(
  analysisItem: ProductIngredient,
  insightItems: ProductIngredient[],
): ProductIngredient {
  const match =
    insightItems.find((i) => isSameIngredient(i.name, analysisItem.name)) ??
    insightItems.find((i) => namesMatch(i.name, analysisItem.name));
  if (!match) return analysisItem;

  const whatItIs =
    match.whatItIs?.trim() && !isThinWhatItIs(match.whatItIs)
      ? match.whatItIs
      : analysisItem.whatItIs;

  return {
    ...analysisItem,
    whatItIs,
    concerns: match.concerns?.length ? match.concerns : analysisItem.concerns,
    positives: match.positives?.length ? match.positives : analysisItem.positives,
    riskContext: match.riskContext?.trim() || analysisItem.riskContext,
    regulatoryStatus:
      match.regulatoryStatus?.length ? match.regulatoryStatus : analysisItem.regulatoryStatus,
    role: match.role || analysisItem.role,
    level: analysisItem.level,
    badge: analysisItem.badge,
  };
}

/**
 * Full label coverage: every analyzed ingredient becomes a card.
 * Rich LLM insight copy is merged in by name match when available.
 */
export function mergeProductIngredients(
  insightItems: ProductIngredient[],
  analysisItems: ProductIngredient[],
  label: string[] = [],
): ProductIngredient[] {
  const insight = insightItems.map(sanitizeProductIngredient);
  const analysis = analysisItems.map(sanitizeProductIngredient);

  if (analysis.length === 0) {
    return insight;
  }

  const merged = analysis.map((item) => enrichWithInsightCopy(item, insight));

  for (const item of insight) {
    if (isListedInBase(item, merged)) continue;
    if (item.level !== "hi" && isInsideLabelLine(item.name, label)) continue;
    merged.push(item);
  }

  return merged;
}

export function countAnalyzedIngredients(result: ScanResult): number {
  const fromAnalysis = result.analysis.ingredientAnalysis?.items?.length ?? 0;
  const fromLabel = result.ingredients?.length ?? 0;
  return Math.max(fromAnalysis, fromLabel);
}

/**
 * Nutrition per serving for the ingredient rows. Chain menu items are stored
 * per serving already; barcode and photo scans are per 100 g and are scaled by
 * the label's serving weight. Unknown serving weight → undefined (no per-serving
 * figure is better than a per-100 g one labelled as per serving).
 */
function servingNutritionFor(result: ScanResult): ScanNutrition | undefined {
  const n = result.nutrition;
  if (!n) return undefined;
  if (result.scan_type === "chain_menu") return n;
  const { serving } = labelAmounts({
    nutrition: n,
    nutrition_basis: "per_100g",
    serving_size_display: result.analysis?.serving_size_display,
  });
  return serving;
}

export function prepareIngredientsForDisplay(
  productInsightIngredients: ProductIngredient[] | undefined,
  result: ScanResult,
): { ingredients: ProductIngredient[]; totalAnalyzed: number } {
  const fromInsight = (productInsightIngredients ?? []).map(sanitizeProductIngredient);
  const fromAnalysis = mapIngredientsFromAnalysis(result).map(sanitizeProductIngredient);
  const totalAnalyzed = countAnalyzedIngredients(result);
  const rawLabel = Array.isArray(result.ingredients)
    ? result.ingredients.map((s) => String(s))
    : undefined;
  const merged = mergeProductIngredients(fromInsight, fromAnalysis, rawLabel);
  const enriched = enrichProductIngredientsWithQuantityContext(
    merged,
    rawLabel,
    servingNutritionFor(result),
  );

  return {
    ingredients: enriched,
    totalAnalyzed: Math.max(totalAnalyzed, enriched.length),
  };
}

function firstRegulatoryLine(text: string): string {
  const trimmed = text.replace(/\s+/g, " ").trim();
  const match = trimmed.match(/^[^.!?]+[.!?]/);
  return match ? match[0].trim() : trimmed.slice(0, 120);
}

function buildConcerns(impact: IngredientImpact, whyMatters: string, fromItem?: string[]): string[] {
  if (fromItem?.length) return uniquePhrases(fromItem).slice(0, 4);
  if (impact === "negative" || impact === "moderate") {
    return uniquePhrases([whyMatters]).slice(0, 4);
  }
  return [];
}

function buildPositives(
  impact: IngredientImpact,
  level: IngredientLevel,
  displayName: string,
  whyMatters: string,
  fromItem?: string[],
): string[] {
  if (fromItem?.length) return uniquePhrases(fromItem).slice(0, 4);

  const staple = getStaplePositives(displayName);
  if (staple.length >= 2) return staple.slice(0, 4);

  if (impact === "positive" || impact === "moderate") {
    const fromWhy = uniquePhrases([whyMatters]);
    if (fromWhy.length) return fromWhy.slice(0, 4);
  }

  if (staple.length > 0) return staple;

  return getGenericHonestPositives(level).slice(0, 3);
}

function isHealthClaimText(text: string): boolean {
  return /may cause|linked to|associated with|increases risk|concern|carcinogen|inflamm|metabolic|blood sugar|insulin|allerg|disrupt|bloat|gut barrier|microbiome/i.test(
    text,
  );
}

function buildWhatItIsFromItem(
  item: AnalyzedIngredient,
  additive: ReturnType<typeof lookupAdditiveProfile>,
): string {
  if (item.whatItIs?.trim() && !isThinWhatItIs(item.whatItIs)) {
    return item.whatItIs.trim();
  }

  const staple = getStapleWhatItIs(item.displayName);
  if (staple) return staple;

  if (additive?.whatItIs) {
    const paras = additive.whatItIs.split(/\n\n+/).slice(0, 2);
    const joined = paras
      .map((p) => p.trim())
      .filter((p) => p.length > 0 && !isHealthClaimText(p))
      .join(" ");
    if (joined.length >= 80) return joined;
  }

  if (staple) return staple;

  return getCategoryWhatItIs(item.displayName);
}

export function mapAnalysisItemsToProductIngredients(
  items: AnalyzedIngredient[],
  _productName?: string,
): ProductIngredient[] {
  return items.map((item) => {
    const displayName = stripIngredientMarkup(item.displayName);
    const additive = lookupAdditiveProfile(displayName);
    const levelFromImpact = impactToLevel(item.impact);
    const level = additive
      ? pickMoreSevereLevel(levelFromImpact, additiveRiskToLevel(additive.riskLevel))
      : levelFromImpact;
    const styles = getIngredientLevelStyles(level);
    const isAdditive =
      isKnownAdditiveName(displayName) ||
      Boolean(additive) ||
      (item.tier === "micro" && !isWholeFoodIngredient(displayName));
    const role =
      item.tier === "main"
        ? "Primary ingredient"
        : isAdditive
          ? "Additive"
          : "Supporting";

    const whyMatters = item.whyMatters.trim();
    const whatItIs = buildWhatItIsFromItem(item, additive);
    const concerns = buildConcerns(item.impact, whyMatters, item.concerns);
    const positives = buildPositives(item.impact, level, displayName, whyMatters, item.positives);

    return {
      name: displayName,
      role,
      level,
      intrinsicLevel: level,
      badge: styles.badgeLabel,
      whatItIs,
      gutImpact: "",
      healthImpact: "",
      positives,
      concerns,
      riskContext: item.riskContext || (additive?.safetyStatus ? firstRegulatoryLine(additive.safetyStatus) : ""),
      regulatoryStatus: item.regulatoryStatus?.length
        ? item.regulatoryStatus
        : [{ body: "FDA", flag: "🇺🇸", status: "Generally recognized" }],
    };
  });
}

export function mapIngredientsFromAnalysis(result: ScanResult): ProductIngredient[] {
  const productName = result.product_name ?? result.food_name ?? "this product";
  const rawItems = result.analysis.ingredientAnalysis?.items ?? [];
  if (rawItems.length > 0) {
    const items = reconcileAnalysisItems(
      rawItems,
      Array.isArray(result.ingredients) ? result.ingredients.map((s) => String(s)) : undefined,
      productName,
    );
    return mapAnalysisItemsToProductIngredients(items, productName);
  }

  const raw = result.ingredients;
  if (!Array.isArray(raw) || raw.length === 0) return [];

  const cleaned = raw
    .map((name) => stripIngredientMarkup(String(name)))
    .filter((name) => name.length > 1);

  const analyzed = ruleBasedAnalyzeIngredients(cleaned, productName);
  if (analyzed.items.length > 0) {
    return mapAnalysisItemsToProductIngredients(analyzed.items, productName);
  }

  return cleaned.map((name) => ({
    name,
    role: "Ingredient",
    level: "neutral" as IngredientLevel,
    intrinsicLevel: "neutral" as IngredientLevel,
    badge: "Neutral",
    whatItIs: getStapleWhatItIs(name) ?? `Component of ${productName}.`,
    gutImpact: "Health impact varies based on portion and individual sensitivity.",
    positives: getStaplePositives(name).length ? getStaplePositives(name) : [],
    concerns: [],
    riskContext: "Limited analysis data for this ingredient.",
    regulatoryStatus: [{ body: "FDA", flag: "🇺🇸", status: "Varies" }],
  }));
}

export function resolveProductIngredients(
  productInsightIngredients: ProductIngredient[] | undefined,
  result: ScanResult,
): ProductIngredient[] {
  return prepareIngredientsForDisplay(productInsightIngredients, result).ingredients;
}
