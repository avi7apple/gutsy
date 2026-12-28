/**
 * Resolve curated Discover products (category + store catalogs) to the correct
 * OFF nutrition payload while preserving the displayed name/brand/barcode.
 */
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import { getDiscoverCategoryCuratedByBarcode } from "@/lib/discover-category-seeds";
import { getBundledCategoryScore } from "@/lib/discover-category-products";
import { DISCOVER_CATEGORY_SCORES } from "@/lib/discover-category-scores";
import { findRetailerCatalogEntry } from "@/lib/discover-retailer-catalog";
import { buildOffImageUrlGuess } from "@/lib/off-image";
import { pickBestAlternativeImage } from "@/lib/product-image-recovery";
import {
  askOpenFoodFacts,
  lookupProduct,
  searchProductByName,
  type ProductInfo,
} from "@/lib/product-lookup";

export type CuratedProductIdentity = {
  barcode: string;
  name: string;
  brand: string;
};

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function nameMatchScore(searchName: string, productName: string): number {
  const a = normalizeForMatch(searchName);
  const b = normalizeForMatch(productName);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const aWords = new Set(a.split(/\s+/).filter(Boolean));
  const bWords = new Set(b.split(/\s+/).filter(Boolean));
  let match = 0;
  for (const w of aWords) {
    if (bWords.has(w) || (w.length > 2 && [...bWords].some((bw) => bw.includes(w) || w.includes(bw)))) {
      match++;
    }
  }
  const union = new Set([...aWords, ...bWords]).size;
  return union > 0 ? match / union : 0;
}

const BRAND_STOP_WORDS = new Set([
  "and",
  "the",
  "inc",
  "llc",
  "market",
  "foods",
  "food",
  "company",
  "farmers",
  "everyday",
  "value",
]);

function brandTokens(brand: string): string[] {
  return brand
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !BRAND_STOP_WORDS.has(token));
}

function brandMatches(expectedBrand: string, actualBrand: string | undefined): boolean {
  if (!expectedBrand.trim()) return true;
  if (!actualBrand?.trim()) return false;
  const haystack = actualBrand.toLowerCase();
  const tokens = brandTokens(expectedBrand);
  if (tokens.length === 0) return true;
  return tokens.some((token) => haystack.includes(token));
}

function hasUsableNutrition(product: ProductInfo): boolean {
  const nutrition = product.nutrition ?? {};
  return Boolean(
    nutrition.calories ||
      nutrition.protein_g != null ||
      nutrition.carbs_g != null ||
      nutrition.fat_g != null ||
      nutrition.sugar_g != null ||
      product.ingredients?.trim(),
  );
}

export function curatedProductMatches(
  product: ProductInfo,
  identity: CuratedProductIdentity,
): boolean {
  if (!brandMatches(identity.brand, product.brand)) return false;
  return nameMatchScore(identity.name, product.name) >= 0.3;
}

function curatedImageUrl(identity: CuratedProductIdentity): string | undefined {
  return (
    getDiscoverCategoryCuratedByBarcode(identity.barcode)?.imageUrl ??
    findRetailerCatalogEntry(identity.barcode)?.imageUrl ??
    buildOffImageUrlGuess(identity.barcode)
  );
}

export type CuratedDiscoverDisplay = {
  imageUrl?: string;
  gutScore: number;
  bloatScore: number;
  skinScore: number;
  digestionScore: number;
  energyScore: number;
  confidence: "high" | "medium" | "low";
};

/** Bundled list display for a category seed barcode (source of truth for Discover taps). */
export function resolveCuratedDiscoverDisplay(barcode: string): CuratedDiscoverDisplay | undefined {
  const curated = getDiscoverCategoryCuratedByBarcode(barcode);
  if (!curated) return undefined;

  const scoreKey = canonicalBarcodeKey(barcode);
  if (!scoreKey || !DISCOVER_CATEGORY_SCORES[scoreKey]) return undefined;

  const bundled = getBundledCategoryScore(barcode);
  const catalogHit = findRetailerCatalogEntry(barcode);

  return {
    imageUrl:
      curated.imageUrl ?? catalogHit?.imageUrl ?? buildOffImageUrlGuess(barcode),
    gutScore: bundled.gutScore,
    bloatScore: bundled.bloatScore,
    skinScore: bundled.skinScore,
    digestionScore: bundled.digestionScore,
    energyScore: bundled.energyScore,
    confidence: bundled.confidence,
  };
}

