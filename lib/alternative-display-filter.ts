/**
 * Client-side guard: drop stale or marginal alternatives before UI display.
 * Ensures +15 rule and tier policy even for cached DB alternatives.
 */

import {
  detectArchetypeFromProduct,
  isTopTierArchetype,
  MIN_GUT_DELTA,
  normalizeComparisonGutScore,
  shouldUseAlternativesFallback,
  type AlternativeArchetypeId,
} from "@/lib/alternative-archetypes";
import {
  isEligibleAlternative,
  isPeerEligibleAlternative,
  isBestAvailableEligibleAlternative,
  type AlternativeComparison,
} from "@/lib/alternative-better-than";
import {
  detectProductCategory,
  getCuratedPoolKey,
  isSameLeafSubcategory,
} from "@/lib/food-categories";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import type { ScanResult } from "@/types/scan";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import {
  ALTERNATIVE_CATEGORY_LEADER_MIN,
  ALTERNATIVE_GREEN_MIN,
  ALTERNATIVE_MEDIUM_HIGH_MIN,
} from "@/lib/alternative-archetypes";
import {
  getCuratedSeedImageUrl,
  pickBestAlternativeImage,
} from "@/lib/product-image-display";

export type AlternativesScanContext = {
  leafKey: string;
  archetype: AlternativeArchetypeId;
};

/** Product name plus brand/manufacturer for category detection (Olipop flavor names, etc.). */
export function getScanCategoryLabel(scanResult: ScanResult): string {
  const name = (scanResult.product_name || scanResult.food_name || "").trim();
  const brand = (scanResult.manufacturer || "").trim();
  if (!brand) return name;
  if (name.toLowerCase().includes(brand.toLowerCase())) return name;
  return `${name} ${brand}`.trim();
}

export function resolveAlternativesScanContext(
  scanResult: ScanResult,
): AlternativesScanContext | null {
  const productName = getScanCategoryLabel(scanResult);
  const ingredients = scanResult.ingredients?.join(", ") || "";
  if (!productName && !scanResult.barcode) return null;

  const detected = detectProductCategory(
    productName,
    ingredients,
    "",
    scanResult.manufacturer,
  );
  if (!detected) return null;

  const leafKey = getCuratedPoolKey(detected.categoryKey);
  const archetype = detectArchetypeFromProduct(leafKey, {
    name: productName,
    brand: scanResult.manufacturer ?? "",
    barcode: scanResult.barcode ?? "",
    ingredients,
    categories: "",
    nutrition: scanResult.nutrition,
    source: "openfoodfacts",
  });

  return { leafKey, archetype };
}

export function buildAlternativeComparisonFromScan(
  scanResult: ScanResult,
  ctx: AlternativesScanContext,
): AlternativeComparison {
  return {
    gut_score: normalizeComparisonGutScore(scanResult.gut_score, ctx.archetype),
    archetype: ctx.archetype,
    nutrition: scanResult.nutrition,
    ingredients: scanResult.ingredients?.join(", ") ?? "",
  };
}

/** Re-apply +15 / tier / nutrition rules to any alternative list (e.g. cached from DB). */
export function filterAlternativeProductsForScan(
  scanResult: ScanResult,
  alternatives: AlternativeProduct[],
): AlternativeProduct[] {
  if (alternatives.length === 0) return [];

  const ctx = resolveAlternativesScanContext(scanResult);
  if (!ctx) return [];

  const detectedCategory =
    detectProductCategory(
      getScanCategoryLabel(scanResult),
      scanResult.ingredients?.join(", ") ?? "",
      "",
      scanResult.manufacturer,
    ) ?? null;

  const current = buildAlternativeComparisonFromScan(scanResult, ctx);
  const currentGut = Math.round(current.gut_score ?? 0);

  const normalized = alternatives.map((alt) => {
    const candidateArchetype = detectArchetypeFromProduct(ctx.leafKey, alt.product);
    const mode =
      alt.mode ?? inferAlternativeDisplayMode(scanResult, ctx, alt, candidateArchetype);
    return { alt, mode, candidateArchetype };
  });

  return normalized
    .filter(({ alt, mode, candidateArchetype }) => {
      if (
        detectedCategory &&
        !isSameLeafSubcategory(alt.product, detectedCategory)
      ) {
        return false;
      }

      if (mode === "peer") {
        return isPeerEligibleAlternative(
          current,
          alt.product,
          alt.scores,
          candidateArchetype,
        );
      }

      if (mode === "best_available") {
        return isBestAvailableEligibleAlternative(
          current,
          alt.product,
          alt.scores,
          candidateArchetype,
        );
      }

      const altGut = Math.round(alt.scores.gut_score ?? 0);
      if (altGut - currentGut < MIN_GUT_DELTA) return false;

      return isEligibleAlternative(current, alt.product, alt.scores, candidateArchetype);
    })
    .map(({ alt, mode }) => (alt.mode === mode ? alt : { ...alt, mode }));
}

