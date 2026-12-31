/**
 * Multi-database product lookup with barcode normalization.
 * Tries Open Food Facts → USDA FoodData Central → UPC ItemDB → Barcode Lookup (optional).
 * Uses EAN-13 first for OFF (US products often scanned as 12-digit UPC-A).
 *
 * Uses a phased lookup strategy to avoid overwhelming mobile networks:
 *   Phase 1: Primary sources (OFF + USDA) with primary variant — just 2 requests
 *   Phase 2: Secondary variants + fallback sources — only if Phase 1 fails
 */

import { isNetworkRequestFailure } from "@/lib/network-errors";
import { warmUpGroqProxy } from "@/lib/groq-client";
import { pickUsEnglishName } from "@/lib/discover-us-filter";
import { filterToMarket, getActiveMarket } from "@/lib/market";
import { getDiscoverCategoryCuratedByBarcode } from "@/lib/discover-category-seeds";
import { extractOffIngredientsWithLanguage, scoreIngredientListQuality } from "@/lib/off-ingredients";
import {
  chooseBestImage,
  chooseIngredients,
  pickBestHit,
  pickEnglishName,
  pickPrimaryIndex,
  scoreOffRecord,
  standsAlone,
} from "@/lib/off-record-quality";
import { findRetailerCatalogEntry } from "@/lib/discover-retailer-catalog";
import { offPackagingTags } from "@/lib/packaging";
import { getGtinLookupVariants } from "@/lib/barcode-normalize";
import {
  OFF_BARCODE_FIELDS,
  OFF_PACKAGING_FIELDS,
  pickBestFrontImage,
  prefetchProductImage,
} from "@/lib/off-image";

// Per-request timeout — OFF can take 5–7s on mobile; too aggressive = false "not found"
const LOOKUP_TIMEOUT_MS = 6_000;
const SECONDARY_TIMEOUT_MS = 8_000;

// ---------------------------------------------------------------------------
// In-memory product cache — avoids redundant API calls for the same barcode
// Longer TTL and larger size reduce repeated hits to OFF and 429 rate limits.
// ---------------------------------------------------------------------------
const _productCache = new Map<string, { product: ProductInfo; ts: number }>();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes (was 15) - better cache hit rate
const MAX_CACHE_SIZE = 200; // was 100 - keep more products cached during a session

function getCached(barcode: string): ProductInfo | undefined {
  const entry = _productCache.get(barcode);
  if (!entry) return undefined;
  if (Date.now() - entry.ts > CACHE_TTL_MS) {
    _productCache.delete(barcode);
    return undefined;
  }
  return entry.product;
}

function setCache(barcode: string, product: ProductInfo): void {
  if (_productCache.size >= MAX_CACHE_SIZE) {
    // Evict oldest entry
    const oldest = _productCache.keys().next().value;
    if (oldest) _productCache.delete(oldest);
  }
  _productCache.set(barcode, { product, ts: Date.now() });
}

// ---------------------------------------------------------------------------
// Lookup diagnostics — set DIAG_LOG false to disable
// ---------------------------------------------------------------------------
const DIAG_LOG = true;
function diag(msg: string, data?: Record<string, unknown>) {
  if (!DIAG_LOG) return;
  console.log("[lookup-diag]", msg, data ?? "");
}

// ---------------------------------------------------------------------------
// Rate-limit tracking — skip sources that returned 429 recently
// Shorter cooldown so scanning works again sooner after OFF throttles us.
// ---------------------------------------------------------------------------
const _rateLimitedUntil: Record<string, number> = {};
const RATE_LIMIT_COOLDOWN_MS = 25_000; // 25 seconds (was 60) — recover sooner so lookups don’t “stop” for long

function isRateLimited(source: string): boolean {
  const until = _rateLimitedUntil[source];
  if (!until) return false;
  if (Date.now() > until) {
    delete _rateLimitedUntil[source];
    return false;
  }
  return true;
}

function markRateLimited(source: string): void {
  _rateLimitedUntil[source] = Date.now() + RATE_LIMIT_COOLDOWN_MS;
}

export function isOpenFoodFactsRateLimited(): boolean {
  return isRateLimited("openfoodfacts");
}

export function markOpenFoodFactsRateLimited(): void {
  markRateLimited("openfoodfacts");
}

/** Create a timeout promise that rejects after specified time */
function createTimeout(timeoutMs: number): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error(`Timeout after ${timeoutMs}ms`)), timeoutMs);
  });
}

/** Race a promise against a timeout */
async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return Promise.race([promise, createTimeout(timeoutMs)]);
}

/** fetch() with an AbortController timeout so no single request blocks >10s */
async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = LOOKUP_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  // A caller's signal (e.g. a search the user typed past) cancels too.
  const outer = init?.signal;
  const onOuterAbort = () => controller.abort();
  if (outer) {
    if (outer.aborted) controller.abort();
    else outer.addEventListener("abort", onOuterAbort);
  }
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    return res;
  } catch (e) {
    if (outer?.aborted) throw e; // cancelled by the caller, not a timeout: no log
    if (e instanceof Error && e.name === "AbortError") {
      console.warn("[fetchWithTimeout] Request timed out after", timeoutMs, "ms for", url);
      throw new Error(`Request timeout: ${url}`);
    }
    console.warn("[fetchWithTimeout] Fetch error for", url, ":", e instanceof Error ? e.message : String(e));
    throw e;
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onOuterAbort);
  }
}

// ---------------------------------------------------------------------------
// Unified product interface
// ---------------------------------------------------------------------------

export interface ProductInfo {
  name: string;
  brand: string;
  barcode: string;
  imageUrl?: string;
  /** Short side of the original photo in pixels, when known — lets us avoid soft photos. */
  imageMinSide?: number;
  /** Language of the photo's label ("en"…), when known. */
  imageLang?: string;
  ingredients?: string;
  categories?: string;
  /** Serving size as displayed on label (e.g. "1 pack (85g)", "1 cup (240ml)") */
  serving_size_display?: string;
  /** Servings per container if shown on label */
  servings_per_container?: number;
  /** Nutrition per 100g (or per serving if per100g not available) */
  nutrition: {
    calories?: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
    fiber_g?: number;
    sugar_g?: number;
    sodium_mg?: number;
    saturated_fat_g?: number;
  };
  /** Basis of the nutrition values; absent means per 100 g. */
  nutrition_basis?: "per_100g" | "per_serving";
  /** Serving weight in grams when nutrition_basis is "per_serving". */
  serving_g?: number;
  /** Open Food Facts countries it's sold in ("en:united-states"…), when known. */
  countries?: string[];
  /** What Open Food Facts says it is packed in ("en:glass-jar"…), when the record says. */
  packagingTags?: string[];
  /** Package size as printed ("51 g", "6 x 40 g"), when known. */
  quantity?: string;
  /** How many different people scanned it on Open Food Facts (search hits only). */
  scans?: number;
  /** Which database the product was found in */
  source: "openfoodfacts" | "usda" | "upcitemdb" | "barcodelookup" | "chain_menu";
  /**
   * Open Food Facts, the preferred source, couldn't be reached (rate-limited or
   * timed out), so this came from a fallback database. Fine to show now, but not
   * worth remembering: a later lookup may well find the Open Food Facts record.
   */
  provisional?: boolean;
  /**
   * No ingredients here because the request for them failed, not because the product
   * has no list. Good for a name and photo; never score or remember it.
   */
  ingredientsUnavailable?: boolean;
}

/** The product's ingredients couldn't be loaded right now, so it can't be scored. Worth trying again. */
export class IngredientsUnavailableError extends Error {
  /** What is known about the product anyway: name, brand, maybe a photo. */
  readonly product?: ProductInfo;
  /** Nothing could be reached at all: more likely the phone's connection than a busy database. */
  readonly offline: boolean;

  constructor(barcode: string, options?: { product?: ProductInfo | null; offline?: boolean }) {
    super(
      options?.offline
        ? `Network request failed while loading ingredients for barcode ${barcode}`
        : `Ingredients for barcode ${barcode} couldn't be loaded`,
    );
    this.name = "IngredientsUnavailableError";
    this.product = options?.product ?? undefined;
    this.offline = options?.offline ?? false;
  }
}

// ---------------------------------------------------------------------------
// Barcode normalization — EAN-13 first for Open Food Facts
// ---------------------------------------------------------------------------

/**
 * Returns barcode variants. For 12-digit UPC-A we put EAN-13 (0+digits) first
 * so Open Food Facts gets the form it usually has.
 */
function getBarcodeVariants(barcode: string): string[] {
  const digits = barcode.replace(/\D/g, "");
  if (!digits.length) return [barcode];

  let variants: string[] = [digits];

  if (digits.length === 12) {
    variants = ["0" + digits, digits]; // EAN-13 first for OFF
  } else if (digits.length === 13 && digits.startsWith("0")) {
    variants = [digits, digits.slice(1)];
  } else if (digits.length > 13) {
    variants = [digits.slice(0, 13), digits.slice(0, 12), digits];
    if (digits.slice(0, 13).startsWith("0")) variants.push(digits.slice(1, 13));
  }

  return [...new Set(variants)];
}