function mergeCuratedDisplay(
  catalog?: CuratedDiscoverDisplay,
  route?: {
    imageUrl?: string;
    gutScore?: number;
    bloatScore?: number;
    skinScore?: number;
    digestionScore?: number;
    energyScore?: number;
    confidence?: "high" | "medium" | "low";
  },
): CuratedDiscoverDisplay | undefined {
  if (!catalog && !route) return undefined;
  if (!catalog) {
    if (route?.gutScore == null) return undefined;
    return {
      imageUrl: route.imageUrl,
      gutScore: route.gutScore,
      bloatScore: route.bloatScore ?? 5,
      skinScore: route.skinScore ?? 5,
      digestionScore: route.digestionScore ?? 5,
      energyScore: route.energyScore ?? 5,
      confidence: route.confidence ?? "low",
    };
  }
  return {
    imageUrl: catalog.imageUrl ?? route?.imageUrl,
    gutScore: catalog.gutScore,
    bloatScore: catalog.bloatScore,
    skinScore: catalog.skinScore,
    digestionScore: catalog.digestionScore,
    energyScore: catalog.energyScore,
    confidence: catalog.confidence,
  };
}

/** Resolve pinned Discover display — catalog is authoritative over route params. */
export function resolveDiscoverScanDisplay(
  barcode: string,
  route?: {
    imageUrl?: string;
    gutScore?: number;
    bloatScore?: number;
    skinScore?: number;
    digestionScore?: number;
    energyScore?: number;
    confidence?: "high" | "medium" | "low";
  },
): CuratedDiscoverDisplay | undefined {
  return mergeCuratedDisplay(resolveCuratedDiscoverDisplay(barcode), route);
}

export function applyCuratedDisplay(
  identity: CuratedProductIdentity,
  resolved: ProductInfo,
): ProductInfo {
  return {
    ...resolved,
    barcode: identity.barcode,
    name: identity.name,
    brand: identity.brand,
    imageUrl: pickBestAlternativeImage(curatedImageUrl(identity), resolved.imageUrl),
  };
}

/** Bundled category or retailer catalog identity for a seed barcode. */
export function getCuratedIdentityForBarcode(
  barcode: string,
): CuratedProductIdentity | undefined {
  const category = getDiscoverCategoryCuratedByBarcode(barcode);
  if (category) {
    return { barcode: category.barcode, name: category.name, brand: category.brand };
  }

  const retailer = findRetailerCatalogEntry(barcode);
  if (retailer?.name?.trim()) {
    return {
      barcode,
      name: retailer.name,
      brand: retailer.brand ?? "",
    };
  }

  return undefined;
}

/** Same resolution path used for Discover list scores and scan-result analysis. */
export async function lookupProductForCuratedIdentity(
  identity: CuratedProductIdentity,
): Promise<ProductInfo | null> {
  const { product: barcodeHit, unavailable } = await askOpenFoodFacts(identity.barcode, 6_000);
  if (barcodeHit && curatedProductMatches(barcodeHit, identity)) {
    return applyCuratedDisplay(identity, barcodeHit);
  }

  const searchHit = await searchProductByName(identity.name, identity.brand);
  // Found by name because the barcode's own record didn't load: a stand-in, not the answer.
  const fromSearch = (hit: ProductInfo): ProductInfo =>
    applyCuratedDisplay(identity, {
      ...hit,
      ...(unavailable ? { provisional: true, ingredientsUnavailable: !hit.ingredients?.trim() } : {}),
    });
  if (searchHit && curatedProductMatches(searchHit, identity)) {
    return fromSearch(searchHit);
  }

  if (searchHit && brandMatches(identity.brand, searchHit.brand) && hasUsableNutrition(searchHit)) {
    return fromSearch(searchHit);
  }

  if (barcodeHit && hasUsableNutrition(barcodeHit) && brandMatches(identity.brand, barcodeHit.brand)) {
    return applyCuratedDisplay(identity, barcodeHit);
  }

  const fallback = await lookupProduct(identity.barcode);
  if (fallback) {
    const ingredients = fallback.ingredients ?? searchHit?.ingredients;
    return applyCuratedDisplay(identity, {
      ...fallback,
      nutrition: hasUsableNutrition(fallback) ? fallback.nutrition : searchHit?.nutrition ?? fallback.nutrition,
      ingredients,
      ingredientsUnavailable: fallback.ingredientsUnavailable && !ingredients?.trim(),
      categories: fallback.categories ?? searchHit?.categories,
    });
  }

  if (searchHit) {
    return applyCuratedDisplay(identity, searchHit);
  }

  return {
    name: identity.name,
    brand: identity.brand,
    barcode: identity.barcode,
    imageUrl: curatedImageUrl(identity),
    nutrition: {},
    source: "openfoodfacts",
  };
}

