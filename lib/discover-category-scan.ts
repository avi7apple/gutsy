import {
  buildDiscoverCategoryProductsFromCatalog,
  getBundledCategoryScore,
  type DiscoverCategoryProduct,
} from "@/lib/discover-category-products";
import type { DiscoverSubcategory } from "@/lib/food-categories";
import type { ScanResult } from "@/types/scan";

/** Build an instant scan result from a curated category row (no network). */
export function buildScanResultFromCategoryProduct(
  product: DiscoverCategoryProduct,
): ScanResult {
  const bundled = getBundledCategoryScore(product.barcode);

  return {
    scan_type: "barcode",
    food_name: product.name,
    product_name: product.name,
    manufacturer: product.brand || undefined,
    identified_foods: [product.name],
    gut_score: bundled.gutScore,
    bloat_score: bundled.bloatScore,
    skin_score: bundled.skinScore,
    energy_score: bundled.energyScore,
    digestion_score: bundled.digestionScore,
    confidence: bundled.confidence,
    analysis: {
      summary: `${product.name}${product.brand ? ` by ${product.brand}` : ""}.`,
      tips: [],
    },
    nutrition: {},
    barcode: product.barcode,
    image_url: product.imageUrl ?? undefined,
  };
}

export function getInstantCategoryProducts(
  subcategory: DiscoverSubcategory | undefined,
): DiscoverCategoryProduct[] {
  if (!subcategory) return [];
  return buildDiscoverCategoryProductsFromCatalog(subcategory);
}
