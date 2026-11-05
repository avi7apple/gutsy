/**
 * Shared deterministic health signals for scoring pillars and at-a-glance UI.
 * Single source of truth for additives, NOVA, seed oils, and real-food metrics.
 */

import type { ProductInfo } from "@/lib/product-lookup";
import {
  classifyRealFoodIngredients,
  estimateRealFoodRatio,
} from "@/lib/real-food-classification";
import {
  detectAdditivesWithSeedOil,
  type AdditiveDetectionResult,
} from "@/lib/scan-result/additive-detection";

export type NovaLevel = 1 | 2 | 3 | 4;

export interface HealthSignals {
  ingredientItems: string[];
  combinedText: string;
  additiveResult: AdditiveDetectionResult;
  seedOils: string | null;
  novaLevel: NovaLevel;
  processingLevelLabel: string;
  sugarAliasCount: number;
  allergens: string[];
  realFoodRatio: number;
  naturalCount: number;
  processedCount: number;
  naturalIngredients: string[];
  processedIngredients: string[];
}

const SEED_OIL_PATTERNS: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /soybean oil/i, name: "Soybean oil" },
  { pattern: /canola oil|rapeseed oil/i, name: "Canola oil" },
  { pattern: /corn oil/i, name: "Corn oil" },
  { pattern: /sunflower oil/i, name: "Sunflower oil" },
  { pattern: /safflower oil/i, name: "Safflower oil" },
  { pattern: /cottonseed oil/i, name: "Cottonseed oil" },
  { pattern: /vegetable oil/i, name: "Vegetable oil" },
  { pattern: /vegetable (?:fat|shortening)/i, name: "Vegetable fat" },
  { pattern: /grapeseed oil/i, name: "Grapeseed oil" },
];

const SUGAR_ALIASES = [
  "sugar", "cane sugar", "brown sugar", "corn syrup", "high fructose corn syrup",
  "hfcs", "dextrose", "maltodextrin", "fructose", "glucose", "invert sugar",
  "rice syrup", "agave", "honey", "molasses", "sucrose", "barley malt",
];

const ALLERGEN_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bmilk\b|whey|casein|lactose/i, label: "Milk" },
  { pattern: /\beggs?\b/i, label: "Eggs" },
  { pattern: /\bpeanuts?\b/i, label: "Peanuts" },
  { pattern: /\btree nuts?\b|almonds?|walnuts?|cashews?|pecans?/i, label: "Tree nuts" },
  { pattern: /\bwheat\b|gluten/i, label: "Wheat/Gluten" },
  { pattern: /\bsoy\b|soya/i, label: "Soy" },
  { pattern: /\bfish\b/i, label: "Fish" },
  { pattern: /\bshellfish\b|crustacean/i, label: "Shellfish" },
  { pattern: /\bsesame\b/i, label: "Sesame" },
];

const ULTRA_PROCESSED_SIGNALS = [
  "artificial", "hydrogenated", "maltodextrin", "high fructose", "e1", "e2",
  "modified starch", "emulsifier", "flavor enhancer", "corn syrup",
  // NOVA 4 markers as Indian/UK/EU labels spell them
  "flavour", "flavor", "nature identical", "invert sugar", "interesterified",
];

export function splitIngredientList(raw?: string): string[] {
  if (!raw?.trim()) return [];
  return raw
    .replace(/\r\n?/g, "\n")
    .split(/[,;]|\s+and\s+|\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function detectSeedOil(text: string): string | null {
  for (const { pattern, name } of SEED_OIL_PATTERNS) {
    if (pattern.test(text)) return name;
  }
  return null;
}

export function countSugarAliases(text: string, items: string[]): number {
  const lower = text.toLowerCase();
  let count = 0;
  for (const alias of SUGAR_ALIASES) {
    if (lower.includes(alias)) count++;
  }
  for (const item of items) {
    const il = item.toLowerCase();
    if (SUGAR_ALIASES.some((a) => il.includes(a))) count++;
  }
  return Math.min(count, 10);
}

export function detectAllergens(text: string): string[] {
  const found = new Set<string>();
  for (const { pattern, label } of ALLERGEN_PATTERNS) {
    if (pattern.test(text)) found.add(label);
  }
  return Array.from(found);
}

export function estimateNovaLevel(text: string, additiveCount: number): NovaLevel {
  const lower = text.toLowerCase();
  const ultraHits = ULTRA_PROCESSED_SIGNALS.filter((s) => lower.includes(s)).length;
  if (ultraHits >= 4 || additiveCount >= 5) return 4;
  if (ultraHits >= 2 || additiveCount >= 2) return 3;
  if (additiveCount >= 1) return 2;
  return 1;
}

export function novaLevelToLabel(level: NovaLevel): string {
  switch (level) {
    case 4: return "NOVA 4 (Ultra-processed)";
    case 3: return "NOVA 3 (Processed)";
    case 2: return "NOVA 2 (Processed culinary)";
    default: return "NOVA 1–2 (Minimally processed)";
  }
}

export function inferPackaging(categories?: string, name?: string): string {
  const text = `${categories ?? ""} ${name ?? ""}`.toLowerCase();
  if (/beverage|drink|soda|water/.test(text)) return "Plastic bottle";
  if (/canned|can\b/.test(text)) return "Metal can";
  if (/glass|jar/.test(text)) return "Glass jar";
  if (/box|carton/.test(text)) return "Paper/cardboard";
  return "Plastic pouch or wrapper";
}

export function computeHealthSignals(
  product: ProductInfo,
  ingredientList?: string[],
): HealthSignals {
  const raw = product.ingredients ?? "";
  const ingredientItems = ingredientList?.length ? ingredientList : splitIngredientList(raw);
  const combinedText = `${raw} ${ingredientItems.join(", ")}`;
  const seedOils = detectSeedOil(combinedText);
  const additiveResult = detectAdditivesWithSeedOil(combinedText, ingredientItems, seedOils);
  const sugarAliasCount = countSugarAliases(combinedText, ingredientItems);
  const allergens = detectAllergens(combinedText);
  const novaLevel = estimateNovaLevel(combinedText, additiveResult.count);
  const { natural, processed } = classifyRealFoodIngredients(ingredientItems);
  const realFoodRatio = estimateRealFoodRatio(ingredientItems, {
    additiveCount: additiveResult.count,
    sugarAliasCount,
  });

  return {
    ingredientItems,
    combinedText,
    additiveResult,
    seedOils,
    novaLevel,
    processingLevelLabel: novaLevelToLabel(novaLevel),
    sugarAliasCount,
    allergens,
    realFoodRatio,
    naturalCount: natural.length,
    processedCount: processed.length,
    naturalIngredients: natural,
    processedIngredients: processed,
  };
}