export type DiscoverScanRouteParams = {
  barcode: string;
  productName?: string;
  brandName?: string;
  imageUrl?: string;
  gutScore?: string;
  bloatScore?: string;
  skinScore?: string;
  digestionScore?: string;
  energyScore?: string;
  scoreConfidence?: string;
  /** When set, opening this result is navigation only — do not create a new history scan. */
  viewOnly?: string;
};

export function buildDiscoverScanParams(
  product: {
    barcode: string;
    name?: string;
    brand?: string;
    imageUrl?: string;
    gutScore?: number;
    scoreConfidence?: "high" | "medium" | "low";
  },
  options?: { viewOnly?: boolean },
): DiscoverScanRouteParams {
  const identity = product.name?.trim()
    ? { barcode: product.barcode, name: product.name, brand: product.brand ?? "" }
    : getCuratedIdentityForBarcode(product.barcode);

  if (!identity) {
    return options?.viewOnly
      ? { barcode: product.barcode, viewOnly: "1" }
      : { barcode: product.barcode };
  }

  const bundled = getBundledCategoryScore(product.barcode);
  const display = resolveCuratedDiscoverDisplay(product.barcode);
  const gutScore = product.gutScore ?? bundled.gutScore;

  const base: DiscoverScanRouteParams = {
    barcode: product.barcode,
    productName: identity.name,
    brandName: identity.brand,
  };

  if (!display) {
    return options?.viewOnly ? { ...base, viewOnly: "1" } : base;
  }

  return {
    ...base,
    ...(display.imageUrl ? { imageUrl: display.imageUrl } : {}),
    gutScore: String(gutScore),
    bloatScore: String(display.bloatScore),
    skinScore: String(display.skinScore),
    digestionScore: String(display.digestionScore),
    energyScore: String(display.energyScore),
    scoreConfidence: product.scoreConfidence ?? display.confidence,
    ...(options?.viewOnly ? { viewOnly: "1" } : {}),
  };
}

export function parseDiscoverScanRouteParams(
  params: DiscoverScanRouteParams,
): {
  barcode: string;
  curated_product?: { name: string; brand: string };
  curated_display?: CuratedDiscoverDisplay;
} {
  const barcode = params.barcode;
  const curated_product =
    params.productName?.trim()
      ? { name: params.productName, brand: params.brandName ?? "" }
      : getCuratedIdentityForBarcode(barcode);

  const catalogDisplay = resolveCuratedDiscoverDisplay(barcode);
  const routeDisplay =
    params.gutScore && Number.isFinite(Number(params.gutScore))
      ? {
          imageUrl: params.imageUrl,
          gutScore: Number(params.gutScore),
          bloatScore: Number(params.bloatScore) || 5,
          skinScore: Number(params.skinScore) || 5,
          digestionScore: Number(params.digestionScore) || 5,
          energyScore: Number(params.energyScore) || 5,
          confidence:
            params.scoreConfidence === "high" ||
            params.scoreConfidence === "medium" ||
            params.scoreConfidence === "low"
              ? (params.scoreConfidence as "high" | "medium" | "low")
              : undefined,
        }
      : undefined;

  const curated_display = mergeCuratedDisplay(catalogDisplay, routeDisplay);

  if (!curated_product && !curated_display) {
    return { barcode };
  }

  return {
    barcode,
    ...(curated_product ? { curated_product } : {}),
    ...(curated_display ? { curated_display } : {}),
  };
}
