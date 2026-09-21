/**
 * Discover category browse — instant bundled catalog + precomputed scores.
 */

import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import { scoreProductFame } from "@/lib/brand-fame";
import {
  getDiscoverCategoryCuratedByBarcode,
  getDiscoverCategoryProducts,
  type CategoryCuratedProduct,
} from "@/lib/discover-category-seeds";
import {
  DISCOVER_CATEGORY_SCORES,
  type BundledCategoryScore,
} from "@/lib/discover-category-scores";
import { findRetailerCatalogEntry } from "@/lib/discover-retailer-catalog";
import type { DiscoverProductPreview } from "@/lib/discover-product-preview";
import type { DiscoverSubcategory } from "@/lib/food-categories";
import { buildOffImageUrlGuess, normalizeOffImageUrl, prefetchProductImage } from "@/lib/off-image";

export const DISCOVER_CATEGORY_PAGE_SIZE = 10;
export const DISCOVER_CATEGORY_MAX_PRODUCTS = 11;

export type DiscoverCategoryProduct = DiscoverProductPreview & {
  gutScore: number;
  scoreConfidence: "high" | "medium" | "low";
};

const DEFAULT_BUNDLED_SCORE: BundledCategoryScore = {
  gutScore: 55,
  bloatScore: 5,
  skinScore: 5,
  digestionScore: 5,
  energyScore: 5,
  confidence: "low",
};

export function getBundledCategoryScore(barcode: string): BundledCategoryScore {
  const key = canonicalBarcodeKey(barcode);
  return (key && DISCOVER_CATEGORY_SCORES[key]) || DEFAULT_BUNDLED_SCORE;
}

function barcodeKey(value: string): string {
  return value.replace(/\D/g, "");
}

function curatedProductToPreview(product: CategoryCuratedProduct): DiscoverProductPreview {
  const catalogHit = findRetailerCatalogEntry(product.barcode);
  return {
    barcode: product.barcode,
    name: product.name,
    brand: product.brand,
    imageUrl: normalizeOffImageUrl(
      product.imageUrl ?? catalogHit?.imageUrl ?? buildOffImageUrlGuess(product.barcode),
    ),
    lookupFailed: false,
  };
}

function toCategoryProduct(product: CategoryCuratedProduct): DiscoverCategoryProduct {
  const preview = curatedProductToPreview(product);
  const bundled = getBundledCategoryScore(product.barcode);
  if (preview.imageUrl) prefetchProductImage(preview.imageUrl);
  return {
    ...preview,
    gutScore: bundled.gutScore,
    scoreConfidence: bundled.confidence,
  };
}

/** Instant category list — no network. */
export function buildDiscoverCategoryProductsFromCatalog(
  subcategory: DiscoverSubcategory,
): DiscoverCategoryProduct[] {
  const curated = getDiscoverCategoryProducts(subcategory.id);
  const seenBarcodes = new Set<string>();
  const uniqueCurated = curated.filter((product) => {
    const key = canonicalBarcodeKey(product.barcode);
    if (!key || seenBarcodes.has(key)) return false;
    seenBarcodes.add(key);
    return true;
  });
  const products = uniqueCurated.map(toCategoryProduct);
  return sortDiscoverCategoryProducts(
    products,
    uniqueCurated.map((p) => p.barcode),
  );
}

export function resolveDiscoverCategoryProduct(
  barcode: string,
): DiscoverCategoryProduct | undefined {
  const curated = getDiscoverCategoryCuratedByBarcode(barcode);
  if (!curated) return undefined;
  return toCategoryProduct(curated);
}

export function sortDiscoverCategoryProducts(
  products: DiscoverCategoryProduct[],
  seedBarcodes?: string[],
): DiscoverCategoryProduct[] {
  const seedOrder = new Map(
    (seedBarcodes ?? products.map((p) => p.barcode)).map((barcode, index) => [
      barcodeKey(barcode),
      index,
    ]),
  );

  return [...products].sort((a, b) => {
    const fameDiff =
      scoreProductFame(b.name, b.brand) - scoreProductFame(a.name, a.brand);
    if (fameDiff !== 0) return fameDiff;

    if (b.gutScore !== a.gutScore) return b.gutScore - a.gutScore;

    const aIndex = seedOrder.get(barcodeKey(a.barcode)) ?? Number.MAX_SAFE_INTEGER;
    const bIndex = seedOrder.get(barcodeKey(b.barcode)) ?? Number.MAX_SAFE_INTEGER;
    return aIndex - bIndex;
  });
}
