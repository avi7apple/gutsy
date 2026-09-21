/**
 * Trust-layer copy for the ingredient detail screen: sensitive tips,
 * safety narrative, and source links. Reuses additive encyclopedia when matched.
 */

import { lookupAdditiveProfile, type AdditiveProfile } from "@/lib/additive-profiles";
import type { ProductIngredient } from "@/types/product-scan";

const FDA_ADDITIVES =
  "https://www.fda.gov/food/food-additives-petitions/food-additive-status-list";
const EFSA_ADDITIVES = "https://www.efsa.europa.eu/en/topics/topic/food-additives";
const PUBMED = "https://pubmed.ncbi.nlm.nih.gov/";

export interface IngredientTrustContent {
  sensitiveTip?: string;
  safetyStatus: string;
  sources: { label: string; url: string }[];
}

const DEFAULT_SOURCES = [
  { label: "FDA Food Additive Status", url: FDA_ADDITIVES },
  { label: "EFSA Food Additives", url: EFSA_ADDITIVES },
  { label: "NIH PubMed", url: PUBMED },
];

function buildRegulatorySummary(ingredient: ProductIngredient): string {
  if (ingredient.regulatoryStatus.length === 0) return "";
  return ingredient.regulatoryStatus
    .map((r) => `${r.flag} ${r.body} classifies or lists this as ${r.status}.`)
    .join(" ");
}

function buildLevelSafetyFallback(ingredient: ProductIngredient): string {
  const reg = buildRegulatorySummary(ingredient);
  const name = ingredient.name;

  if (ingredient.level === "hi") {
    return [
      reg,
      `${name} is flagged as a high-concern ingredient in this product based on metabolic, inflammatory, or regulatory risk signals.`,
      "Regulators may still permit specific uses at defined limits — frequent intake from ultra-processed foods is where cumulative exposure matters most.",
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  if (ingredient.level === "med" || ingredient.level === "lo") {
    return [
      reg,
      `${name} is generally permitted in food, but its presence often signals a more processed formulation.`,
      "Tolerance varies by person; portion size and how often you eat similar products still matter.",
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  if (ingredient.level === "ben") {
    return [
      reg,
      `${name} is considered a beneficial or neutral contributor in this product's analysis.`,
      "Context still matters — overall diet quality and portion size determine real-world impact.",
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  return [
    reg,
    ingredient.riskContext ||
      `${name} has a mixed profile that depends on processing level, portion, and what else is in the product.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildSensitiveTip(
  ingredient: ProductIngredient,
  additive: AdditiveProfile | null,
): string | undefined {
  if (additive?.sensitiveTip) return additive.sensitiveTip;

  if (ingredient.level === "hi") {
    return "If you limit ultra-processed foods, high-concern ingredients like this are worth minimizing when possible.";
  }

  if (ingredient.level === "med" || ingredient.level === "lo") {
    return "People with sensitive digestion, skin, or energy may notice more symptoms when several flagged ingredients stack up in one product.";
  }

  return undefined;
}

function buildSafetyStatus(
  ingredient: ProductIngredient,
  additive: AdditiveProfile | null,
): string {
  if (additive?.safetyStatus) {
    const reg = buildRegulatorySummary(ingredient);
    return reg ? `${reg}\n\n${additive.safetyStatus}` : additive.safetyStatus;
  }

  if (ingredient.riskContext && ingredient.regulatoryStatus.length > 0) {
    return `${buildRegulatorySummary(ingredient)}\n\n${ingredient.riskContext}`;
  }

  return buildLevelSafetyFallback(ingredient);
}

export function getIngredientTrustContent(ingredient: ProductIngredient): IngredientTrustContent {
  const additive = lookupAdditiveProfile(ingredient.name);

  return {
    sensitiveTip: buildSensitiveTip(ingredient, additive),
    safetyStatus: buildSafetyStatus(ingredient, additive),
    sources: additive?.sources?.length ? additive.sources : DEFAULT_SOURCES,
  };
}

export type IngredientCtaAction = "alternatives" | "scan" | "back";

export interface IngredientCta {
  label: string;
  subtitle: string;
  action: IngredientCtaAction;
  icon: "swap-horizontal" | "barcode-outline" | "arrow-back";
}

export function getIngredientCta(
  ingredient: ProductIngredient,
  hasAlternatives: boolean,
): IngredientCta {
  if (ingredient.level === "hi") {
    if (hasAlternatives) {
      return {
        label: "See better alternatives",
        subtitle: "Return to this scan and compare healthier options for this product.",
        action: "alternatives",
        icon: "swap-horizontal",
      };
    }
    return {
      label: "Scan a healthier option",
      subtitle: "Compare another product in the same category before you buy.",
      action: "scan",
      icon: "barcode-outline",
    };
  }

  if (ingredient.level === "med" || ingredient.level === "lo") {
    return {
      label: "Scan a swap you're considering",
      subtitle: "Check a replacement product before it ends up in your cart.",
      action: "scan",
      icon: "barcode-outline",
    };
  }

  return {
    label: "Back to this product",
    subtitle: "This ingredient looks like a positive part of what you scanned.",
    action: "back",
    icon: "arrow-back",
  };
}
