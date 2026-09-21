import type { ComputedScores } from "@/lib/scoring-engine";
import type { ScanResult } from "@/types/scan";
import type { ProductInfo } from "@/lib/product-lookup";

function countAdditives(ingredients?: string): number {
  if (!ingredients) return 0;
  const text = ingredients.toLowerCase();
  let n = (text.match(/\be\d{3}[a-z]?\b/g) ?? []).length;
  const additiveTerms = [
    "high fructose corn syrup",
    "aspartame",
    "sucralose",
    "acesulfame",
    "monosodium glutamate",
    "msg",
    "sodium benzoate",
    "potassium sorbate",
    "sodium nitrite",
    "sodium nitrate",
    "bha",
    "bht",
    "tbhq",
    "carrageenan",
    "artificial flavor",
    "artificial color",
    "red 40",
    "yellow 5",
    "yellow 6",
    "blue 1",
    "caramel color",
    "maltodextrin",
    "partially hydrogenated",
  ];
  for (const term of additiveTerms) {
    if (text.includes(term)) n++;
  }
  return n;
}

/** Nutrient-only copy — gut score delta is shown separately in the UI badge. */
export function buildWhyBetter(
  current: { nutrition?: ScanResult["nutrition"]; gut_score?: number; ingredients?: string },
  alternative: { product: ProductInfo; scores: ComputedScores },
): string {
  const curNut = current.nutrition ?? {};
  const altNut = alternative.product.nutrition ?? {};
  const reasons: string[] = [];

  const curSugar = curNut.sugar_g ?? 0;
  const altSugar = altNut.sugar_g ?? 0;
  if (curSugar > altSugar && curSugar - altSugar >= 1.5) {
    reasons.push(`${Math.round(curSugar - altSugar)}g less sugar`);
  }

  const curSodium = curNut.sodium_mg ?? 0;
  const altSodium = altNut.sodium_mg ?? 0;
  if (curSodium > altSodium && curSodium - altSodium >= 40) {
    reasons.push(`${Math.round(curSodium - altSodium)}mg less sodium`);
  }

  const curFiber = curNut.fiber_g ?? 0;
  const altFiber = altNut.fiber_g ?? 0;
  if (altFiber > curFiber && altFiber - curFiber >= 0.8) {
    reasons.push(`${(altFiber - curFiber).toFixed(altFiber - curFiber >= 2 ? 0 : 1)}g more fiber`);
  }

  const curSatFat = curNut.saturated_fat_g ?? 0;
  const altSatFat = altNut.saturated_fat_g ?? 0;
  if (curSatFat > altSatFat && curSatFat - altSatFat >= 1.5) {
    reasons.push(`${Math.round(curSatFat - altSatFat)}g less saturated fat`);
  }

  const curProtein = curNut.protein_g ?? 0;
  const altProtein = altNut.protein_g ?? 0;
  if (altProtein > curProtein && altProtein - curProtein >= 2) {
    reasons.push(`${Math.round(altProtein - curProtein)}g more protein`);
  }

  const curAdditives = countAdditives(current.ingredients);
  const altAdditives = countAdditives(alternative.product.ingredients);
  if (curAdditives > altAdditives && curAdditives - altAdditives >= 1) {
    const diff = curAdditives - altAdditives;
    reasons.push(`${diff} fewer additive${diff > 1 ? "s" : ""}`);
  }

  if (reasons.length > 0) {
    return reasons.slice(0, 2).join(" · ");
  }
  const delta = Math.round((alternative.scores.gut_score ?? 0) - (current.gut_score ?? 0));
  if (delta >= 15) {
    return "Stronger overall Gutsy profile in the same category";
  }
  return "Cleaner profile in the same category";
}
