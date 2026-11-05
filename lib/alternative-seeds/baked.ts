import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import { barcodeInMarket, isInMarket, type MarketConfig } from "@/lib/market";
import type { ProductInfo } from "@/lib/product-lookup";
import bakedJson from "./baked-products.json";
import { isPlaceholderSeed } from "./seed-validity";

/**
 * Full product records for curated alternative seeds, baked at build time by
 * scripts/bake-alternative-seeds.ts using the same resolution the scan page
 * uses. Lets Better Alternatives work without Open Food Facts search and keeps
 * every card's score identical to its scan page.
 */
const BAKED: Map<string, ProductInfo> = new Map(
  Object.entries(bakedJson as unknown as Record<string, ProductInfo>)
    // Defensive: never serve a record baked for a placeholder seed.
    .filter(([barcode, product]) => !isPlaceholderSeed({ barcode, name: product.name }))
    .map(([barcode, product]) => [canonicalBarcodeKey(barcode) || barcode, product]),
);

export function getBakedSeedProduct(barcode: string | null | undefined): ProductInfo | null {
  if (!barcode?.trim()) return null;
  return BAKED.get(canonicalBarcodeKey(barcode) || barcode.trim()) ?? null;
}

/** Is this seed the edition sold in `market`? Judged on its baked record when it has one. */
export function isSeedInMarket(seed: { barcode: string }, market: MarketConfig): boolean {
  const baked = getBakedSeedProduct(seed.barcode);
  return baked ? isInMarket(baked, market) : barcodeInMarket(seed.barcode, market);
}

export function bakedSeedCount(): number {
  return BAKED.size;
}

/**
 * The scoring-relevant fields of a seed's baked record (nutrition and its
 * basis, serving size, ingredients). Candidate builders spread this over the
 * seed so offline selection scores the same data the card will finally show.
 */
export function bakedScoringFields(
  barcode: string | null | undefined,
): Partial<Pick<ProductInfo, "nutrition" | "nutrition_basis" | "serving_g" | "serving_size_display" | "servings_per_container" | "ingredients">> {
  const baked = getBakedSeedProduct(barcode);
  if (!baked) return {};
  return {
    nutrition: { ...baked.nutrition },
    nutrition_basis: baked.nutrition_basis,
    serving_g: baked.serving_g,
    serving_size_display: baked.serving_size_display,
    servings_per_container: baked.servings_per_container,
    ingredients: baked.ingredients,
  };
}
