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
/**
 * Same product listed under several barcodes with the words reordered
 * ("Crunchy Almond Flour Cookies Chocolate Chip" / "Chocolate Chip Crunchy
 * Almond Flour Cookies"): brand family + the set of name words.
 */
export function productWordKey(name: string | null | undefined, brand: string | null | undefined): string {
  const words = [...new Set((name ?? "").toLowerCase().match(/[a-z0-9]+/g) ?? [])].sort();
  return `${brandFamilyKey(brand)}|${words.join(" ")}`;
}

export function dedupeAlternativeProducts(alternatives: AlternativeProduct[]): AlternativeProduct[] {
  const seen = new Set<string>();
  const seenWords = new Set<string>();
  const out: AlternativeProduct[] = [];
  for (const alt of alternatives) {
    const barcodeKey = canonicalBarcodeKey(alt.product.barcode);
    const key = barcodeKey || `${(alt.product.name || "").toLowerCase()}|${(alt.product.brand || "").toLowerCase()}`;
    const wordKey = productWordKey(alt.product.name, alt.product.brand);
    if (seen.has(key) || seenWords.has(wordKey)) continue;
    seen.add(key);
    seenWords.add(wordKey);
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

/**
 * Fallback picks ("best available" — used when nothing beats the scan by the
 * full +15) must still be a real improvement. Below this they read as noise:
 * Frosted Flakes +3 for Honey Nut Cheerios, a +1 flavored yogurt, etc.
 */
export const MIN_DISPLAY_GUT_DELTA = 8;

const BRAND_SUFFIXES = /\b(inc|incorporated|llc|ltd|gmbh|co|corp|corporation|company|foods?|brands?|usa|us|the)\b/g;

/** "Red Bull GmbH" → "redbull", "Nutella, Ferrero …" → "nutella". */
export function normalizeBrandKey(brand: string | null | undefined): string {
  const first = (brand ?? "").split(",")[0] ?? "";
  return first
    .toLowerCase()
    .replace(/[\u2019']s\b/g, "")
    .replace(BRAND_SUFFIXES, " ")
    .replace(/[^a-z0-9]/g, "");
}

export function isSameBrand(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = normalizeBrandKey(a);
  const kb = normalizeBrandKey(b);
  if (ka.length < 3 || kb.length < 3) return false;
  return ka === kb || ka.startsWith(kb) || kb.startsWith(ka);
}

/** Sub-brand words: "Hu Kitchen" and "Hu", "Kirkland Signature" and "Kirkland" are one brand. */
const BRAND_FAMILY_WORDS = /\b(kitchens?|signature|organics?|creamery|bakery|bakeries|farms?|market|snacks?)\b/g;

/** Brand key that groups sub-brands, for limiting picks per brand. */
export function brandFamilyKey(brand: string | null | undefined): string {
  const first = (brand ?? "").split(",")[0] ?? "";
  return first
    .toLowerCase()
    .replace(/[\u2019']s\b/g, "")
    .replace(BRAND_SUFFIXES, " ")
    .replace(BRAND_FAMILY_WORDS, " ")
    .replace(/[^a-z0-9]/g, "");
}

/** At most this many cards from one brand family in a list. */
export const MAX_ALTERNATIVES_PER_BRAND = 2;

export function capAlternativesPerBrand(alternatives: AlternativeProduct[]): AlternativeProduct[] {
  const counts = new Map<string, number>();
  return alternatives.filter((alt) => {
    const key = brandFamilyKey(alt.product.brand);
    if (!key) return true;
    const n = counts.get(key) ?? 0;
    if (n >= MAX_ALTERNATIVES_PER_BRAND) return false;
    counts.set(key, n + 1);
    return true;
  });
}

function normalizeNameKey(name: string | null | undefined): string {
  return (name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

const CHILD_PRODUCT = /\b(baby|babies|toddlers?|infants?|yobaby|little ones)\b/i;
/** Baby-food brands whose product names often don't say "baby" (Gerber "Oatmeal Cereal"). */
const BABY_FOOD_BRAND = /\b(gerber|beech[\s-]?nut|happy baby|happy tot|plum organics|earth'?s best|sprout organics?|once upon a farm|serenity kids|little spoon)\b/i;
const MAC_AND_CHEESE = /\bmac(aroni)?\s*(?:&|and|n'?|'n'?)\s*chee(se|z)|\bcheesy\s+mac\b|\bshells?\s*(?:&|and)\s*chee/i;
/** Alternatives just need to be a pasta dish ("Cheddy Mac", "Chickpea Shells"). */
const MAC_LIKE = /\bmac(aroni)?\b|\bshells?\b|\bpasta\b|\bnoodles?\b/i;
/** Baking ingredients (unsweetened cocoa powder) are not swaps for ready-to-eat products. */
const BAKING_COCOA = /\bcocoa\b.*\b(unsweetened|powder|natural|100%\s*cacao)\b|\b(unsweetened|baking)\s+cocoa\b/i;

/**
 * Display-quality rules every alternative must pass, whichever path produced
 * it (live search, instant curated, or saved with an older scan).
 * Exported for tests.
 */
export function passesAlternativeQualityRules(
  scanResult: ScanResult,
  alt: AlternativeProduct,
): boolean {
  const scanName = scanResult.product_name || scanResult.food_name || "";
  const scanBrand = scanResult.manufacturer ?? "";
  const altText = `${alt.product.name ?? ""} ${alt.product.brand ?? ""}`;

  // The same product under another barcode (Nutella → Nutella).
  const scanKey = normalizeNameKey(scanName);
  if (scanKey && scanKey === normalizeNameKey(alt.product.name)) return false;

  // Baby / toddler food is never a swap for an adult product.
  const scanText = `${scanName} ${scanBrand}`;
  const altIsChild = CHILD_PRODUCT.test(altText) || BABY_FOOD_BRAND.test(alt.product.brand ?? "");
  const scanIsChild = CHILD_PRODUCT.test(scanText) || BABY_FOOD_BRAND.test(scanBrand);
  if (altIsChild && !scanIsChild) return false;

  // Composite foods get mis-filed by their ingredient word ("Macaroni & Cheese"
  // lands in cheese): a mac & cheese scan only takes mac & cheese swaps.
  if (MAC_AND_CHEESE.test(scanName) && !MAC_LIKE.test(alt.product.name ?? "")) return false;

  // Unsweetened baking cocoa isn't a swap for a chocolate bar or spread.
  if (BAKING_COCOA.test(alt.product.name ?? "") && !BAKING_COCOA.test(scanName)) return false;

  if (typeof scanResult.gut_score !== "number") return true;
  const delta = Math.round(alt.scores.gut_score ?? 0) - Math.round(scanResult.gut_score);

  // Another flavor of the same brand only counts when it's clearly better
  // (Chobani plain over Chobani strawberry yes; Red Bull peach over Red Bull no).
  if (isSameBrand(scanBrand, alt.product.brand) && delta < MIN_GUT_DELTA) return false;

  // Peer picks (about as good as the scan) only make sense when the scan is
  // already top-tier. For anything else a "better" card must actually be
  // better — the fallback path also produces peers (54 chips → 54 popcorn).
  if (alt.mode === "peer" && Math.round(scanResult.gut_score) >= ALTERNATIVE_GREEN_MIN) return true;
  return delta >= MIN_DISPLAY_GUT_DELTA;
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
  const withImages = deduped
    .filter(alternativeHasDisplayImage)
    .filter((alt) => passesAlternativeQualityRules(scanResult, alt));
  const currentGut =
    typeof scanResult.gut_score === "number"
      ? Math.round(scanResult.gut_score)
      : undefined;
  // Order everything first so the per-brand cap keeps each brand's best picks.
  const ordered = orderAlternativesByScoreTier(withImages, withImages.length, currentGut);
  return capAlternativesPerBrand(ordered).slice(0, maxCount);
}
