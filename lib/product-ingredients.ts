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
  libraryAnalyzeIngredients,
  reconcileAnalysisItems,
  ruleBasedAnalyzeIngredients,
  type AnalyzedIngredient,
  type IngredientImpact,
} from "@/lib/ingredient-analysis";
import { parseProductIngredientList, stripIngredientMarkup } from "@/lib/ingredient-normalize";
import { detectAdditives } from "@/lib/scan-result/additive-detection";
import { isAdditiveClassName, isAdditiveName } from "@/lib/scan-result/additive-names";
import { getIngredientLevelStyles } from "@/lib/scan-result/risk-colors";
import { uniquePhrases } from "@/lib/ingredient-detail-content";
import { labelAmounts } from "@/lib/scan-description";
import {
  computeQuantityAwarePresentation,
  enrichProductIngredientsWithQuantityContext,
} from "@/lib/ingredient-quantity-context";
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

/** The role that gives a row its "Additive" tag. Only withAdditiveRole hands it out. */
const ADDITIVE_ROLE = "Additive";
const ADDITIVE_LIKE_ROLE =
  /additive|preservative|emulsifier|stabili[sz]er|thickener|colou?r|acidity|sweetener|flavou?r|antioxidant|anti-?caking|gelling/i;

export function isAdditiveRow(item: Pick<ProductIngredient, "role">): boolean {
  return item.role === ADDITIVE_ROLE;
}

/**
 * The name decides, not the role that came with it: scans saved by older versions
 * called peppers, herbs and vinegar additives, and AI-written roles vary.
 */
function withAdditiveRole(name: string, role: string): string {
  if (isAdditiveName(name)) return ADDITIVE_ROLE;
  return ADDITIVE_LIKE_ROLE.test(role) ? "Ingredient" : role;
}

function sanitizeProductIngredient(item: ProductIngredient): ProductIngredient {
  const name = stripIngredientMarkup(item.name);
  const whatItIs = item.whatItIs ? stripIngredientMarkup(item.whatItIs) : item.whatItIs;
  const role = withAdditiveRole(name, item.role ?? "");
  if (name === item.name && whatItIs === item.whatItIs && role === item.role) return item;
  return { ...item, name, whatItIs, role };
}

/** A row for a detected additive, with the text of its own profile. */
function detectedAdditiveRow(name: string, line: string, labelIndex: number): ProductIngredient {
  const whyMatters = lookupAdditiveProfile(name)?.healthEffects.split(/(?<=[.!?])\s/)[0] ?? "";
  const [row] = mapAnalysisItemsToProductIngredients([{ displayName: name, impact: "moderate", whyMatters, tier: "micro" }]);
  const insideLine = !detectAdditives(line.split(/[([]/)[0]).items.some((item) => item.name === name);
  return {
    ...row,
    role: ADDITIVE_ROLE,
    ...computeQuantityAwarePresentation(name, row.level, { labelIndex, insideLine, role: ADDITIVE_ROLE }),
  };
}

/**
 * Makes the rows and the header count agree. Every additive found on the label is one of:
 *  - a row tagged "Additive";
 *  - named on the row it is printed inside ("chocolate chips (sugar, soy lecithin)");
 *  - given a row here, when its line has none ("Yellow 5 & 6" reads as mostly digits).
 */
function reconcileAdditives(
  rows: ProductIngredient[],
  label: string[],
): { ingredients: ProductIngredient[]; additivesCount: number } {
  const tagged = rows.filter(isAdditiveRow);
  const shown = new Set(tagged.map((row) => row.name.toLowerCase()));
  for (const row of tagged) {
    if (isAdditiveClassName(row.name)) continue;
    const named = detectAdditives(row.name).items;
    // A row named differently from the label ("cellulose gum") stands for its label line.
    const line = row.labelIndex != null ? (label[row.labelIndex] ?? "").split(/[([]/)[0] : "";
    for (const item of named.length > 0 ? named : detectAdditives(line).items.slice(0, 1)) shown.add(item.name.toLowerCase());
  }

  const inside = new Map<ProductIngredient, string[]>();
  const added: ProductIngredient[] = [];
  label.forEach((line, index) => {
    const names = detectAdditives(line).items.map((item) => item.name).filter((name) => !shown.has(name.toLowerCase()));
    if (names.length === 0) return;
    names.forEach((name) => shown.add(name.toLowerCase()));
    const home = rows.find((row) => row.labelIndex === index);
    if (home) inside.set(home, names);
    else {
      const unseen = names.filter((name) => !tagged.some((row) => isSameIngredient(row.name, name)));
      added.push(...unseen.map((name) => detectedAdditiveRow(name, line, index)));
    }
  });

  // "Preservatives (potassium sorbate, …)" is as many additives as it lists.
  const ownCount = tagged.filter((row) => !(isAdditiveClassName(row.name) && inside.has(row))).length;
  const insideCount = [...inside.values()].reduce((sum, names) => sum + names.length, 0);
  return {
    ingredients: [...rows.map((row) => (inside.has(row) ? { ...row, additivesInside: inside.get(row) } : row)), ...added],
    additivesCount: ownCount + insideCount + added.length,
  };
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
    role: withAdditiveRole(analysisItem.name, match.role || analysisItem.role),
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
): { ingredients: ProductIngredient[]; totalAnalyzed: number; additivesCount: number } {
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
  const { ingredients, additivesCount } = reconcileAdditives(enriched, rawLabel ?? []);

  return {
    ingredients,
    totalAnalyzed: Math.max(totalAnalyzed, ingredients.length),
    additivesCount,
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
    const role = withAdditiveRole(displayName, item.tier === "main" ? "Primary ingredient" : "Supporting");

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

/** The additive count a product's own page shows, for facts that compare it with another product. */
export function countProductAdditives(product: { name: string; ingredients?: string }): number {
  const label = parseProductIngredientList(product.ingredients) ?? [];
  if (label.length === 0) return 0;
  const result = {
    product_name: product.name,
    ingredients: label,
    analysis: { ingredientAnalysis: libraryAnalyzeIngredients(label, product.name) },
  } as unknown as ScanResult;
  return prepareIngredientsForDisplay(undefined, result).additivesCount;
}