/** True if we have enough data to show a useful result (not dummy). */
function hasEnoughInfo(p: ProductInfo): boolean {
  const hasName = !!p.name?.trim();
  // Accept any result from known databases as long as it has a name
  if (hasName) return true;
  return false;
}

function splitIngredientTokens(raw?: string): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/[;,\n]/g)
    .map((x) => x.trim())
    .filter(Boolean);
}

function normalizeIngredientToken(token: string): string {
  return token
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/\b(and|or)\b/g, " ")
    .replace(/[^a-z0-9%\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function mergeIngredientLists(primary?: string, secondary?: string): string | undefined {
  const combined = [...splitIngredientTokens(primary), ...splitIngredientTokens(secondary)];
  if (combined.length === 0) return undefined;

  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of combined) {
    const norm = normalizeIngredientToken(token);
    if (!norm) continue;
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(token);
  }

  return out.length ? out.join(", ") : undefined;
}

function mergeNutrition(
  primary: ProductInfo["nutrition"],
  secondary: ProductInfo["nutrition"],
): ProductInfo["nutrition"] {
  return {
    calories: primary.calories ?? secondary.calories,
    protein_g: primary.protein_g ?? secondary.protein_g,
    carbs_g: primary.carbs_g ?? secondary.carbs_g,
    fat_g: primary.fat_g ?? secondary.fat_g,
    fiber_g: primary.fiber_g ?? secondary.fiber_g,
    sugar_g: primary.sugar_g ?? secondary.sugar_g,
    sodium_mg: primary.sodium_mg ?? secondary.sodium_mg,
    saturated_fat_g: primary.saturated_fat_g ?? secondary.saturated_fat_g,
  };
}

function mergeSameLanguageIngredients(primary?: string, secondary?: string): string | undefined {
  const p = primary?.trim();
  const s = secondary?.trim();
  if (!p && !s) return undefined;
  if (!p) return s;
  if (!s) return p;

  const pScore = scoreIngredientListQuality(p);
  const sScore = scoreIngredientListQuality(s);
  if (sScore > pScore + 5) {
    return mergeIngredientLists(s, p);
  }
  return mergeIngredientLists(p, s);
}

/** Merge ingredient lists, but never mix languages — an English list beats a foreign one outright. */
function pickMergedIngredients(primary?: string, secondary?: string): string | undefined {
  return chooseIngredients(primary, secondary, mergeSameLanguageIngredients);
}

function enrichProduct(primary: ProductInfo, secondary?: ProductInfo | null): ProductInfo {
  if (!secondary) return primary;

  const mergedIngredients = pickMergedIngredients(primary.ingredients, secondary.ingredients);
  return {
    ...primary,
    brand: primary.brand || secondary.brand,
    ingredients: mergedIngredients,
    categories: primary.categories || secondary.categories,
    serving_size_display: primary.serving_size_display ?? secondary.serving_size_display,
    servings_per_container: primary.servings_per_container ?? secondary.servings_per_container,
    packagingTags: primary.packagingTags ?? secondary.packagingTags,
    nutrition: mergeNutrition(primary.nutrition ?? {}, secondary.nutrition ?? {}),
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Turn a raw OFF product (fetched with OFF_BARCODE_FIELDS) into our record. The shared
 * server-side cache stores raw OFF products and reads them through this same function,
 * so a cached product gets exactly the record — and score — a direct lookup would.
 */
export function offProductToInfo(p: any, displayBarcode: string): ProductInfo | null {
  // English name first: product_name is in the product's own language (often
  // French), and product_name_en isn't always English either.
  const name = pickEnglishName(p as Record<string, unknown>).name || p.product_name_imported || "";
  if (!String(name).trim()) {
    console.warn("[OFF] product found but no name for", displayBarcode);
    return null;
  }

  const n: any = p.nutriments ?? {};
  const ingredients = extractOffIngredientsWithLanguage(p as Record<string, unknown>)?.text;
  const frontImage = pickBestFrontImage(p as Record<string, unknown>);

  // Extract serving size information
  const serving_size_display = (p.serving_size || "").trim() || undefined;
  const servings_per_container = typeof p.servings_per_container === "number" 
    ? p.servings_per_container 
    : (typeof p.servings_per_container === "string" ? parseFloat(p.servings_per_container) : undefined);
  const validServingsPerContainer = (typeof servings_per_container === "number" && isFinite(servings_per_container) && servings_per_container > 0)
    ? servings_per_container
    : undefined;

  // Extract energy with proper unit conversion
  const energyKcal = n["energy-kcal_100g"] ?? n["energy-kcal"];
  const energyKj = n["energy_100g"] ?? n.energy;
  let calories: number | undefined;
  
  if (typeof energyKcal === "number" && energyKcal > 0) {
    calories = energyKcal;
  } else if (typeof energyKj === "number" && energyKj > 0) {
    // Convert kJ to kcal (1 kcal ≈ 4.184 kJ)
    calories = Math.round(energyKj / 4.184);
  }
  
  // Validate calories is reasonable (max 2000 kcal per 100g)
  if (calories && calories > 2000) {
    console.warn("[OFF] Unusually high calories per 100g:", calories, "for product:", name);
    calories = Math.min(calories, 2000); // Cap at reasonable maximum
  }

  return {
    name: String(name).trim(),
    brand: brandFromProductName(String(name), (p.brands || "").trim()),
    barcode: displayBarcode,
    imageUrl: frontImage?.url,
    imageMinSide: frontImage?.width && frontImage?.height ? Math.min(frontImage.width, frontImage.height) : undefined,
    imageLang: frontImage?.lang,
    ingredients: ingredients || undefined,
    categories: (p.categories || "").trim() || undefined,
    serving_size_display,
    servings_per_container: validServingsPerContainer,
    nutrition: {
      calories,
      protein_g: typeof n.proteins_100g === "number" ? Math.min(n.proteins_100g, 100) : n.proteins,
      carbs_g: typeof n.carbohydrates_100g === "number" ? Math.min(n.carbohydrates_100g, 100) : n.carbohydrates,
      fat_g: typeof n.fat_100g === "number" ? Math.min(n.fat_100g, 100) : n.fat,
      fiber_g: typeof n.fiber_100g === "number" ? Math.min(n.fiber_100g, 50) : n.fiber,
      sugar_g: typeof n.sugars_100g === "number" ? Math.min(n.sugars_100g, 100) : n.sugars,
      sodium_mg:
        n.sodium_100g != null
          ? Math.min(Math.round(n.sodium_100g * 1000), 4000)
          : n.sodium != null
            ? Math.min(Math.round(n.sodium * 1000), 4000)
            : undefined,
      saturated_fat_g: typeof n["saturated-fat_100g"] === "number" ? Math.min(n["saturated-fat_100g"], 100) : n["saturated-fat"],
    },
    // The product API calls it countries_tags; Search-a-licious calls it countries.
    countries: (() => {
      const list = Array.isArray(p.countries_tags) ? p.countries_tags : Array.isArray(p.countries) ? p.countries : null;
      return list && list.length > 0 ? list.map(String) : undefined;
    })(),
    packagingTags: offPackagingTags(p as Record<string, unknown>),
    source: "openfoodfacts",
  };
}

/** Open Food Facts was reached but didn't answer the question (server error, garbled reply). */
class OffNoAnswerError extends Error {}

async function fetchOpenFoodFactsByCode(
  code: string,
  displayBarcode: string,
  isRetry = false,
): Promise<ProductInfo | null> {
  if (isRateLimited("openfoodfacts")) {
    console.warn("[OFF] rate-limited, skipping");
    return null;
  }
  if (!code || code.length < 8) {
    console.warn("[OFF] invalid barcode:", displayBarcode, "->", code);
    return null;
  }

  const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_BARCODE_FIELDS},${OFF_PACKAGING_FIELDS}`;
  const doFetch = async (): Promise<Response> =>
    fetchWithTimeout(url, {
      headers: {
        "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)",
        Accept: "application/json",
      },
    });

  const offStart = Date.now();
  try {
    if (!isRetry) console.log("[OFF] fetching:", url);
    const res = await doFetch();

    diag("OFF response", {
      barcode: code,
      status: res.status,
      ms: Date.now() - offStart,
      isRetry,
    });
    console.log("[OFF] response status:", res.status, "for barcode:", code);
    if (res.status === 429) {
      console.warn("[OFF] 429 rate-limited");
      markRateLimited("openfoodfacts");
      return null;
    }
    // 404 is Open Food Facts' "no such product". Any other error, or an answer that
    // isn't JSON, says nothing about the product: it must not pass for "not found".
    if (res.status === 404) {
      console.warn("[OFF] product not found for", code);
      return null;
    }
    if (!res.ok) throw new OffNoAnswerError(`Open Food Facts answered HTTP ${res.status}`);

    const json: any = await res.json().catch(() => null);
    if (!json) throw new OffNoAnswerError("Open Food Facts sent an unreadable answer");

    if (json.status === 0) {
      console.warn("[OFF] product not found for", code);
      return null;
    }

    const p: any = json.product;
    if (!p || (typeof p === "object" && Object.keys(p).length === 0)) {
      console.warn("[OFF] empty/missing product for", code, "status:", json.status);
      return null;
    }

    return offProductToInfo(p, displayBarcode);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    diag("OFF error", {
      barcode: code,
      error: msg,
      ms: Date.now() - offStart,
      isRetry,
    });
    const isTimeout = msg.includes("Request timeout");
    if (isTimeout && !isRetry) {
      console.log("[OFF] timeout, retrying once for", code);
      return fetchOpenFoodFactsByCode(code, displayBarcode, true);
    }
    console.warn("[OFF] lookup failed for barcode", code, ":", msg);
    // A real connectivity/timeout failure is not the same signal as "OFF has
    // no record of this barcode" — rethrow so the caller can tell them apart
    // instead of quietly treating a network outage as a confirmed miss.
    if (e instanceof OffNoAnswerError || isNetworkRequestFailure(e)) throw e;
    return null;
  }
}

async function lookupOpenFoodFacts(barcode: string, isRetry = false): Promise<ProductInfo | null> {
  const variants = getGtinLookupVariants(barcode);
  if (variants.length === 0) return null;

  for (const code of variants) {
    const hit = await fetchOpenFoodFactsByCode(code, barcode, isRetry);
    if (hit) return hit;
  }

  return null;
}

/** Normalize for name similarity: lowercase, collapse spaces, remove punctuation */
function normalizeForMatch(s: string): string {
  return String(s)
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Score 0–1: how well OFF product name matches the vision search name (for same-product consistency) */
export function nameMatchScore(searchName: string, productName: string): number {
  const a = normalizeForMatch(searchName);
  const b = normalizeForMatch(productName);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const aWords = new Set(a.split(/\s+/).filter(Boolean));
  const bWords = new Set(b.split(/\s+/).filter(Boolean));
  let match = 0;
  for (const w of aWords) {
    if (bWords.has(w) || (w.length > 2 && [...bWords].some(bw => bw.includes(w) || w.includes(bw)))) match++;
  }
  const union = new Set([...aWords, ...bWords]).size;
  return union > 0 ? match / union : 0;
}

/** Map one OFF search hit to ProductInfo; returns null if name missing. */
const GENERIC_BRAND_WORDS = /^(store|our|house|private|name|national|top|the)$/i;

/**
 * Co-packed products are filed under the retailer ("Kirkland Signature") even
 * though the package says "Kettle Brand Krinkle Cut…". When the product name
 * leads with "<X> Brand" and the brand field doesn't mention X, show X Brand.
 */
export function brandFromProductName(name: string, brand: string): string {
  const m = /^\s*((?:[A-Za-z0-9][\w'&.-]*\s+){0,2}[A-Za-z0-9][\w'&.-]*)\s+brand\b/i.exec(name ?? "");
  if (!m) return brand;
  const label = m[1].trim();
  if (label.split(/\s+/).some((w) => GENERIC_BRAND_WORDS.test(w))) return brand;
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (brand && key(brand).includes(key(label))) return brand;
  return `${label} Brand`;
}

function normalizeOffBrand(raw: string): string {
  const first = raw.split(",")[0]?.trim() ?? "";
  if (!first) return "";
  return first
    .split(/\s+/)
    .map((word) => {
      if (!word) return word;
      if (word.length <= 3 && word === word.toUpperCase()) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

function offHitToProductInfo(p: any, preferEnglish = false): ProductInfo | null {
  // Always English-first now; `preferEnglish` additionally drops names that aren't Latin script.
  const picked = pickEnglishName(p as Record<string, unknown>);
  const name = preferEnglish ? pickUsEnglishName({ ...(p as Record<string, unknown>), product_name_en: picked.name }) : picked.name;
  if (!String(name).trim()) return null;

  const n: any = p.nutriments ?? {};
  const ingredients = extractOffIngredientsWithLanguage(p as Record<string, unknown>)?.text;
  const frontImage = pickBestFrontImage(p as Record<string, unknown>);

  // Extract serving size information
  const serving_size_display = (p.serving_size || "").trim() || undefined;
  const servings_per_container = typeof p.servings_per_container === "number" 
    ? p.servings_per_container 
    : (typeof p.servings_per_container === "string" ? parseFloat(p.servings_per_container) : undefined);
  const validServingsPerContainer = (typeof servings_per_container === "number" && isFinite(servings_per_container) && servings_per_container > 0)
    ? servings_per_container
    : undefined;

  // Extract energy with proper unit conversion
  const energyKcal = n["energy-kcal_100g"] ?? n["energy-kcal"];
  const energyKj = n["energy_100g"] ?? n.energy;
  let calories: number | undefined;
  
  if (typeof energyKcal === "number" && energyKcal > 0) {
    calories = energyKcal;
  } else if (typeof energyKj === "number" && energyKj > 0) {
    // Convert kJ to kcal (1 kcal ≈ 4.184 kJ)
    calories = Math.round(energyKj / 4.184);
  }
  
  // Validate calories is reasonable (max 2000 kcal per 100g)
  if (calories && calories > 2000) {
    console.warn("[OFF search] Unusually high calories per 100g:", calories, "for product:", name);
    calories = Math.min(calories, 2000); // Cap at reasonable maximum
  }

  return {
    name: String(name).trim(),
    brand: brandFromProductName(String(name), normalizeOffBrand(String(p.brands || "").trim())),
    barcode: String(p.code || p._id || ""),
    scans: typeof p.unique_scans_n === "number" ? p.unique_scans_n : undefined,
    imageUrl: frontImage?.url,
    imageMinSide: frontImage?.width && frontImage?.height ? Math.min(frontImage.width, frontImage.height) : undefined,
    imageLang: frontImage?.lang,
    ingredients: ingredients || undefined,
    categories: (p.categories || "").trim() || undefined,
    serving_size_display,
    servings_per_container: validServingsPerContainer,
    nutrition: {
      calories,
      protein_g: typeof n.proteins_100g === "number" ? Math.min(n.proteins_100g, 100) : n.proteins,
      carbs_g: typeof n.carbohydrates_100g === "number" ? Math.min(n.carbohydrates_100g, 100) : n.carbohydrates,
      fat_g: typeof n.fat_100g === "number" ? Math.min(n.fat_100g, 100) : n.fat,
      fiber_g: typeof n.fiber_100g === "number" ? Math.min(n.fiber_100g, 50) : n.fiber,
      sugar_g: typeof n.sugars_100g === "number" ? Math.min(n.sugars_100g, 100) : n.sugars,
      sodium_mg:
        n.sodium_100g != null
          ? Math.min(Math.round(n.sodium_100g * 1000), 4000)
          : n.sodium != null
            ? Math.min(Math.round(n.sodium * 1000), 4000)
            : undefined,
      saturated_fat_g: typeof n["saturated-fat_100g"] === "number" ? Math.min(n["saturated-fat_100g"], 100) : n["saturated-fat"],
    },
    quantity: typeof p.quantity === "string" && p.quantity.trim() ? p.quantity.trim() : undefined,
    countries: Array.isArray(p.countries) ? p.countries.map(String) : undefined,
    source: "openfoodfacts",
  };
}

/** Fields safe for OFF v2 search — omit nutriments (503 risk). */
const OFF_SEARCH_FIELDS =
  "code,lang,product_name,product_name_en,generic_name,generic_name_en,brands,categories,ingredients_text,ingredients_text_en,countries,countries_tags,image_front_url,image_front_small_url";

/** Restrict discover browse to products sold in the user's market. */
function offMarketCountryFilter(): string {
  return `tagtype_1=countries&tag_contains_1=contains&tag_1=${getActiveMarket().offCountryTag}`;
}

export type OFFSearchHost = "world" | "us";

export type OFFSearchOptions = {
  host?: OFFSearchHost;
  maxPageSize?: number;
  page?: number;
  /** Try legacy CGI search before v2 (more reliable for US category browse). */
  preferCgi?: boolean;
  /** Prefer English product names when mapping OFF hits. */
  preferEnglish?: boolean;
};

function offSearchBaseUrl(host: OFFSearchHost = "world"): string {
  return host === "us"
    ? "https://us.openfoodfacts.org/api/v2/search"
    : "https://world.openfoodfacts.org/api/v2/search";
}

function offCgiSearchBaseUrl(host: OFFSearchHost = "world"): string {
  return host === "us"
    ? "https://us.openfoodfacts.org/cgi/search.pl"
    : "https://world.openfoodfacts.org/cgi/search.pl";
}

function mapOffSearchProducts(
  products: unknown,
  excludeDigits: string,
  options?: { usOnly?: boolean; preferEnglish?: boolean },
): ProductInfo[] {
  if (!Array.isArray(products)) return [];

  const rawByBarcode = new Map<string, Record<string, unknown>>();
  const out: ProductInfo[] = [];
  const preferEnglish = options?.preferEnglish === true || options?.usOnly === true;

  for (const p of products) {
    const raw = p as Record<string, unknown>;
    const info = offHitToProductInfo(p, preferEnglish);
    if (!info) continue;
    if (excludeDigits && String(info.barcode).replace(/\D/g, "") === excludeDigits) continue;
    const key = String(info.barcode).replace(/\D/g, "");
    if (key) rawByBarcode.set(key, raw);
    out.push(info);
  }

  if (options?.usOnly) {
    return filterToMarket(out, getActiveMarket(), rawByBarcode);
  }
  return out;
}

/**
 * Turn raw OFF search rows into products exactly as a live swap search does
 * (used for rows read back from the shared swap search cache).
 */
export function mapOffSearchRows(
  rows: unknown,
  excludeBarcode?: string | null,
  options?: { usOnly?: boolean; preferEnglish?: boolean },
): ProductInfo[] {
  const excludeDigits = excludeBarcode ? String(excludeBarcode).replace(/\D/g, "") : "";
  return mapOffSearchProducts(rows, excludeDigits, options);
}

async function fetchOFFSearchCgi(
  queryString: string,
  pageSize: number,
  excludeDigits: string,
  options?: OFFSearchOptions & { usOnly?: boolean },
): Promise<ProductInfo[]> {
  const host = options?.host ?? "world";
  const page = Math.max(1, options?.page ?? 1);
  const size = Math.min(Math.max(1, pageSize), options?.maxPageSize ?? 24);
  try {
    const res = await fetchWithTimeout(
      `${offCgiSearchBaseUrl(host)}?${queryString}&action=process&json=1&page=${page}&page_size=${size}`,
      { headers: { "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)" } },
      10_000,
    );
    if (res.status === 429) {
      markRateLimited("openfoodfacts");
      return [];
    }
    if (!res.ok) {
      console.warn("[OFF] CGI search HTTP", res.status, "host:", host);
      return [];
    }

    const data: any = await res.json().catch(() => null);
    return mapOffSearchProducts(data?.products, excludeDigits, {
      usOnly: options?.usOnly,
      preferEnglish: options?.preferEnglish,
    });
  } catch {
    return [];
  }
}

async function fetchOFFSearchV2(
  queryString: string,
  pageSize: number,
  excludeDigits: string,
  options?: OFFSearchOptions & { usOnly?: boolean },
): Promise<ProductInfo[]> {
  const host = options?.host ?? "world";
  const maxPageSize = options?.maxPageSize ?? 24;
  const page = Math.max(1, options?.page ?? 1);

  try {
    const res = await fetchWithTimeout(
      `${offSearchBaseUrl(host)}?${queryString}&page=${page}&page_size=${Math.min(Math.max(1, pageSize), maxPageSize)}&fields=${OFF_SEARCH_FIELDS}`,
      { headers: { "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)" } },
      8_000,
    );
    if (res.status === 429) {
      markRateLimited("openfoodfacts");
      return [];
    }
    if (res.ok) {
      const data: any = await res.json().catch(() => null);
      return mapOffSearchProducts(data?.products, excludeDigits, {
        usOnly: options?.usOnly,
        preferEnglish: options?.preferEnglish,
      });
    }
    console.warn("[OFF] v2 search HTTP", res.status, "host:", host);
  } catch {
    // fall through
  }
  return [];
}

async function fetchOFFSearch(
  queryString: string,
  pageSize: number,
  excludeBarcode?: string | null,
  options?: OFFSearchOptions & { usOnly?: boolean },
): Promise<ProductInfo[]> {
  if (isRateLimited("openfoodfacts")) return [];

  const excludeDigits = excludeBarcode ? String(excludeBarcode).replace(/\D/g, "") : "";

  if (options?.preferCgi) {
    const cgi = await fetchOFFSearchCgi(queryString, pageSize, excludeDigits, options);
    if (cgi.length > 0) return cgi;
    return fetchOFFSearchV2(queryString, pageSize, excludeDigits, options);
  }

  const v2 = await fetchOFFSearchV2(queryString, pageSize, excludeDigits, options);
  if (v2.length > 0) return v2;

  return fetchOFFSearchCgi(queryString, pageSize, excludeDigits, options);
}

/**
 * Search Open Food Facts by term and return multiple products (for alternatives).
 * Excludes product with excludeBarcode when provided.
 */
export async function searchOFFByTerm(
  term: string,
  pageSize: number,
  excludeBarcode?: string | null,
  options?: OFFSearchOptions,
): Promise<ProductInfo[]> {
  if (!term?.trim()) return [];

  const searchTerms = encodeURIComponent(term.trim().slice(0, 80));
  return fetchOFFSearch(
    `search_terms=${searchTerms}`,
    pageSize,
    excludeBarcode,
    options,
  );
}

const OFF_FULL_TEXT_SEARCH_URL = "https://search.openfoodfacts.org/search";
// Since Nov 2026 Search-a-licious returns no nutriments, so a hit can't be scored
// like a barcode lookup; scores come from the product record (fillSearchRecords).
const OFF_FULL_TEXT_FIELDS =
  "code,lang,product_name,product_name_en,generic_name,generic_name_en,brands,categories,nutriments,serving_size,quantity,countries,images,selected_images,image_front_url,image_front_small_url,unique_scans_n";

/**
 * Fields for the search list: enough to name, picture and diet-filter a product
 * (ingredients), but no nutriments — the list shows no scores.
 */
const OFF_FULL_TEXT_LIST_FIELDS =
  "code,lang,product_name,product_name_en,generic_name,generic_name_en,brands,categories,ingredients_text,ingredients_text_en,quantity,countries,images,selected_images,image_front_url,image_front_small_url,unique_scans_n";

/** Products OFF contributors finished: ingredients, nutrition facts and a chosen front photo. */
const COMPLETE_PRODUCT_CLAUSE =
  'states_tags:"en:ingredients-completed" AND states_tags:"en:nutrition-facts-completed" AND states_tags:"en:front-photo-selected"';

/**
 * Search-a-licious returns brands as tags: "xx:General Mills" or
 * "xx:general-mills". Strip the language prefix, and turn a slug back into words.
 */
export function searchTagToText(tag: string): string {
  const text = tag.replace(/^[a-z]{2}:/i, "").trim();
  return /^[a-z0-9]+(-[a-z0-9]+)+$/.test(text) ? text.replace(/-/g, " ") : text;
}

/**
 * Clean words → engine syntax. `prefix` adds a wildcard to the last word (2+
 * letters; a 1-letter wildcard matches half the catalog). `fuzzy` allows one
 * edit in words of 4+ letters. Numbers are left exact either way.
 */
export function toEngineWords(words: string, options?: { prefix?: boolean; fuzzy?: boolean }): string {
  const list = words.split(" ").filter(Boolean);
  return list
    .map((w, i) => {
      const numeric = /^\d+$/.test(w);
      if (options?.fuzzy && !numeric && w.length >= 4) return `${w}~1`;
      if (options?.prefix && i === list.length - 1 && !numeric && w.length >= 2) return `${w}*`;
      return w;
    })
    .join(" ");
}

/** Opens the connection to the search engine early, so the first typed letter doesn't pay for it. */
export function warmUpProductSearch(): void {
  void fetch(`${OFF_FULL_TEXT_SEARCH_URL}?q=a&page_size=1&fields=code`, {
    headers: { "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)" },
  }).catch(() => undefined);
}

export type OFFFullTextPage = { products: ProductInfo[]; pageCount: number };

/**
 * Full-text product search (Open Food Facts "Search-a-licious").
 *
 * The classic v2 /search endpoint ignores `search_terms` and returns OFF's
 * popular products, so a query like "oreos" came back as bread and water.
 * Search-a-licious matches the words (with stemming), filters to the US market
 * and ranks by how often a product is scanned — so the real, common product
 * comes first instead of a one-off upload. Hits include nutriments, but no
 * ingredient text; callers resolve the canonical record for scoring.
 */
export async function searchOFFFullText(
  term: string,
  options?: {
    page?: number;
    pageSize?: number;
    /** Extra query clause built by the app (e.g. a labels filter), not user text. */
    clause?: string;
    /** Treat the last word as the start of a word, for search as you type ("chee" → Cheerios). */
    prefix?: boolean;
    /** Allow one typo in each word of 4+ letters ("cherios" → Cheerios). */
    fuzzy?: boolean;
    signal?: AbortSignal;
    timeoutMs?: number;
    /**
     * Only products that are finished on OFF: ingredients and nutrition filled in and a
     * front photo chosen. Search shows nothing it can't score or picture.
     */
    complete?: boolean;
    /**
     * "only": products sold in the active market. "outside": everything else, English
     * labels only (US users read English). Unset: the market is part of the match, as before.
     */
    market?: "only" | "outside";
  },
): Promise<OFFFullTextPage> {
  // Lowercase and strip query syntax: "/" starts a regex and AND/OR/NOT are
  // operators, so a name like "Salt & Vinegar / Family Size" would be a 400.
  const words = term
    .trim()
    .slice(0, 80)
    .toLowerCase()
    .replace(/["\\:()[\]{}^~*?!+\-/&|<>=]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!words || isRateLimited("off-search")) return { products: [], pageCount: 0 };
  const engineWords = toEngineWords(words, options);
  const page = Math.max(1, options?.page ?? 1);
  const pageSize = Math.min(Math.max(1, options?.pageSize ?? 20), 50);
  const clause = options?.clause ? ` ${options.clause}` : "";
  // Search-a-licious field names (not the product API's *_tags names): countries, labels.
  const country = `countries:"${getActiveMarket().offCountryTag}"`;
  let query: string;
  if (options?.complete || options?.market) {
    const parts = [`(${engineWords})`];
    if (options.clause) parts.push(options.clause);
    if (options.complete) parts.push(COMPLETE_PRODUCT_CLAUSE);
    if (options.market === "only") parts.push(country);
    if (options.market === "outside") parts.push(`NOT ${country}`, 'lang:"en"');
    query = parts.join(" AND ");
  } else {
    query = `${engineWords}${clause} ${country}`;
  }
  const q = encodeURIComponent(query);
  const fields = options?.complete ? OFF_FULL_TEXT_LIST_FIELDS : OFF_FULL_TEXT_FIELDS;
  const res = await fetchWithTimeout(
    `${OFF_FULL_TEXT_SEARCH_URL}?q=${q}&page=${page}&page_size=${pageSize}&sort_by=-unique_scans_n&fields=${fields}`,
    { headers: { "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)" }, signal: options?.signal },
    options?.timeoutMs ?? 8_000,
  );
  if (res.status === 429) {
    markRateLimited("off-search");
    throw new Error("Search is rate limited");
  }
  if (!res.ok) throw new Error(`Search failed (HTTP ${res.status})`);
  const data: any = await res.json();
  const hits: unknown[] = Array.isArray(data?.hits) ? data.hits : [];
  const products: ProductInfo[] = [];
  for (const raw of hits) {
    const p = raw as Record<string, unknown>;
    // Search-a-licious returns lists where the product API returns strings.
    const asProduct = {
      ...p,
      brands: Array.isArray(p.brands) ? p.brands.map((b) => searchTagToText(String(b))).join(",") : p.brands,
      categories: Array.isArray(p.categories) ? p.categories.join(", ") : p.categories,
    };
    const info = offHitToProductInfo(asProduct, true);
    if (info?.barcode) products.push(info);
  }
  return { products, pageCount: typeof data?.page_count === "number" ? data.page_count : 0 };
}

/**
 * Search Open Food Facts by brand tag (more reliable than free-text for store brands).
 */
export async function searchOFFByBrand(
  brand: string,
  pageSize: number,
  excludeBarcode?: string | null,
  options?: OFFSearchOptions,
): Promise<ProductInfo[]> {
  if (!brand?.trim()) return [];

  const slug = brand
    .trim()
    .toLowerCase()
    .replace(/['']/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!slug) return [];

  return fetchOFFSearch(
    `tagtype_0=brands&tag_contains_0=contains&tag_0=${encodeURIComponent(slug)}`,
    pageSize,
    excludeBarcode,
    options,
  );
}

/**
 * Search Open Food Facts by category tag (e.g. "soft-drinks", "instant-noodles").
 */
export async function searchOFFByCategory(
  categorySlug: string,
  pageSize: number,
  excludeBarcode?: string | null,
  options?: OFFSearchOptions,
): Promise<ProductInfo[]> {
  if (!categorySlug?.trim()) return [];
  const slug = categorySlug.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
  if (!slug) return [];

  return fetchOFFSearch(
    `tagtype_0=categories&tag_contains_0=contains&tag_0=${encodeURIComponent(slug)}`,
    pageSize,
    excludeBarcode,
    options,
  );
}

export type OFFDiscoverQuery =
  | { type: "category"; value: string }
  | { type: "term"; value: string };

function buildDiscoverUsQueryString(query: OFFDiscoverQuery): string {
  if (query.type === "category") {
    const slug = query.value.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    return `tagtype_0=categories&tag_contains_0=contains&tag_0=${encodeURIComponent(slug)}&${offMarketCountryFilter()}`;
  }
  const searchTerms = encodeURIComponent(query.value.trim().slice(0, 80));
  return `search_terms=${searchTerms}&${offMarketCountryFilter()}`;
}

/**
 * Search OFF for Discover category browse — legacy; categories use curated barcodes.
 */
export async function searchOFFDiscoverQuery(
  query: OFFDiscoverQuery,
  pageSize: number,
  page: number,
  excludeBarcode?: string | null,
): Promise<{ products: ProductInfo[]; hostUsed: OFFSearchHost | null }> {
  if (isRateLimited("openfoodfacts")) {
    return { products: [], hostUsed: null };
  }

  const queryString = buildDiscoverUsQueryString(query);
  let products = await fetchOFFSearch(queryString, pageSize, excludeBarcode, {
    host: "us",
    page,
    maxPageSize: pageSize,
    preferCgi: true,
    preferEnglish: true,
    usOnly: false,
  });
  if (products.length === 0 && query.type === "term") {
    const termsOnly = `search_terms=${encodeURIComponent(query.value.trim().slice(0, 80))}`;
    products = await fetchOFFSearch(termsOnly, pageSize, excludeBarcode, {
      host: "us",
      page,
      maxPageSize: pageSize,
      preferCgi: true,
      preferEnglish: true,
      usOnly: false,
    });
  }

  // Category tag without country filter (some OFF tags 503 with country constraint).
  if (products.length === 0 && query.type === "category") {
    const slug = query.value.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    const tagOnly = `tagtype_0=categories&tag_contains_0=contains&tag_0=${encodeURIComponent(slug)}`;
    products = await fetchOFFSearch(tagOnly, pageSize, excludeBarcode, {
      host: "us",
      page,
      maxPageSize: pageSize,
      preferCgi: true,
      preferEnglish: true,
      usOnly: false,
    });
  }

  return { products, hostUsed: products.length > 0 ? "us" : null };
}

/** Search OFF US database by brand tag slug (for Discover category scroll). */
export async function searchOFFDiscoverByBrand(
  brandSlug: string,
  pageSize: number,
  page: number,
  excludeBarcode?: string | null,
): Promise<ProductInfo[]> {
  if (isRateLimited("openfoodfacts") || !brandSlug?.trim()) return [];

  const slug = brandSlug.trim().toLowerCase();
  const queryString = `tagtype_0=brands&tag_contains_0=contains&tag_0=${encodeURIComponent(slug)}`;
  return fetchOFFSearch(queryString, pageSize, excludeBarcode, {
    host: "us",
    page,
    maxPageSize: pageSize,
    preferCgi: true,
    preferEnglish: true,
    usOnly: false,
  });
}

/**
 * Search Open Food Facts by product name (and optional brand).
 * Returns the single best-matching product by name so photo-scan scores match barcode-scan for the same product.
 */
export async function searchProductByName(
  productName: string,
  brand?: string | null,
): Promise<ProductInfo | null> {
  if (!productName?.trim()) return null;
  if (isRateLimited("openfoodfacts")) return null;

  const query = [productName.trim(), brand?.trim()].filter(Boolean).join(" ");
  const searchTerms = encodeURIComponent(query.slice(0, 80));

  try {
    const res = await fetchWithTimeout(
      `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${searchTerms}&search_simple=1&action=process&json=1&page_size=10`,
      { headers: { "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)" } },
      5_000,
    );
    if (res.status === 429) { markRateLimited("openfoodfacts"); return null; }
    if (!res.ok) return null;

    const data: any = await res.json().catch(() => null);
    if (!data) return null;
    const products = data.products;
    if (!Array.isArray(products) || products.length === 0) return null;

    // Open Food Facts often has several records for one product (different
    // countries, duplicate uploads). Name similarity decides which hits are
    // "the same product"; among those, the record with the sharper English
    // photo and fuller English data wins.
    const hits: { raw: Record<string, unknown>; result: ProductInfo; nameScore: number }[] = [];
    for (const p of products) {
      const result = offHitToProductInfo(p);
      if (!result) continue;
      hits.push({ raw: p as Record<string, unknown>, result, nameScore: nameMatchScore(productName, result.name) });
    }
    const best = pickBestHit(
      hits,
      (h) => h.nameScore,
      (h) => scoreOffRecord(h.raw),
    );
    return best?.result ?? null;
  } catch {
    return null;
  }
}

/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------------------
// USDA FoodData Central (requires free API key from data.gov)
// ---------------------------------------------------------------------------
// Read from process.env (inlined at build) or from app.config.js extra (runtime).
// If you add the key to .env, restart the dev server with: npx expo start -c
function getUsdaApiKey(): string {
  const fromEnv = process.env.EXPO_PUBLIC_USDA_FDC_API_KEY;
  if (fromEnv) return fromEnv;
  try {
    const Constants = require("expo-constants").default;
    const extra = Constants?.expoConfig?.extra as Record<string, string> | undefined;
    return extra?.EXPO_PUBLIC_USDA_FDC_API_KEY ?? "";
  } catch {
    return "";
  }
}
class UsdaNoAnswerError extends Error {}

async function lookupUsdaFdc(barcode: string): Promise<ProductInfo | null> {
  const usdaKey = getUsdaApiKey();
  const usdaStart = Date.now();
  diag("USDA lookup start", { barcode, hasKey: !!usdaKey });
  if (!usdaKey) {
    diag("USDA skipped", { reason: "no API key" });
    return null;
  }
  if (isRateLimited("usda")) {
    diag("USDA skipped", { reason: "rate limited" });
    return null;
  }

  try {
    const res = await fetchWithTimeout(
      `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(usdaKey)}&query=${encodeURIComponent(barcode)}&pageSize=20`,
      { headers: { "User-Agent": "Gutsy/1.0" } },
    );
    if (res.status === 429) { markRateLimited("usda"); return null; }
    if (res.status >= 500) throw new UsdaNoAnswerError(`USDA answered HTTP ${res.status}`);
    if (!res.ok) return null;

    const data = await res.json();
    const foods = data.foods;
    if (!Array.isArray(foods)) return null;

    const variants = getBarcodeVariants(barcode);
    for (const food of foods) {
      const gtin = food.gtinUpc;
      if (gtin == null) continue;
      const gtinStr = String(gtin).replace(/\D/g, "");
      if (!gtinStr || !variants.includes(gtinStr)) continue;

      diag("USDA hit", { barcode, ms: Date.now() - usdaStart });
      const name = food.description ?? food.brandName ?? food.brandOwner ?? "Unknown";
      const brand = food.brandOwner ?? food.brandName ?? "";

      const nutrients = food.foodNutrients ?? [];
      const getNut = (id: number) =>
        nutrients.find((n: { nutrientId?: number }) => n.nutrientId === id);
      const calories = getNut(1008)?.value ?? getNut(2047)?.value;
      const protein = getNut(1003)?.value;
      const carbs = getNut(1005)?.value;
      const fat = getNut(1004)?.value;
      const fiber = getNut(1079)?.value;
      const sugar = getNut(2000)?.value;
      const sodium = getNut(1093)?.value;

      // Validate and cap extreme values
      let validatedCalories = calories;
      if (typeof calories === "number" && calories > 2000) {
        console.warn("[USDA] Unusually high calories per 100g:", calories, "for product:", name);
        validatedCalories = Math.min(calories, 2000);
      }

      return {
        name: String(name).trim(),
        brand: String(brand).trim(),
        barcode,
        imageUrl: undefined,
        ingredients:
          typeof food.ingredients === "string" && food.ingredients.trim()
            ? food.ingredients.trim()
            : undefined,
        categories: food.foodCategory,
        nutrition: {
          calories: validatedCalories,
          protein_g: typeof protein === "number" ? Math.min(protein, 100) : protein, // Max 100g protein per 100g
          carbs_g: typeof carbs === "number" ? Math.min(carbs, 100) : carbs, // Max 100g carbs per 100g
          fat_g: typeof fat === "number" ? Math.min(fat, 100) : fat, // Max 100g fat per 100g
          fiber_g: typeof fiber === "number" ? Math.min(fiber, 50) : fiber, // Max 50g fiber per 100g
          sugar_g: typeof sugar === "number" ? Math.min(sugar, 100) : sugar, // Max 100g sugar per 100g
          sodium_mg: typeof sodium === "number" ? Math.min(sodium, 4000) : sodium, // Max 4000mg sodium per 100g
        },
        source: "usda",
      };
    }
    return null;
  } catch (e) {
    diag("USDA error", { barcode, ms: Date.now() - usdaStart, err: String(e) });
    if (e instanceof UsdaNoAnswerError || isNetworkRequestFailure(e)) throw e;
    return null;
  }
}

/** Map one USDA FDC food hit to ProductInfo (for search results). */
function usdaFoodToProductInfo(food: any): ProductInfo | null {
  const name = food.description ?? food.brandName ?? food.brandOwner ?? "";
  if (!String(name).trim()) return null;
  const nutrients = food.foodNutrients ?? [];
  const getNut = (id: number) =>
    nutrients.find((n: { nutrientId?: number }) => n.nutrientId === id);
  const calories = getNut(1008)?.value ?? getNut(2047)?.value;
  const protein = getNut(1003)?.value;
  const carbs = getNut(1005)?.value;
  const fat = getNut(1004)?.value;
  const fiber = getNut(1079)?.value;
  const sugar = getNut(2000)?.value;
  const sodium = getNut(1093)?.value;

  // Validate and cap extreme values
  let validatedCalories = calories;
  if (typeof calories === "number" && calories > 2000) {
    console.warn("[USDA search] Unusually high calories per 100g:", calories, "for product:", name);
    validatedCalories = Math.min(calories, 2000);
  }

  return {
    name: String(name).trim(),
    brand: String(food.brandOwner ?? food.brandName ?? "").trim(),
    barcode: food.gtinUpc != null ? String(food.gtinUpc) : "",
    imageUrl: undefined,
    ingredients:
      typeof food.ingredients === "string" && food.ingredients.trim()
        ? food.ingredients.trim()
        : undefined,
    categories: food.foodCategory,
    nutrition: {
      calories: typeof validatedCalories === "number" ? Math.round(validatedCalories) : undefined,
      protein_g: typeof protein === "number" ? Math.min(protein, 100) : protein, // Max 100g protein per 100g
      carbs_g: typeof carbs === "number" ? Math.min(carbs, 100) : carbs, // Max 100g carbs per 100g
      fat_g: typeof fat === "number" ? Math.min(fat, 100) : fat, // Max 100g fat per 100g
      fiber_g: typeof fiber === "number" ? Math.min(fiber, 50) : fiber, // Max 50g fiber per 100g
      sugar_g: typeof sugar === "number" ? Math.min(sugar, 100) : sugar, // Max 100g sugar per 100g
      sodium_mg: typeof sodium === "number" ? Math.min(Math.round(sodium), 4000) : undefined, // Max 4000mg sodium per 100g
    },
    source: "usda",
  };
}

/**
 * Search USDA FDC by text query (for alternatives when OFF has few results).
 */
export async function searchUsdaByQuery(
  query: string,
  pageSize: number,
): Promise<ProductInfo[]> {
  const usdaKey = getUsdaApiKey();
  if (!usdaKey || !query?.trim()) return [];
  if (isRateLimited("usda")) return [];

  try {
    const res = await fetchWithTimeout(
      `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(usdaKey)}&query=${encodeURIComponent(query.trim().slice(0, 60))}&pageSize=${Math.min(Math.max(1, pageSize), 20)}`,
      { headers: { "User-Agent": "Gutsy/1.0" } },
      8_000,
    );
    if (res.status === 429) {
      markRateLimited("usda");
      return [];
    }
    if (!res.ok) return [];

    const data = await res.json().catch(() => null);
    if (!data) return [];
    const foods = data.foods;
    if (!Array.isArray(foods)) return [];

    const out: ProductInfo[] = [];
    for (const food of foods) {
      const info = usdaFoodToProductInfo(food);
      if (info) out.push(info);
    }
    return out;
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// UPC ItemDB (fallback)
// ---------------------------------------------------------------------------

async function lookupUpcItemDb(barcode: string): Promise<ProductInfo | null> {
  if (isRateLimited("upcitemdb")) return null;
  try {
    const res = await fetchWithTimeout(
      `https://api.upcitemdb.com/prod/trial/lookup?upc=${barcode}`,
      {
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Gutsy/1.0",
        },
      },
    );
    if (res.status === 429) { markRateLimited("upcitemdb"); return null; }
    if (!res.ok) return null;

    const data = await res.json();
    const items = data.items;
    if (!Array.isArray(items) || items.length === 0) return null;

    const item = items[0];
    if (!item.title) return null;

    return {
      name: (item.title || "").trim(),
      brand: (item.brand || "").trim(),
      barcode,
      imageUrl:
        Array.isArray(item.images) && item.images.length > 0
          ? item.images[0]
          : undefined,
      ingredients: undefined,
      categories: (item.category || "").trim() || undefined,
      nutrition: {},
      source: "upcitemdb",
    };
  } catch (e) {
    if (isNetworkRequestFailure(e)) throw e;
    return null;
  }
}