/** Backfill peer mode for cached alternatives saved before mode was persisted. */
function inferAlternativeDisplayMode(
  scanResult: ScanResult,
  ctx: AlternativesScanContext,
  alt: AlternativeProduct,
  candidateArchetype: AlternativeArchetypeId,
): "better" | "peer" | "best_available" {
  const current = buildAlternativeComparisonFromScan(scanResult, ctx);
  const strictEligible = isEligibleAlternative(
    current,
    alt.product,
    alt.scores,
    candidateArchetype,
  );
  if (strictEligible) return "better";
  if (
    isBestAvailableEligibleAlternative(
      current,
      alt.product,
      alt.scores,
      candidateArchetype,
    )
  ) {
    return "best_available";
  }
  if (
    isTopTierArchetype(ctx.leafKey, ctx.archetype) &&
    isPeerEligibleAlternative(current, alt.product, alt.scores, candidateArchetype)
  ) {
    return "peer";
  }
  return "better";
}

/** Drop duplicate barcodes / name-brand pairs from any alternative list. */
export function dedupeAlternativeProducts(alternatives: AlternativeProduct[]): AlternativeProduct[] {
  const seen = new Set<string>();
  const out: AlternativeProduct[] = [];
  for (const alt of alternatives) {
    const barcodeKey = canonicalBarcodeKey(alt.product.barcode);
    const key = barcodeKey || `${(alt.product.name || "").toLowerCase()}|${(alt.product.brand || "").toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(alt);
  }
  return out;
}

export function alternativeHasDisplayImage(alt: AlternativeProduct): boolean {
  return !!pickBestAlternativeImage(
    alt.product.imageUrl,
    getCuratedSeedImageUrl(alt.product.barcode),
  );
}

/** Prefer green scores, then medium-high, then category leaders within the same scan context. */
export function orderAlternativesByScoreTier(
  alternatives: AlternativeProduct[],
  maxCount = 6,
  currentGut?: number,
): AlternativeProduct[] {
  const greens = alternatives.filter(
    (alt) => (alt.scores.gut_score ?? 0) >= ALTERNATIVE_GREEN_MIN,
  );
  const mediumHigh = alternatives.filter((alt) => {
    const gut = alt.scores.gut_score ?? 0;
    return gut >= ALTERNATIVE_MEDIUM_HIGH_MIN && gut < ALTERNATIVE_GREEN_MIN;
  });
  const leaders = alternatives.filter((alt) => {
    const gut = alt.scores.gut_score ?? 0;
    return gut >= ALTERNATIVE_CATEGORY_LEADER_MIN && gut < ALTERNATIVE_MEDIUM_HIGH_MIN;
  });
  const improved =
    typeof currentGut === "number" && shouldUseAlternativesFallback(currentGut)
      ? alternatives.filter((alt) => {
          const gut = alt.scores.gut_score ?? 0;
          return gut >= 40 && gut < ALTERNATIVE_CATEGORY_LEADER_MIN;
        })
      : [];

  const sortByScore = (list: AlternativeProduct[]) =>
    [...list].sort((a, b) => (b.scores.gut_score ?? 0) - (a.scores.gut_score ?? 0));

  const tiered = [
    ...sortByScore(greens),
    ...sortByScore(mediumHigh),
    ...sortByScore(leaders),
    ...sortByScore(improved),
  ];
  return tiered.slice(0, maxCount);
}

/** Final client-side pass: relevance filter, dedupe, image presence, score ordering. */
export function finalizeAlternativesForDisplay(
  scanResult: ScanResult,
  alternatives: AlternativeProduct[],
  maxCount = 6,
): AlternativeProduct[] {
  const excludeBarcode = scanResult.barcode
    ? canonicalBarcodeKey(scanResult.barcode)
    : undefined;
  const filtered = filterAlternativeProductsForScan(scanResult, alternatives);
  const deduped = dedupeAlternativeProducts(filtered).filter((alt) => {
    const altBarcode = canonicalBarcodeKey(alt.product.barcode);
    return !excludeBarcode || !altBarcode || altBarcode !== excludeBarcode;
  });
  const withImages = deduped.filter(alternativeHasDisplayImage);
  const currentGut =
    typeof scanResult.gut_score === "number"
      ? Math.round(scanResult.gut_score)
      : undefined;
  return orderAlternativesByScoreTier(withImages, maxCount, currentGut);
}
