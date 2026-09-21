/**
 * Shared product taxonomy for scoring, health signals, flags, and ingredient analysis.
 */

import type { HealthSignals } from "@/lib/health-signals";
import type { ProductInfo } from "@/lib/product-lookup";

export type ProductCategory =
  | "sweet_breakfast_cereal"
  | "plain_cereal"
  | "soda"
  | "energy_drink"
  | "yogurt"
  | "bread"
  | "snack_bar"
  | "default";

const SWEET_CEREAL_NAME_RE =
  /\b(cheerios|cheerio|froot loops|frosted flakes|frosted|honey nut|honey\s*nut|cocoa puffs|lucky charms|cinnamon toast|cap'n|capn|crunch|trix|wheaties|raisin bran|special k|corn pops|apple jacks|honey smacks|smacks|cookie crisp|golden grahams|reese'?s puffs|sugary cereal|cereal bar)\b/i;

const PLAIN_CEREAL_NAME_RE =
  /\b(old fashioned oats|rolled oats|steel cut oats|plain oats|oatmeal|muesli|shredded wheat|plain bran|bran flakes|unfrosted|100% whole grain oats)\b/i;

const SODA_NAME_RE =
  /\b(cola|coke|coca-?cola|pepsi|sprite|fanta|7up|7-up|mountain dew|dr pepper|soft drink|carbonated water.*sugar|lemonade|root beer|ginger ale)\b/i;

const ENERGY_DRINK_NAME_RE =
  /\b(energy drink|red bull|monster|rockstar|celsius|bang energy|reign)\b/i;

const SNACK_BAR_NAME_RE =
  /\b(clif bar|kind bar|larabar|rxbar|quest bar|granola bar|protein bar|nut bar)\b/i;

const SWEETENER_INGREDIENT_RE =
  /\b(sugar|corn syrup|high fructose|honey|molasses|dextrose|fructose|maltodextrin|brown sugar|cane sugar|invert sugar|rice syrup|agave)\b/i;

function productText(product: ProductInfo): string {
  return `${product.name} ${product.categories ?? ""} ${product.ingredients ?? ""}`.toLowerCase();
}

function sugarsPer100g(product: ProductInfo): number | undefined {
  const n = product.nutrition?.sugar_g;
  return n != null && n > 0 ? n : undefined;
}

function countSweetenerHits(text: string): number {
  const hits = text.match(new RegExp(SWEETENER_INGREDIENT_RE.source, "gi"));
  return hits?.length ?? 0;
}

function isCerealContext(text: string): boolean {
  return /\bcereal|breakfast cereal|granola|muesli|oats?\b/.test(text);
}

/** Classify product for category-aware scoring and NOVA floors. */
export function classifyProduct(product: ProductInfo): ProductCategory {
  const text = productText(product);
  const name = product.name.toLowerCase();
  const sugar100 = sugarsPer100g(product);

  if (ENERGY_DRINK_NAME_RE.test(text)) return "energy_drink";
  if (SODA_NAME_RE.test(text)) return "soda";

  if (SNACK_BAR_NAME_RE.test(text)) return "snack_bar";

  if (/\bbread|toast|bagel|bun\b/.test(text) && !/\bcracker|chip\b/.test(text)) {
    return "bread";
  }

  if (/\byogurt|yoghurt|skyr\b/.test(text)) return "yogurt";

  if (isCerealContext(text) || SWEET_CEREAL_NAME_RE.test(name)) {
    if (PLAIN_CEREAL_NAME_RE.test(text) && (sugar100 == null || sugar100 <= 5)) {
      return "plain_cereal";
    }
    const sweeteners = countSweetenerHits(text);
    if (
      SWEET_CEREAL_NAME_RE.test(name) ||
      (sweeteners >= 2 && (sugar100 == null || sugar100 >= 8)) ||
      (sugar100 != null && sugar100 >= 12 && isCerealContext(text))
    ) {
      return "sweet_breakfast_cereal";
    }
    if (PLAIN_CEREAL_NAME_RE.test(text) || (sugar100 != null && sugar100 <= 5)) {
      return "plain_cereal";
    }
  }

  if (SWEET_CEREAL_NAME_RE.test(name)) return "sweet_breakfast_cereal";

  return "default";
}

export function isUltraProcessedCategory(category: ProductCategory): boolean {
  return (
    category === "sweet_breakfast_cereal" ||
    category === "soda" ||
    category === "energy_drink"
  );
}

/** Whether the product should be treated as ultra-processed for flags and ingredient corrections. */
export function isUltraProcessedContext(
  product: ProductInfo,
  signals?: Pick<HealthSignals, "novaLevel" | "sugarAliasCount" | "additiveResult">,
): boolean {
  const category = classifyProduct(product);
  if (isUltraProcessedCategory(category)) return true;

  if (signals?.novaLevel != null && signals.novaLevel >= 4) return true;
  if (signals?.additiveResult.count != null && signals.additiveResult.count >= 3) return true;
  if (signals?.sugarAliasCount != null && signals.sugarAliasCount >= 2) return true;

  const text = productText(product);
  if (
    /\b(chip|chips|doritos|cheetos|cookie|cookies|candy|instant noodle|ramen|frozen pizza|hot dog)\b/.test(
      text,
    )
  ) {
    return true;
  }

  return false;
}

/** Minimal helper when only product name + optional ingredients are available. */
export function isUltraProcessedByName(productName?: string, ingredients?: string): boolean {
  if (!productName?.trim() && !ingredients?.trim()) return false;
  return isUltraProcessedContext({
    name: productName ?? "",
    brand: "",
    barcode: "",
    ingredients: ingredients ?? "",
    categories: undefined,
    nutrition: {},
    source: "openfoodfacts",
  });
}

/** Normalize sugar grams to per-100g when nutrition is per-serving. */
export function getSugarsPer100g(product: ProductInfo): number | undefined {
  const direct = sugarsPer100g(product);
  if (direct != null) return direct;
  return undefined;
}