// ---------------------------------------------------------------------------
// Barcode Lookup (optional)
// ---------------------------------------------------------------------------

const BARCODE_LOOKUP_KEY = process.env.EXPO_PUBLIC_BARCODE_LOOKUP_API_KEY ?? "";

async function lookupBarcodeLookup(barcode: string): Promise<ProductInfo | null> {
  if (!BARCODE_LOOKUP_KEY) return null;
  if (isRateLimited("barcodelookup")) return null;

  try {
    const res = await fetchWithTimeout(
      `https://api.barcodelookup.com/v3/products?barcode=${encodeURIComponent(barcode)}&key=${encodeURIComponent(BARCODE_LOOKUP_KEY)}`,
      { headers: { "User-Agent": "Gutsy/1.0" } },
    );
    if (res.status === 429) { markRateLimited("barcodelookup"); return null; }
    if (!res.ok) return null;

    const data = await res.json();
    const products = data.products;
    if (!Array.isArray(products) || products.length === 0) return null;

    const p = products[0];
    const title = p.product_name ?? p.title ?? p.product_title ?? "";
    if (!title) return null;

    const images = p.images;
    const imageUrl =
      Array.isArray(images) && images.length > 0
        ? typeof images[0] === "string"
          ? images[0]
          : images[0].link ?? images[0].url
        : undefined;

    const nutrition: ProductInfo["nutrition"] = {};
    const nf = p.nutrition_facts ?? p.nutrition_facts_string ?? "";
    if (typeof nf === "string") {
      const calMatch = nf.match(/(?:calories|cal)\s*:?\s*(\d+)/i);
      if (calMatch) nutrition.calories = parseInt(calMatch[1], 10);
      const proMatch = nf.match(/protein\s*:?\s*(\d+(?:\.\d+)?)\s*g/i);
      if (proMatch) nutrition.protein_g = parseFloat(proMatch[1]);
      const carbMatch = nf.match(/carb(?:ohydrate)?s?\s*:?\s*(\d+(?:\.\d+)?)\s*g/i);
      if (carbMatch) nutrition.carbs_g = parseFloat(carbMatch[1]);
      const fatMatch = nf.match(/fat\s*:?\s*(\d+(?:\.\d+)?)\s*g/i);
      if (fatMatch) nutrition.fat_g = parseFloat(fatMatch[1]);
      const sodiumMatch = nf.match(/sodium\s*:?\s*(\d+)\s*mg/i);
      if (sodiumMatch) nutrition.sodium_mg = parseInt(sodiumMatch[1], 10);
    }

    return {
      name: String(title).trim(),
      brand: (p.brand ?? p.manufacturer ?? "").trim(),
      barcode,
      imageUrl,
      ingredients: p.ingredients ? String(p.ingredients).trim() : undefined,
      categories: p.category ? String(p.category).trim() : undefined,
      nutrition,
      source: "barcodelookup",
    };
  } catch (e) {
    if (isNetworkRequestFailure(e)) throw e;
    return null;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Pick the first valid result from an array (null-safe). */
/**
 * Combine whatever the databases answered for one barcode into one record.
 *  - name, brand, nutrition: the first answer a reader can read (Open Food Facts
 *    first; a clearly non-English record is passed over for one that isn't);
 *  - ingredients: merged, but never mixing languages;
 *  - photo: the best across all answers — sharp and English preferred, not
 *    simply whichever database answered first.
 */
function mergeAnswers(results: (ProductInfo | null)[]): ProductInfo | null {
  const valid = results.filter((p): p is ProductInfo => !!p && hasEnoughInfo(p));
  if (valid.length === 0) return null;

  const primaryIndex = pickPrimaryIndex(valid);
  const primary = valid[primaryIndex];
  const secondary = valid.find((p, i) => i !== primaryIndex && p.source !== primary.source) ?? null;

  const merged = enrichProduct(primary, secondary);
  const image = chooseBestImage(valid);
  return {
    ...merged,
    imageUrl: image?.url,
    imageMinSide: image?.minSide,
    imageLang: image?.lang,
  };
}

/**
 * An Open Food Facts record that arrived after the lookup had settled for another
 * database's: put together the way the lookup would have if it had come in time.
 */
export function withLateOffRecord(off: ProductInfo, settledFor: ProductInfo | null): ProductInfo {
  if (standsAlone(off) || settledFor?.source !== "usda") return off;
  const merged = mergeAnswers([off, settledFor]) ?? off;
  return { ...merged, provisional: undefined, ingredientsUnavailable: undefined };
}

// Lookups running now, by canonical barcode: a second caller (the tap-time prefetch and
// the product page, say) joins the first instead of sending the same requests again.
const lookupsInFlight = new Map<string, Promise<ProductInfo | null>>();

/**
 * Look up a product by barcode.
 *
 * Uses a **phased** strategy to avoid overwhelming mobile networks:
 *   Phase 1 — Primary sources (OFF + USDA) with primary variant (2 requests).
 *             Most products (~90 %) are found here.
 *   Phase 2 — Secondary variant for primary sources + fallback sources with
 *             primary variant (up to 4 more requests). Only fires if Phase 1
 *             returned nothing.
 *
 * Results are cached in-memory (30 min TTL, 200 entries) so re-scanning the same
 * product is instant and we hit OFF less often, reducing 429 rate limits.
 *
 * Null means the databases answered and don't have it. When Open Food Facts didn't
 * answer, a record without ingredients comes back marked `ingredientsUnavailable`, and
 * finding nothing at all throws.
 */
export function lookupProduct(barcode: string): Promise<ProductInfo | null> {
  const key = getBarcodeVariants(String(barcode ?? "").trim())[0];
  if (!key) return runLookupProduct(barcode);
  let run = lookupsInFlight.get(key);
  if (!run) {
    run = runLookupProduct(barcode).finally(() => {
      lookupsInFlight.delete(key);
    });
    lookupsInFlight.set(key, run);
  }
  // Each caller gets its own copy: callers may adjust the record they're handed.
  return run.then((product) => (product ? { ...product } : product));
}

async function runLookupProduct(barcode: string): Promise<ProductInfo | null> {
  const trimmed = String(barcode ?? "").trim();
  if (!trimmed) return null;
  const variants = getBarcodeVariants(trimmed);
  const canonicalBarcode = variants[0];
  if (!canonicalBarcode || canonicalBarcode.length < 8) return null;

  console.log("[lookup] looking up barcode:", canonicalBarcode, "variants:", variants);

  // ── Cache check ──────────────────────────────────────────────────────
  const cached = getCached(canonicalBarcode);
  if (cached) {
    console.log("[lookup] cache hit:", cached.name);
    prefetchProductImage(cached.imageUrl);
    return { ...cached };
  }

  // Track whether every attempted source failed due to a network/timeout
  // error (as opposed to a clean "not found" response) so we can tell the
  // caller "we couldn't check" instead of misreporting it as a confirmed
  // absence from the database.
  let lookupAttempts = 0;
  let lookupNetworkFailures = 0;
  const trackAttempt = (label: string, e: unknown): null => {
    lookupAttempts++;
    if (isNetworkRequestFailure(e)) lookupNetworkFailures++;
    console.warn(`[lookup] ${label} error:`, e instanceof Error ? e.message : String(e));
    return null;
  };

  // Set when Open Food Facts errored or was rate-limited, as opposed to cleanly
  // answering "not found". A record from another database is then only a
  // stand-in: two devices could otherwise lock in different records (and scores)
  // for one barcode depending on whether OFF happened to answer.
  let offUnavailable = false;
  const offFailed = (label: string, e: unknown): null => {
    offUnavailable = true;
    return trackAttempt(label, e);
  };
  // USDA can hold an ingredient list Open Food Facts lacks.
  let usdaUnavailable = false;
  const usdaFailed = (label: string, e: unknown): null => {
    usdaUnavailable = true;
    return trackAttempt(label, e);
  };
  // Some other database did answer, so the phone itself is online.
  let reachedAny = false;
  const reached = <T,>(answer: T): T => {
    reachedAny = true;
    return answer;
  };
  const finish = (product: ProductInfo): ProductInfo => {
    product.barcode = canonicalBarcode;
    prefetchProductImage(product.imageUrl);
    const hasIngredients = Boolean(product.ingredients?.trim());
    if (offUnavailable && product.source !== "openfoodfacts") {
      product.provisional = true;
      if (!hasIngredients) product.ingredientsUnavailable = true;
      return product;
    }
    // Open Food Facts has no list for it, but USDA might have: right for now, ask again later.
    if (!hasIngredients && (usdaUnavailable || isRateLimited("usda"))) {
      product.provisional = true;
      return product;
    }
    setCache(canonicalBarcode, product);
    return product;
  };

  // ── Phase 1: Parallel lookup with aggressive timeout (4s total) ─
  const startTime = Date.now();

  const usda = withTimeout(lookupUsdaFdc(variants[0]), LOOKUP_TIMEOUT_MS).catch((e) =>
    usdaFailed(`USDA for ${variants[0]}`, e),
  );
  const off = await withTimeout(lookupOpenFoodFacts(variants[0]), LOOKUP_TIMEOUT_MS).catch((e) =>
    offFailed(`OFF for ${variants[0]}`, e),
  );
  // A complete Open Food Facts record is the answer. Otherwise wait for USDA to fill in
  // what's missing. This depends on the record, never on which database answered first,
  // so every phone gets the same score.
  const phase1: (ProductInfo | null)[] = off && standsAlone(off) ? [off, null] : [off, await usda];

  const phase1Time = Date.now() - startTime;
  console.log(`[lookup] phase1 completed in ${phase1Time}ms:`, phase1.map((r) => r ? `${r.source}:${r.name}` : "null"));
  diag("phase1 done", {
    barcode: canonicalBarcode,
    off: phase1[0] ? "ok" : "null",
    usda: phase1[1] ? "ok" : "null",
    found: !!mergeAnswers(phase1),
  });

  // A 429 (or a skip while cooling down from one) returns null without throwing.
  if (isRateLimited("openfoodfacts")) offUnavailable = true;

  let found = mergeAnswers(phase1);
  if (found) return finish(found);

  // ── Phase 2: secondary variants + fallback sources with 6s total timeout ────
  const phase2Tasks: Promise<ProductInfo | null>[] = [];
  const phase2StartTime = Date.now();

  // Try secondary variants with primary sources (shorter timeout)
  for (let v = 1; v < variants.length; v++) {
    phase2Tasks.push(
      withTimeout(lookupOpenFoodFacts(variants[v]), LOOKUP_TIMEOUT_MS).catch((e) =>
        offFailed(`OFF for variant ${variants[v]}`, e),
      )
    );
    phase2Tasks.push(
      withTimeout(lookupUsdaFdc(variants[v]), LOOKUP_TIMEOUT_MS).catch((e) =>
        usdaFailed(`USDA for variant ${variants[v]}`, e),
      )
    );
  }

  // Try fallback sources with primary variant only (conserve rate limits)
  phase2Tasks.push(
    withTimeout(lookupUpcItemDb(variants[0]), LOOKUP_TIMEOUT_MS).then(reached).catch((e) =>
      trackAttempt("UPCItemDB", e),
    )
  );
  phase2Tasks.push(
    withTimeout(lookupBarcodeLookup(variants[0]), LOOKUP_TIMEOUT_MS).catch((e) =>
      trackAttempt("BarcodeLookup", e),
    )
  );

  if (phase2Tasks.length > 0) {
    // Race all phase2 tasks against total timeout
    const phase2: (ProductInfo | null)[] = await Promise.race([
      Promise.all(phase2Tasks),
      createTimeout(SECONDARY_TIMEOUT_MS).then(() => [])
    ]).catch(() => []);
    
    const phase2Time = Date.now() - phase2StartTime;
    console.log(`[lookup] phase2 completed in ${phase2Time}ms:`, phase2.map((r: ProductInfo | null) => r ? `${r.source}:${r.name}` : "null"));
    
    found = mergeAnswers(phase2);
    diag("phase2 done", {
      barcode: canonicalBarcode,
      anyOk: phase2.some((r) => r != null),
      found: !!found,
    });
    if (isRateLimited("openfoodfacts")) offUnavailable = true;
    if (found) return finish(found);
  }

  const totalTime = Date.now() - startTime;
  console.warn(`[lookup] product not found for barcode: ${canonicalBarcode} (total time: ${totalTime}ms)`);

  // Only a name from our own catalog. Its ingredients are missing for good only if the
  // databases answered that they don't have the product.
  const fromCatalog = (product: ProductInfo): ProductInfo => {
    if (offUnavailable) return { ...product, provisional: true, ingredientsUnavailable: true };
    setCache(canonicalBarcode, product);
    return product;
  };

  const catalogEntry = findRetailerCatalogEntry(trimmed);
  if (catalogEntry && catalogEntry.name.toLowerCase() !== "store brand product") {
    const catalogProduct: ProductInfo = {
      name: catalogEntry.name,
      brand: catalogEntry.brand,
      barcode: canonicalBarcode,
      imageUrl: catalogEntry.imageUrl,
      nutrition: {},
      source: "openfoodfacts",
    };
    return fromCatalog(catalogProduct);
  }

  const categoryCurated = getDiscoverCategoryCuratedByBarcode(trimmed);
  if (categoryCurated) {
    const catalogHit = findRetailerCatalogEntry(categoryCurated.barcode);
    const categoryProduct: ProductInfo = {
      name: categoryCurated.name,
      brand: categoryCurated.brand,
      barcode: canonicalBarcode,
      imageUrl: categoryCurated.imageUrl ?? catalogHit?.imageUrl,
      nutrition: {},
      source: "openfoodfacts",
    };
    return fromCatalog(categoryProduct);
  }

  // Open Food Facts didn't answer but another database did: the phone is online, and the
  // product may well exist. Saying "not found" would be a guess.
  if (offUnavailable && reachedAny) throw new IngredientsUnavailableError(canonicalBarcode);

  // If every single source we tried failed due to a network/timeout error
  // (as opposed to at least one of them cleanly responding "not found"),
  // this almost certainly means the device is offline or every API is down
  // — not that we've confirmed the product isn't in any database. Surface
  // that distinctly so the UI doesn't tell the user "product not found"
  // when it should say "check your connection".
  if (lookupAttempts > 0 && lookupNetworkFailures === lookupAttempts) {
    throw new Error(
      `Network request failed while looking up barcode ${canonicalBarcode} — all ${lookupAttempts} sources were unreachable`,
    );
  }
  if (offUnavailable) throw new IngredientsUnavailableError(canonicalBarcode);

  return null;
}

/** What Open Food Facts said about a barcode; `unavailable` when it didn't answer. */
export type OffAnswer = { product: ProductInfo | null; unavailable: boolean };

/** Ask only Open Food Facts, and tell "it has no such product" apart from "it didn't answer". */
export async function askOpenFoodFacts(barcode: string, timeoutMs = LOOKUP_TIMEOUT_MS): Promise<OffAnswer> {
  const deadline = Date.now() + timeoutMs;
  const noAnswer = Symbol("no answer");
  let unavailable = false;

  for (const code of getGtinLookupVariants(barcode)) {
    const remaining = deadline - Date.now();
    if (remaining <= 0 || isRateLimited("openfoodfacts")) return { product: null, unavailable: true };

    const hit = await Promise.race([
      fetchOpenFoodFactsByCode(code, barcode).catch(() => noAnswer),
      new Promise<typeof noAnswer>((resolve) => setTimeout(() => resolve(noAnswer), remaining)),
    ]);
    if (typeof hit === "symbol") unavailable = true;
    else if (hit) return { product: hit, unavailable: false };
  }

  // A 429 comes back as null, not as an error.
  return { product: null, unavailable: unavailable || isRateLimited("openfoodfacts") };
}

/** Fast OFF-only lookup for Discover category scoring (skips USDA / fallback APIs). */
export async function lookupOffProductByBarcode(
  barcode: string,
  timeoutMs = LOOKUP_TIMEOUT_MS,
): Promise<ProductInfo | null> {
  return (await askOpenFoodFacts(barcode, timeoutMs)).product;
}

/** Image-only lookup via UPCItemDB and Barcode Lookup (skips OFF / USDA). */
export async function lookupProductImageFromFallbackApis(
  barcode: string,
  /** Only take a photo from a record this accepts (e.g. its name matches the product). */
  accept?: (hit: ProductInfo) => boolean,
): Promise<string | undefined> {
  const variants = getBarcodeVariants(barcode);
  if (variants.length === 0) return undefined;

  const tasks: Promise<ProductInfo | null>[] = [];
  for (const variant of variants.slice(0, 2)) {
    tasks.push(
      withTimeout(lookupUpcItemDb(variant), LOOKUP_TIMEOUT_MS).catch(() => null),
    );
    tasks.push(
      withTimeout(lookupBarcodeLookup(variant), LOOKUP_TIMEOUT_MS).catch(() => null),
    );
  }

  const results = await Promise.all(tasks);
  for (const hit of results) {
    const url = hit?.imageUrl?.trim();
    if (url && (!accept || accept(hit!))) return url;
  }
  return undefined;
}

const WARM_AGAIN_AFTER_MS = 30_000;
let warmedAt = 0;

/**
 * Pre-warm API connections (DNS + TLS handshakes) so the first real
 * scan is as fast as subsequent ones.  Fire-and-forget — errors are ignored.
 */
export function warmUpConnections(): void {
  // Called on every tap; a connection opened moments ago is still open.
  if (Date.now() - warmedAt < WARM_AGAIN_AFTER_MS) return;
  warmedAt = Date.now();
  // The recall check: opening this connection takes longer (~0.9 s) than the check itself.
  fetch("https://api.fda.gov/food/enforcement.json?limit=1", { method: "HEAD" }).catch(() => {});
  // The card's AI description goes through the proxy: boot it before the scan needs it.
  warmUpGroqProxy();
  fetch(
    `https://world.openfoodfacts.org/api/v2/product/0.json?fields=code,image_front_small_url`,
    { headers: { "User-Agent": "Gutsy/1.0" } },
  ).catch(() => {});
  // Photo mode searches here right after reading a package: open the connection now.
  fetch(`${OFF_FULL_TEXT_SEARCH_URL}?q=milk&page_size=1&fields=code`, {
    headers: { "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)" },
  }).catch(() => {});

  const usdaKey = getUsdaApiKey();
  if (usdaKey) {
    fetch(
      `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(usdaKey)}&query=test&pageSize=1`,
      { headers: { "User-Agent": "Gutsy/1.0" } },
    ).catch(() => {});
  }
}
