/**
 * Strict quality gates for Better Alternatives candidates (US market, Yuka-style).
 */

import { getBakedSeedProduct } from "@/lib/alternative-seeds/baked";
import { meetsAlternativeBrandTrust } from "@/lib/brand-fame";
import { getDiscoverCategoryCuratedByBarcode } from "@/lib/discover-category-seeds";
import { getActiveMarket, isInMarket } from "@/lib/market";
import {
  isSameLeafSubcategory,
  type DetectedCategory,
} from "@/lib/food-categories";
import { isHeuristicOffImageUrl } from "@/lib/off-image";
import {
  getCuratedSeedImageUrl,
  pickBestAlternativeImage,
  recoverProductImageUrl,
} from "@/lib/product-image-recovery";
import type { ProductInfo } from "@/lib/product-lookup";

const GENERIC_BRANDS = new Set([
  "unknown",
  "n/a",
  "na",
  "brand",
  "store",
  "generic",
  "private label",
  "no brand",
]);

const NON_LATIN_SCRIPT =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\u0590-\u05FF\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\u0900-\u097F\u0E00-\u0E7F]/;

function latinLetterRatio(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const latin = (trimmed.match(/[A-Za-z]/g) ?? []).length;
  return latin / trimmed.length;
}

export function hasReadableProductName(product: ProductInfo): boolean {
  const name = (product.name ?? "").trim();
  if (!name) return false;
  if (NON_LATIN_SCRIPT.test(name)) return false;
  return latinLetterRatio(name) >= 0.35;
}

export function hasValidBrand(brand?: string): boolean {
  const normalized = (brand ?? "").trim();
  if (!normalized) return false;
  if (GENERIC_BRANDS.has(normalized.toLowerCase())) return false;
  return latinLetterRatio(normalized) >= 0.35;
}

export function hasMinimumNutritionData(product: ProductInfo): boolean {
  const hasIngredients = !!product.ingredients?.trim();
  const nut = product.nutrition ?? {};
  const hasMacros =
    nut.calories != null ||
    nut.protein_g != null ||
    nut.carbs_g != null ||
    nut.fat_g != null ||
    nut.fiber_g != null ||
    nut.sugar_g != null ||
    nut.sodium_mg != null;
  return hasIngredients || hasMacros;
}

export type AlternativeGateRejection =
  | "unreadable_name"
  | "invalid_brand"
  | "brand_trust"
  | "missing_nutrition"
  | "wrong_market"
  | "wrong_leaf";

/** Returns the first static gate failure, or null when the product passes. */
export function getAlternativeGateRejectionReason(
  product: ProductInfo,
  detectedCategory: DetectedCategory,
): AlternativeGateRejection | null {
  // Baked seeds are real products with an audited, complete record
  // (scripts/bake-alternative-seeds.ts) — vetted the same as Discover's catalog.
  const isCurated =
    !!getDiscoverCategoryCuratedByBarcode(product.barcode) || !!getBakedSeedProduct(product.barcode);

  if (!hasReadableProductName(product)) return "unreadable_name";
  if (!hasValidBrand(product.brand)) return "invalid_brand";
  if (!isCurated && !meetsAlternativeBrandTrust(product.name, product.brand)) return "brand_trust";
  if (!hasMinimumNutritionData(product) && !isCurated) return "missing_nutrition";
  // Curated seeds too: a swap must be the edition sold in the user's market.
  if (!isInMarket(product, getActiveMarket())) return "wrong_market";
  if (!isSameLeafSubcategory(product, detectedCategory)) return "wrong_leaf";
  return null;
}

export function passesStaticAlternativeGates(
  product: ProductInfo,
  detectedCategory: DetectedCategory,
): boolean {
  return getAlternativeGateRejectionReason(product, detectedCategory) === null;
}

export async function ensureAlternativeImage(
  product: ProductInfo,
  excludeBarcode?: string,
): Promise<ProductInfo | null> {
  const curatedImage = getCuratedSeedImageUrl(product.barcode);
  const best = pickBestAlternativeImage(product.imageUrl, curatedImage);
  if (best) return { ...product, imageUrl: best };

  const recovered = await recoverProductImageUrl(
    { ...product, imageUrl: curatedImage },
    excludeBarcode,
  );
  if (!recovered || isHeuristicOffImageUrl(recovered)) return null;
  return { ...product, imageUrl: recovered };
}

export type AlternativeQualityRejection =
  | AlternativeGateRejection
  | "missing_image";

export function getAlternativeQualityRejectionReason(
  product: ProductInfo,
  detectedCategory: DetectedCategory,
): AlternativeGateRejection | "missing_image" | null {
  const staticReason = getAlternativeGateRejectionReason(product, detectedCategory);
  if (staticReason) return staticReason;
  const curatedImage = getCuratedSeedImageUrl(product.barcode);
  if (!pickBestAlternativeImage(product.imageUrl, curatedImage)) return "missing_image";
  return null;
}

export async function passesAlternativeQualityGates(
  product: ProductInfo,
  detectedCategory: DetectedCategory,
  excludeBarcode?: string,
): Promise<ProductInfo | null> {
  const staticReason = getAlternativeGateRejectionReason(product, detectedCategory);
  if (staticReason) return null;
  // Curated seeds are pre-vetted — don't gate on image availability since
  // AlternativeRow handles lazy image recovery for any that lack a URL.
  const isCurated = !!getDiscoverCategoryCuratedByBarcode(product.barcode);
  if (isCurated) return product;
  const withImage = await ensureAlternativeImage(product, excludeBarcode);
  if (!withImage?.imageUrl?.trim()) return null;
  return withImage;
}
