/**
 * Tier-aware, US-only category leaders for Better Alternatives.
 * +15 Gutsy minimum · archetype pools · nutrition downgrade guard.
 */

import { getLeafOffCategoryHint } from "@/lib/alternative-leaf-profiles";
import {
  detectArchetypeFromProduct,
  getArchetypeOffSearchTerms,
  getRelatedArchetypesForLeaf,
  isTopTierArchetype,
  MIN_GUT_DELTA,
  normalizeComparisonGutScore,
  shouldUseAlternativesFallback,
  type AlternativeArchetypeId,
} from "@/lib/alternative-archetypes";
import { buildWhyBetter } from "@/lib/alternative-why-better";
import {
  brandFamilyKey,
  buildAlternativeComparisonFromScan,
  MAX_ALTERNATIVES_PER_BRAND,
  productWordKey,
  resolveAlternativesScanContext,
} from "@/lib/alternative-display-filter";
import {
  alternativeRankScore,
  isBestAvailableEligibleAlternative,
  isEligibleAlternative,
  isPeerEligibleAlternative,
  selectBestAvailableAlternatives,
  selectPeerAlternatives,
  selectTopAlternatives,
  type AlternativeComparison,
} from "@/lib/alternative-better-than";
import {
  getAlternativeGateRejectionReason,
  passesAlternativeQualityGates,
} from "@/lib/alternative-quality";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import { scoreProductFame } from "@/lib/brand-fame";
import {
  getCuratedIdentityForBarcode,
} from "@/lib/curated-product-resolve";
import { normalizeProductForScoring } from "@/lib/ingredient-normalize";
import {
  adoptCanonicalProduct,
  getCachedCanonicalProduct,
  hydrateCanonicalProducts,
  isDataBackedProduct,
  resolveCanonicalProduct,
  scoreCanonicalProduct,
} from "@/lib/canonical-product";
import { fitsProfile } from "@/lib/profile-fit";
import { bakedScoringFields } from "@/lib/alternative-seeds/baked";
import { getCuratedAlternativesForArchetype, isDirectSeedForArchetype } from "@/lib/discover-category-seeds";
import {
  detectProductCategory,
  detectProductCategoryFromName,
  getCuratedPoolKey,
  type DetectedCategory,
} from "@/lib/food-categories";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import {
  pickBestAlternativeImage,
  resolveAlternativeImageUrlFresh,
  resolveProductImageUrl,
  getCuratedSeedImageUrl,
} from "@/lib/product-image-recovery";
import { prefetchProductImage } from "@/lib/off-image";
import {
  isOpenFoodFactsRateLimited,
  lookupProduct,
  searchOFFByCategory,
  searchOFFByTerm,
  type ProductInfo,
} from "@/lib/product-lookup";
import { computeScores, type ComputedScores } from "@/lib/scoring-engine";
import { readSharedSwapSearch, swapSearchKey } from "@/lib/swap-search-cache";
import type { ScanResult } from "@/types/scan";

const MAX_ALTERNATIVES = 6;
const CURATED_LOOKUP_TIMEOUT_MS = 3_000;
const OFF_PAGE_SIZE = 24;
const OFF_SEARCH_OPTIONS = {
  host: "us" as const,
  usOnly: true,
  preferEnglish: true,
  preferCgi: true,
};

const ALT_DEBUG = process.env.NODE_ENV !== "production";

export type AlternativesFunnelStats = {
  curatedCount: number;
  offCount: number;
  mergedCount: number;
  gatedCount: number;
  eligibleCount: number;
  greenCount: number;
  amberCount: number;
  gateRejections: Record<string, number>;
  eligibilityRejections: Record<string, number>;
};

function emptyFunnelStats(): AlternativesFunnelStats {
  return {
    curatedCount: 0,
    offCount: 0,
    mergedCount: 0,
    gatedCount: 0,
    eligibleCount: 0,
    greenCount: 0,
    amberCount: 0,
    gateRejections: {},
    eligibilityRejections: {},
  };
}

function bumpRejection(bucket: Record<string, number>, key: string): void {
  bucket[key] = (bucket[key] ?? 0) + 1;
}

function altDiag(event: string, payload?: Record<string, unknown>): void {
  if (!ALT_DEBUG) return;
  console.log("[alternatives]", event, payload ?? "");
}

export interface AlternativeProduct {
  product: ProductInfo;
  scores: ComputedScores;
  whyBetter?: string;
  mode?: "better" | "peer" | "best_available";
}

export type StoredAlternative = {
  product: ProductInfo;
  scores: ComputedScores;
  whyBetter: string | null;
  mode?: "better" | "peer" | "best_available";
};

export function serializeAlternativesForStorage(
  alternatives: AlternativeProduct[],
): StoredAlternative[] {
  return alternatives.map((alt) => ({
    product: alt.product,
    scores: alt.scores,
    whyBetter: alt.whyBetter ?? null,
    mode: alt.mode,
  }));
}

/** Resolve and normalize images for alternatives after load or before display. */
export async function enrichAlternativeProductsWithImages(
  alternatives: AlternativeProduct[],
  excludeBarcode?: string,
): Promise<AlternativeProduct[]> {
  if (alternatives.length === 0) return [];

  const enriched = await Promise.all(
    alternatives.map(async (alt) => {
      const existing = pickBestAlternativeImage(
        alt.product.imageUrl,
        getCuratedSeedImageUrl(alt.product.barcode),
      );
      const resolved = await resolveProductImageUrl({
        barcode: alt.product.barcode,
        name: alt.product.name,
        brand: alt.product.brand ?? "",
        existingUrl: existing,
        excludeBarcode,
      });
      const imageUrl = pickBestAlternativeImage(resolved, existing);
      if (!imageUrl) return null;
      if (imageUrl === alt.product.imageUrl) return alt;
      return {
        ...alt,
        product: { ...alt.product, imageUrl },
      };
    }),
  );

  const kept = enriched.filter((alt): alt is AlternativeProduct => {
    if (!alt) return false;
    return !!pickBestAlternativeImage(
      alt.product.imageUrl,
      getCuratedSeedImageUrl(alt.product.barcode),
    );
  });
  for (const alt of kept) {
    if (alt.product.imageUrl) prefetchProductImage(alt.product.imageUrl);
  }

  return kept;
}

/**
 * Selection must judge a candidate by the score its card and scan page will
 * show: the canonical record when one exists (baked seeds, cached lookups).
 * Candidate objects carry a category hint for leaf gating, which shifts the
 * score — Pea Crisps 41 here vs 72 on the page — and wrongly rejected picks.
 */
function scoreCandidate(product: ProductInfo, profile: OnboardingProfile | null): ComputedScores {
  const canonical = getCachedCanonicalProduct(product.barcode);
  return canonical
    ? scoreCanonicalProduct(canonical, profile)
    : computeScores(normalizeProductForScoring(product), profile);
}

function dedupeCandidates(products: ProductInfo[]): ProductInfo[] {
  const seenBarcode = new Set<string>();
  const seenKey = new Set<string>();
  const out: ProductInfo[] = [];
  for (const p of products) {
    const barcode = String(p.barcode || "").replace(/\D/g, "");
    if (barcode && seenBarcode.has(barcode)) continue;
    if (barcode) seenBarcode.add(barcode);
    const key = `${(p.name || "").toLowerCase()}|${(p.brand || "").toLowerCase()}`;
    if (seenKey.has(key)) continue;
    seenKey.add(key);
    out.push(p);
  }
  return out;
}

function scoreCompleteness(p: ProductInfo): number {
  let n = 0;
  const nut = p.nutrition ?? {};
  if (nut.calories != null) n++;
  if (nut.sodium_mg != null) n++;
  if (nut.sugar_g != null) n++;
  if (nut.fiber_g != null) n++;
  if (p.ingredients?.trim()) n += 2;
  if (p.imageUrl) n++;
  return n;
}

function isExcludedCandidate(product: ProductInfo, excludeBarcode?: string): boolean {
  if (!excludeBarcode) return false;
  const a = canonicalBarcodeKey(product.barcode);
  const b = canonicalBarcodeKey(excludeBarcode);
  return !!a && !!b && a === b;
}

/** OFF categories hint for curated seed fallbacks (leaf match in quality gates). */
function leafCategoriesHint(leafKey: string): string {
  return getLeafOffCategoryHint(leafKey);
}

function curatedCategoryHintForSeed(seedName: string, leafKey: string): string | undefined {
  const detected = detectProductCategoryFromName(seedName);
  if (detected) {
    const seedLeaf = getCuratedPoolKey(detected.categoryKey);
    if (seedLeaf === leafKey) return leafCategoriesHint(leafKey);
  }
  return leafCategoriesHint(leafKey);
}

function hasNutritionData(nutrition: ProductInfo["nutrition"] | undefined): boolean {
  if (!nutrition) return false;
  return Object.values(nutrition).some((v) => v != null);
}

const seedLookups = new Map<string, Promise<ProductInfo | null>>();

/**
 * A hand-picked swap that has no nutrition saved with it. Asked for once per session,
 * even when Open Food Facts doesn't have it: the same few come up in many searches,
 * and each miss costs several calls from this phone's allowance.
 */
function lookupSeed(barcode: string): Promise<ProductInfo | null> {
  const known = getCachedCanonicalProduct(barcode);
  if (known) return Promise.resolve(known);
  const running = seedLookups.get(barcode);
  if (running) return running;
  const lookup = lookupProduct(barcode).catch(() => null);
  seedLookups.set(barcode, lookup);
  void lookup.then((found) => {
    // Refused rather than missing: worth asking again later.
    if (!found && isOpenFoodFactsRateLimited()) seedLookups.delete(barcode);
  });
  return lookup;
}

async function loadCuratedCandidates(
  leafKey: string,
  archetypeId: AlternativeArchetypeId,
  excludeBarcode?: string,
): Promise<ProductInfo[]> {
  const seeds = getCuratedAlternativesForArchetype(leafKey, archetypeId);
  const lookups = await Promise.all(
    seeds.map(async (seed) => {
      const categoryHint = curatedCategoryHintForSeed(seed.name, leafKey);

      // Seeds with baked-in nutrition data skip the live OFF lookup entirely —
      // rate limits made scores flip between scans, and images are recovered
      // lazily by AlternativeRow if not present.
      if (hasNutritionData(seed.nutrition)) {
        return {
          name: seed.name,
          brand: seed.brand,
          barcode: seed.barcode,
          imageUrl: pickBestAlternativeImage(seed.imageUrl),
          categories: categoryHint,
          nutrition: { ...seed.nutrition },
          ingredients: seed.ingredients,
          source: "openfoodfacts" as const,
          ...bakedScoringFields(seed.barcode),
        } satisfies ProductInfo;
      }

      try {
        const looked = await Promise.race([
          lookupSeed(seed.barcode),
          new Promise<null>((r) => setTimeout(() => r(null), CURATED_LOOKUP_TIMEOUT_MS)),
        ]);
        if (looked) {
          return {
            ...looked,
            name: looked.name || seed.name,
            brand: looked.brand || seed.brand,
            categories: looked.categories || categoryHint,
            nutrition: hasNutritionData(looked.nutrition)
              ? looked.nutrition
              : { ...(seed.nutrition ?? {}) },
            ingredients: looked.ingredients || seed.ingredients,
            imageUrl: pickBestAlternativeImage(seed.imageUrl, looked.imageUrl),
          } satisfies ProductInfo;
        }
        return {
          name: seed.name,
          brand: seed.brand,
          barcode: seed.barcode,
          imageUrl: pickBestAlternativeImage(seed.imageUrl),
          categories: categoryHint,
          nutrition: { ...(seed.nutrition ?? {}) },
          ingredients: seed.ingredients,
          source: "openfoodfacts" as const,
        } satisfies ProductInfo;
      } catch {
        return null;
      }
    }),
  );
  const valid: ProductInfo[] = [];
  for (const p of lookups) {
    if (p && !isExcludedCandidate(p, excludeBarcode)) valid.push(p);
  }
  return dedupeCandidates(valid);
}

/** Open Food Facts search is slow (2–4 s a call) and often refuses; stop waiting after this. */
const OFF_BUDGET_MS = 3_500;
/** If the main searches haven't produced anything by now, start the backup terms alongside. */
const OFF_FALLBACK_AFTER_MS = 1_500;

function within<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([promise, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
}

async function loadOffCandidates(
  detected: DetectedCategory,
  archetypeId: AlternativeArchetypeId,
  excludeBarcode?: string,
): Promise<ProductInfo[]> {
  const started = Date.now();
  const primaryTerms = getArchetypeOffSearchTerms(archetypeId).slice(0, 3);
  const fallbackTerms = [
    ...detected.offCategoryTags.slice(0, 1),
    ...detected.searchTerms.slice(0, 2),
    ...detected.fallbackTerms.slice(0, 1),
  ];

  const primary = loadOffCandidatesForTerms(detected, archetypeId, excludeBarcode, primaryTerms);
  if (fallbackTerms.length === 0) return within(primary, OFF_BUDGET_MS, []);

  // Wait a little for the main terms; if they're empty or slow, run the backup terms
  // at the same time instead of one round after the other.
  const early = await within(primary, OFF_FALLBACK_AFTER_MS, null);
  if (early && early.length > 0) return early;

  altDiag("off fallback search", { archetype: archetypeId, terms: fallbackTerms, early: early ? "empty" : "slow" });
  const left = Math.max(500, OFF_BUDGET_MS - (Date.now() - started));
  const fallback = loadOffCandidatesForTerms(detected, archetypeId, excludeBarcode, fallbackTerms);
  if (early) return within(fallback, left, []);
  const [a, b] = await Promise.all([within(primary, left, []), within(fallback, left, [])]);
  return dedupeCandidates([...a, ...b]);
}

/**
 * OFF search results kept for the session, so scanning several products of the same
 * kind (a shopping trip) searches once. Keyed by term; the scanned product is removed later.
 */
const OFF_TERM_CACHE_MS = 30 * 60_000;
const offTermCache = new Map<string, { at: number; promise: Promise<ProductInfo[]> }>();
/** How long to wait for the shared results before searching live. */
const SHARED_SEARCH_WAIT_MS = 1_200;

/**
 * One swap search: the shared results other users' searches left on our server
 * (lib/swap-search-cache.ts), else a live OFF search.
 */
function cachedOffSearch(key: string, live: () => Promise<ProductInfo[]>): Promise<ProductInfo[]> {
  const hit = offTermCache.get(key);
  if (hit && Date.now() - hit.at < OFF_TERM_CACHE_MS) return hit.promise;
  const started = Date.now();
  const promise = within(readSharedSwapSearch(key), SHARED_SEARCH_WAIT_MS, null)
    .then((shared) => {
      altDiag("shared search", { key, hit: shared !== null, count: shared?.length ?? 0, ms: Date.now() - started });
      return shared ?? live();
    })
    .then((rows) => {
      // Don't keep an empty answer (usually a refusal); try again next time.
      if (rows.length === 0) offTermCache.delete(key);
      return rows;
    });
  offTermCache.set(key, { at: Date.now(), promise });
  return promise;
}

function offSearch(kind: "term" | "cat", value: string): Promise<ProductInfo[]> {
  return cachedOffSearch(swapSearchKey(kind, value), () =>
    kind === "cat"
      ? searchOFFByCategory(value, OFF_PAGE_SIZE, undefined, OFF_SEARCH_OPTIONS)
      : searchOFFByTerm(value, OFF_PAGE_SIZE, undefined, OFF_SEARCH_OPTIONS),
  );
}

async function loadOffCandidatesForTerms(
  detected: DetectedCategory,
  archetypeId: AlternativeArchetypeId,
  excludeBarcode: string | undefined,
  terms: string[],
): Promise<ProductInfo[]> {
  const searches: Promise<ProductInfo[]>[] = [];

  for (const term of terms) {
    searches.push(offSearch(term.includes("-") && !term.includes(" ") ? "cat" : "term", term));
  }

  if (searches.length === 0) {
    if (getArchetypeOffSearchTerms(archetypeId).length === 0) {
      for (const tag of detected.offCategoryTags.slice(0, 1)) searches.push(offSearch("cat", tag));
      for (const term of detected.searchTerms.slice(0, 2)) searches.push(offSearch("term", term));
    }
  }

  if (searches.length === 0) return [];
  const results = await Promise.all(searches);
  return dedupeCandidates(results.flat()).filter((p) => !isExcludedCandidate(p, excludeBarcode));
}

function buildCurrentComparison(
  scanResult: ScanResult,
  barcodeProduct: ProductInfo | null,
  leafKey: string,
  archetype: AlternativeArchetypeId,
): AlternativeComparison {
  const scanNut = scanResult.nutrition ?? {};
  const lookupNut = barcodeProduct?.nutrition ?? {};
  const rawGut = scanResult.gut_score ?? 0;
  return {
    gut_score: normalizeComparisonGutScore(rawGut, archetype),
    archetype,
    nutrition: {
      calories: scanNut.calories ?? lookupNut.calories,
      sugar_g: scanNut.sugar_g ?? lookupNut.sugar_g,
      sodium_mg: scanNut.sodium_mg ?? lookupNut.sodium_mg,
      fiber_g: scanNut.fiber_g ?? lookupNut.fiber_g,
      protein_g: scanNut.protein_g ?? lookupNut.protein_g,
      saturated_fat_g: scanNut.saturated_fat_g ?? lookupNut.saturated_fat_g,
    },
    ingredients:
      scanResult.ingredients?.join(", ") ||
      barcodeProduct?.ingredients ||
      "",
  };
}

type ScoredCandidate = {
  product: ProductInfo;
  scores: ComputedScores;
  archetype: AlternativeArchetypeId;
  completeness: number;
  fame: number;
  rank: number;
  sameTier: boolean;
};

async function collectAndScoreCandidates(
  merged: ProductInfo[],
  detectedCategory: DetectedCategory,
  currentComparison: AlternativeComparison,
  currentArchetype: AlternativeArchetypeId,
  leafKey: string,
  profile: OnboardingProfile | null,
  excludeBarcode?: string,
  funnel?: AlternativesFunnelStats,
): Promise<ScoredCandidate[]> {
  const gated: ProductInfo[] = [];
  await Promise.all(
    merged.map(async (candidate) => {
      const gateReason = getAlternativeGateRejectionReason(candidate, detectedCategory);
      if (gateReason) {
        if (funnel) bumpRejection(funnel.gateRejections, gateReason);
        return;
      }
      const passed = await passesAlternativeQualityGates(
        candidate,
        detectedCategory,
        excludeBarcode,
      );
      if (!passed) {
        if (funnel) bumpRejection(funnel.gateRejections, "missing_image");
        return;
      }
      gated.push(passed);
    }),
  );
  if (funnel) funnel.gatedCount += gated.length;

  const scored: ScoredCandidate[] = [];
  for (const product of gated) {
    const candidateArchetype = detectArchetypeFromProduct(leafKey, product);
    const scores = scoreCandidate(product, profile);
    if (
      !isEligibleAlternative(
        currentComparison,
        product,
        scores,
        candidateArchetype,
      )
    ) {
      if (funnel) {
        const currentGut = Math.round(currentComparison.gut_score ?? 0);
        const candidateGut = Math.round(scores.gut_score ?? 0);
        const delta = candidateGut - currentGut;
        if (delta < MIN_GUT_DELTA) {
          bumpRejection(funnel.eligibilityRejections, "below_min_delta");
        } else {
          bumpRejection(funnel.eligibilityRejections, "tier_or_nutrition");
        }
      }
      continue;
    }
    scored.push({
      product,
      scores,
      archetype: candidateArchetype,
      completeness: scoreCompleteness(product),
      fame: scoreProductFame(product.name, product.brand),
      rank: alternativeRankScore(
        currentComparison,
        product,
        scores,
        candidateArchetype,
      ),
      sameTier: candidateArchetype === currentArchetype,
    });
  }
  if (funnel) funnel.eligibleCount += scored.length;
  return scored;
}

async function collectPeerCandidates(
  merged: ProductInfo[],
  detectedCategory: DetectedCategory,
  currentComparison: AlternativeComparison,
  currentArchetype: AlternativeArchetypeId,
  leafKey: string,
  profile: OnboardingProfile | null,
  excludeBarcode?: string,
  funnel?: AlternativesFunnelStats,
): Promise<ScoredCandidate[]> {
  const gated: ProductInfo[] = [];
  await Promise.all(
    merged.map(async (candidate) => {
      const gateReason = getAlternativeGateRejectionReason(candidate, detectedCategory);
      if (gateReason) {
        if (funnel) bumpRejection(funnel.gateRejections, gateReason);
        return;
      }
      const passed = await passesAlternativeQualityGates(
        candidate,
        detectedCategory,
        excludeBarcode,
      );
      if (!passed) {
        if (funnel) bumpRejection(funnel.gateRejections, "missing_image");
        return;
      }
      gated.push(passed);
    }),
  );

  const scored: ScoredCandidate[] = [];
  for (const product of gated) {
    const candidateArchetype = detectArchetypeFromProduct(leafKey, product);
    const scores = scoreCandidate(product, profile);
    if (
      !isPeerEligibleAlternative(
        currentComparison,
        product,
        scores,
        candidateArchetype,
      )
    ) {
      if (funnel) bumpRejection(funnel.eligibilityRejections, "peer_ineligible");
      continue;
    }
    scored.push({
      product,
      scores,
      archetype: candidateArchetype,
      completeness: scoreCompleteness(product),
      fame: scoreProductFame(product.name, product.brand),
      rank: alternativeRankScore(
        currentComparison,
        product,
        scores,
        candidateArchetype,
      ),
      sameTier: candidateArchetype === currentArchetype,
    });
  }
  if (funnel) funnel.eligibleCount += scored.length;
  return scored;
}

async function collectBestAvailableCandidates(
  merged: ProductInfo[],
  detectedCategory: DetectedCategory,
  currentComparison: AlternativeComparison,
  currentArchetype: AlternativeArchetypeId,
  leafKey: string,
  profile: OnboardingProfile | null,
  excludeBarcode?: string,
  funnel?: AlternativesFunnelStats,
): Promise<ScoredCandidate[]> {
  const gated: ProductInfo[] = [];
  await Promise.all(
    merged.map(async (candidate) => {
      const gateReason = getAlternativeGateRejectionReason(candidate, detectedCategory);
      if (gateReason) {
        if (funnel) bumpRejection(funnel.gateRejections, gateReason);
        return;
      }
      const passed = await passesAlternativeQualityGates(
        candidate,
        detectedCategory,
        excludeBarcode,
      );
      if (!passed) {
        if (funnel) bumpRejection(funnel.gateRejections, "missing_image");
        return;
      }
      gated.push(passed);
    }),
  );

  const scored: ScoredCandidate[] = [];
  for (const product of gated) {
    const candidateArchetype = detectArchetypeFromProduct(leafKey, product);
    const scores = scoreCandidate(product, profile);
    if (
      !isBestAvailableEligibleAlternative(
        currentComparison,
        product,
        scores,
        candidateArchetype,
      )
    ) {
      if (funnel) bumpRejection(funnel.eligibilityRejections, "best_available_ineligible");
      continue;
    }
    scored.push({
      product,
      scores,
      archetype: candidateArchetype,
      completeness: scoreCompleteness(product),
      fame: scoreProductFame(product.name, product.brand),
      rank: alternativeRankScore(
        currentComparison,
        product,
        scores,
        candidateArchetype,
      ),
      sameTier: candidateArchetype === currentArchetype,
    });
  }
  if (funnel) funnel.eligibleCount += scored.length;
  return scored;
}

/** Time budget for fetching an alternative's full record before using the one in hand. */
const CANONICAL_LOOKUP_TIMEOUT_MS = 4_000;

async function finalizeAlternativeResults(
  entries: ScoredCandidate[],
  currentComparison: AlternativeComparison,
  scanResult: ScanResult,
  maxCount: number,
  excludeBarcode: string | undefined,
  mode: "better" | "peer" | "best_available",
  startTime: number,
  profile: OnboardingProfile | null,
): Promise<AlternativeProduct[]> {
  const currentGut = Math.round(currentComparison.gut_score ?? 0);
  const ranked =
    mode === "peer"
      ? selectPeerAlternatives(entries, entries.length, currentGut)
      : mode === "best_available"
        ? selectBestAvailableAlternatives(entries, entries.length, currentGut)
        : selectTopAlternatives(entries, entries.length, currentGut);
  // Cap each brand before cutting to maxCount, so five Simple Mills cookies
  // don't fill the list and then shrink to two at display time.
  const perBrand = new Map<string, number>();
  const seenWords = new Set<string>();
  const top = ranked
    .filter((entry) => {
      const wordKey = productWordKey(entry.product.name, entry.product.brand);
      if (seenWords.has(wordKey)) return false;
      seenWords.add(wordKey);
      const key = brandFamilyKey(entry.product.brand);
      if (!key) return true;
      const n = perBrand.get(key) ?? 0;
      if (n >= MAX_ALTERNATIVES_PER_BRAND) return false;
      perBrand.set(key, n + 1);
      return true;
    })
    .slice(0, maxCount);

  // Re-score each selected alternative through the EXACT resolution the scan
  // result page runs when the card is tapped. The card push sends
  // {barcode, name, brand} route params, and analyzeScan resolves them via
  // lookupProductForCuratedIdentity (identity name/brand win, name-search
  // fallbacks, nutrition merging) — plain lookupProduct is NOT equivalent.
  // Candidates also come from OFF *search* hits / curated seeds with sparse
  // data (search omits nutriments entirely), so scoring without this refetch
  // drifts by several points.
  const rescored = await Promise.all(
    top.map(async (entry) => {
      const barcode = entry.product.barcode?.trim();
      if (!barcode) return entry;
      const identity = entry.product.name?.trim()
        ? { barcode, name: entry.product.name, brand: entry.product.brand ?? "" }
        : getCuratedIdentityForBarcode(barcode);
      // One record per product, shared with the scan result page:
      //  1. the cached canonical record, or this candidate if it's complete;
      //  2. else a quick lookup of the full record;
      //  3. else commit the record we already hold (if it has real data), so
      //     the page shows exactly the score this card shows. Network trouble
      //     (OFF throttles hard) must not wipe out alternatives.
      // Records with no data at all are dropped — that's how a card once
      // said 55 while the page said 74.
      await hydrateCanonicalProducts();
      let full = adoptCanonicalProduct(entry.product);
      if (!full) {
        const fetched = await resolveCanonicalProduct(barcode, identity, {
          timeoutMs: CANONICAL_LOOKUP_TIMEOUT_MS,
        }).catch(() => null);
        if (isDataBackedProduct(fetched)) full = fetched;
      }
      if (!full) full = adoptCanonicalProduct(entry.product, { minimum: "data" });
      if (!full) {
        altDiag("rescore dropped", { barcode, name: entry.product.name, reason: "no data" });
        return null;
      }
      if (!fitsProfile(full, profile)) return null;
      const product = {
        ...full,
        imageUrl: pickBestAlternativeImage(entry.product.imageUrl, full.imageUrl),
        // The display filter re-checks the leaf against these categories.
        // Hand-curated seeds for this archetype keep the category they were
        // selected under (e.g. yerba mate as an energy-drink pick); everything
        // else uses the record's own categories, so legacy group mixes
        // (tortillas under bread, mustard under ketchup) are still dropped.
        categories: isDirectSeedForArchetype(entry.archetype, barcode)
          ? (entry.product.categories ?? full.categories)
          : full.categories,
      };
      return {
        ...entry,
        product,
        // Score the canonical record itself — exactly what the scan page scores.
        scores: scoreCanonicalProduct(full, profile),
      };
    }),
  ).then((entries) => entries.filter((e): e is ScoredCandidate => e !== null));

  // Resolve images synchronously using the curated seed cache and the product's
  // existing URL — AlternativeRow handles lazy network recovery for anything missing.
  const final = rescored.map((entry) => {
    const seedImage = getCuratedSeedImageUrl(entry.product.barcode);
    return {
      ...entry,
      product: {
        ...entry.product,
        imageUrl: pickBestAlternativeImage(seedImage, entry.product.imageUrl),
      },
    };
  });
  if (final.length === 0) return [];

  const current = {
    nutrition: currentComparison.nutrition,
    gut_score: currentComparison.gut_score,
    ingredients: currentComparison.ingredients,
    archetype: currentComparison.archetype,
  };

  altDiag("complete", { count: final.length, mode, ms: Date.now() - startTime });

  const ctx = resolveAlternativesScanContext(scanResult);
  const mapped: AlternativeProduct[] = final.map(({ product, scores }) => ({
    product,
    scores,
    mode,
    whyBetter:
      mode === "peer"
        ? "Another top pick in this category"
        : mode === "best_available"
          ? buildWhyBetter(current, { product, scores }) ||
            "Top pick in this category"
          : buildWhyBetter(current, { product, scores }),
  }));

  if (!ctx || mode === "peer" || mode === "best_available") return mapped;

  const comparison = buildAlternativeComparisonFromScan(scanResult, ctx);
  const comparisonGut = Math.round(comparison.gut_score ?? 0);
  return mapped.filter((alt) => {
    const altGut = Math.round(alt.scores.gut_score ?? 0);
    if (altGut - comparisonGut < MIN_GUT_DELTA) return false;
    const candidateArchetype = detectArchetypeFromProduct(ctx.leafKey, alt.product);
    return isEligibleAlternative(comparison, alt.product, alt.scores, candidateArchetype);
  });
}

async function loadCandidatesForArchetypes(
  leafKey: string,
  detected: DetectedCategory,
  archetypes: AlternativeArchetypeId[],
  excludeBarcode?: string,
  funnel?: AlternativesFunnelStats,
): Promise<ProductInfo[]> {
  let curatedTotal = 0;
  let offTotal = 0;
  const batches = await Promise.all(
    archetypes.map(async (archetypeId) => {
      const [curated, offHits] = await Promise.all([
        loadCuratedCandidates(leafKey, archetypeId, excludeBarcode),
        loadOffCandidates(detected, archetypeId, excludeBarcode),
      ]);
      curatedTotal += curated.length;
      offTotal += offHits.length;
      return [...curated, ...offHits];
    }),
  );
  if (funnel) {
    funnel.curatedCount += curatedTotal;
    funnel.offCount += offTotal;
  }
  return dedupeCandidates(batches.flat()).filter(
    (p) => !isExcludedCandidate(p, excludeBarcode),
  );
}

function alternativeIdentityKey(product: ProductInfo): string {
  const barcodeKey = canonicalBarcodeKey(product.barcode ?? "");
  if (barcodeKey) return barcodeKey;
  return `${(product.name || "").toLowerCase()}|${(product.brand || "").toLowerCase()}`;
}

/** Fill remaining slots with best-available picks when strict "+15 better" is short. */
async function topUpWithBestAvailable(
  betterResults: AlternativeProduct[],
  merged: ProductInfo[],
  detectedCategory: DetectedCategory,
  currentComparison: AlternativeComparison,
  currentArchetype: AlternativeArchetypeId,
  leafKey: string,
  profile: OnboardingProfile | null,
  scanResult: ScanResult,
  maxCount: number,
  excludeBarcode: string | undefined,
  funnel: AlternativesFunnelStats,
  startTime: number,
): Promise<AlternativeProduct[]> {
  const remaining = maxCount - betterResults.length;
  if (remaining <= 0) return betterResults;

  const taken = new Set(betterResults.map((alt) => alternativeIdentityKey(alt.product)));
  const bestScored = await collectBestAvailableCandidates(
    merged,
    detectedCategory,
    currentComparison,
    currentArchetype,
    leafKey,
    profile,
    excludeBarcode,
    funnel,
  );
  const fresh = bestScored.filter(
    (entry) => !taken.has(alternativeIdentityKey(entry.product)),
  );
  if (fresh.length === 0) return betterResults;

  const extras = await finalizeAlternativeResults(
    fresh,
    currentComparison,
    scanResult,
    remaining,
    excludeBarcode,
    "best_available",
    startTime,
    profile,
  );
  altDiag("top-up", {
    better: betterResults.length,
    extras: extras.length,
    ms: Date.now() - startTime,
  });
  return [...betterResults, ...extras.slice(0, remaining)];
}

/**
 * Instant alternatives from curated seeds only — no network calls, <20ms.
 * Suitable for rendering the card immediately while the full OFF search runs.
 */
export function getInstantCuratedAlternatives(
  scanResult: ScanResult,
  profile: OnboardingProfile | null,
  maxCount = MAX_ALTERNATIVES,
): AlternativeProduct[] {
  const productName = (scanResult.product_name || scanResult.food_name || "").trim();
  const barcode = scanResult.barcode?.trim();
  const excludeBarcode = barcode || undefined;
  const ingredients = scanResult.ingredients?.join(", ") || "";

  // The same record the full search goes by, so both see the same kind of product. The name
  // alone took a Quaker granola bar for oatmeal, and those swaps vanished a second later.
  const record = barcode ? getCachedCanonicalProduct(barcode) : null;
  const brand = scanResult.manufacturer || record?.brand;

  const categoryLabel = [productName || record?.name || "", brand || ""]
    .filter(Boolean)
    .join(" ")
    .trim();

  const detectedCategory =
    detectProductCategory(categoryLabel, record?.ingredients || ingredients, record?.categories || "", brand) ??
    (record
      ? detectProductCategory(categoryLabel, ingredients, "", brand)
      : productName
        ? detectProductCategory(productName, "", "", brand)
        : null);

  if (!detectedCategory) return [];

  const leafKey = getCuratedPoolKey(detectedCategory.categoryKey);
  const currentArchetype = detectArchetypeFromProduct(leafKey, {
    name: productName || record?.name || "",
    brand: brand || "",
    barcode: barcode || "",
    ingredients: record?.ingredients || ingredients,
    categories: record?.categories,
    nutrition: scanResult.nutrition ?? record?.nutrition,
    source: record?.source ?? ("openfoodfacts" as const),
  });

  const crossArchetypes = getRelatedArchetypesForLeaf(leafKey, currentArchetype);
  const archetypes = [currentArchetype, ...crossArchetypes];
  const currentComparison = buildCurrentComparison(scanResult, null, leafKey, currentArchetype);
  const currentGut = Math.round(currentComparison.gut_score ?? 0);

  // Collect all curated seeds that have enough data to score
  const seen = new Set<string>();
  const candidates: ProductInfo[] = [];
  for (const archetypeId of archetypes) {
    for (const seed of getCuratedAlternativesForArchetype(leafKey, archetypeId)) {
      if (!hasNutritionData(seed.nutrition)) continue;
      const key = canonicalBarcodeKey(seed.barcode) || seed.name.toLowerCase();
      if (seen.has(key)) continue;
      if (excludeBarcode && canonicalBarcodeKey(seed.barcode) === canonicalBarcodeKey(excludeBarcode)) continue;
      seen.add(key);
      candidates.push({
        name: seed.name,
        brand: seed.brand,
        barcode: seed.barcode,
        imageUrl: seed.imageUrl ?? undefined,
        categories: leafCategoriesHint(leafKey),
        nutrition: { ...seed.nutrition },
        ingredients: seed.ingredients,
        source: "openfoodfacts" as const,
        ...bakedScoringFields(seed.barcode),
      });
    }
  }

  if (candidates.length === 0) return [];

  // Score all candidates once; build two buckets (strict-better and best-available)
  const betterScored: ScoredCandidate[] = [];
  const bestAvailableScored: ScoredCandidate[] = [];
  for (const product of candidates) {
    if (!fitsProfile(getCachedCanonicalProduct(product.barcode) ?? product, profile)) continue;
    const arch = detectArchetypeFromProduct(leafKey, product);
    const scores = scoreCandidate(product, profile);
    const entry: ScoredCandidate = {
      product,
      scores,
      archetype: arch,
      completeness: scoreCompleteness(product),
      fame: scoreProductFame(product.name, product.brand),
      rank: alternativeRankScore(currentComparison, product, scores, arch),
      sameTier: arch === currentArchetype,
    };
    if (isEligibleAlternative(currentComparison, product, scores, arch)) {
      betterScored.push(entry);
    } else if (
      shouldUseAlternativesFallback(currentGut) &&
      isBestAvailableEligibleAlternative(currentComparison, product, scores, arch)
    ) {
      bestAvailableScored.push(entry);
    }
  }

  let top = selectTopAlternatives(betterScored, maxCount, currentGut);
  let mode: AlternativeProduct["mode"] = "better";

  // Top-up with best-available picks when strict "better" comes up short
  if (top.length < maxCount && bestAvailableScored.length > 0) {
    const takenKeys = new Set(top.map((e) => alternativeIdentityKey(e.product)));
    const fresh = bestAvailableScored.filter(
      (e) => !takenKeys.has(alternativeIdentityKey(e.product)),
    );
    const extras = selectBestAvailableAlternatives(fresh, maxCount - top.length, currentGut);
    top = [...top, ...extras];
    if (betterScored.length === 0 && top.length > 0) mode = "best_available";
  }

  if (top.length === 0) return [];

  const current = {
    nutrition: currentComparison.nutrition,
    gut_score: currentComparison.gut_score,
    ingredients: currentComparison.ingredients,
    archetype: currentComparison.archetype,
  };

  return top.map(({ product, scores }) => ({
    product: {
      ...product,
      imageUrl: pickBestAlternativeImage(getCuratedSeedImageUrl(product.barcode), product.imageUrl),
    },
    scores,
    mode,
    whyBetter:
      mode === "best_available"
        ? buildWhyBetter(current, { product, scores }) || "Top pick in this category"
        : buildWhyBetter(current, { product, scores }),
  }));
}

/**
 * Get up to 6 category-leader alternatives (+15 Gutsy minimum, tier-aware).
 */
export async function getAlternatives(
  scanResult: ScanResult,
  profile: OnboardingProfile | null,
  options?: { maxCount?: number },
): Promise<AlternativeProduct[]> {
  const startTime = Date.now();
  try {
    const maxCount = Math.min(options?.maxCount ?? MAX_ALTERNATIVES, MAX_ALTERNATIVES);
    const productName = (scanResult.product_name || scanResult.food_name || "").trim();
    const barcode = scanResult.barcode?.trim();
    const excludeBarcode = barcode || undefined;
    const ingredients = scanResult.ingredients?.join(", ") || "";

    altDiag("start", { productName, barcode: barcode ?? "none" });

    // The record its page was built from, when we have it: no second lookup.
    const barcodeProduct = barcode
      ? (getCachedCanonicalProduct(barcode) ??
        (await Promise.race([
          lookupProduct(barcode).catch(() => null),
          new Promise<null>((r) => setTimeout(() => r(null), 2_000)),
        ])))
      : null;

    const categoryLabel = [
      productName || barcodeProduct?.name || "",
      scanResult.manufacturer || barcodeProduct?.brand || "",
    ]
      .filter(Boolean)
      .join(" ")
      .trim();

    const detectedCategory =
      detectProductCategory(
        categoryLabel,
        barcodeProduct?.ingredients || ingredients,
        barcodeProduct?.categories || "",
        scanResult.manufacturer || barcodeProduct?.brand,
      ) ??
      (categoryLabel
        ? detectProductCategory(
            categoryLabel,
            ingredients,
            "",
            scanResult.manufacturer || barcodeProduct?.brand,
          )
        : null);

    if (!detectedCategory) {
      altDiag("no category detected", { ms: Date.now() - startTime });
      return [];
    }

    const leafKey = getCuratedPoolKey(detectedCategory.categoryKey);
    const currentArchetype = detectArchetypeFromProduct(leafKey, {
      name: productName || barcodeProduct?.name || "",
      brand: scanResult.manufacturer || barcodeProduct?.brand || "",
      barcode: barcode || barcodeProduct?.barcode || "",
      ingredients: barcodeProduct?.ingredients || ingredients,
      categories: barcodeProduct?.categories,
      nutrition: scanResult.nutrition ?? barcodeProduct?.nutrition,
      source: barcodeProduct?.source ?? "openfoodfacts",
    });

    altDiag("detected", { leafKey, archetype: currentArchetype, ms: Date.now() - startTime });

    const currentComparison = buildCurrentComparison(
      scanResult,
      barcodeProduct,
      leafKey,
      currentArchetype,
    );

    const funnel = emptyFunnelStats();

    const crossArchetypes = getRelatedArchetypesForLeaf(leafKey, currentArchetype);
    const archetypesToLoad = [currentArchetype, ...crossArchetypes];
    const loaded = await loadCandidatesForArchetypes(
      leafKey,
      detectedCategory,
      archetypesToLoad,
      excludeBarcode,
      funnel,
    );
    // Never suggest their allergen or something off their diet. A search hit without
    // ingredients is kept for now and checked once its full record is in.
    const merged = loaded.filter((candidate) => {
      const record = getCachedCanonicalProduct(candidate.barcode) ?? candidate;
      return !record.ingredients?.trim() || fitsProfile(record, profile);
    });
    funnel.mergedCount = merged.length;
    altDiag("candidates loaded", { archetypes: archetypesToLoad, count: merged.length });

    const scored = await collectAndScoreCandidates(
      merged,
      detectedCategory,
      currentComparison,
      currentArchetype,
      leafKey,
      profile,
      excludeBarcode,
      funnel,
    );

    funnel.greenCount = scored.filter((entry) => (entry.scores.gut_score ?? 0) >= 70).length;
    funnel.amberCount = scored.filter((entry) => {
      const gut = entry.scores.gut_score ?? 0;
      return gut >= 40 && gut < 70;
    }).length;

    altDiag("funnel", {
      ...funnel,
      currentGut: Math.round(currentComparison.gut_score ?? 0),
      ms: Date.now() - startTime,
    });
    altDiag("eligible", { count: scored.length, ms: Date.now() - startTime });

    const currentGut = Math.round(currentComparison.gut_score ?? 0);
    const useFallback = shouldUseAlternativesFallback(currentGut);

    if (scored.length > 0) {
      const betterResults = await finalizeAlternativeResults(
        scored,
        currentComparison,
        scanResult,
        maxCount,
        excludeBarcode,
        "better",
        startTime,
        profile,
      );
      if (betterResults.length >= maxCount || !useFallback) {
        return betterResults;
      }
      // Strict pass came up short — top up to maxCount with best-available
      // picks from the already-loaded candidate pool (greens rank first).
      const topUp = await topUpWithBestAvailable(
        betterResults,
        merged,
        detectedCategory,
        currentComparison,
        currentArchetype,
        leafKey,
        profile,
        scanResult,
        maxCount,
        excludeBarcode,
        funnel,
        startTime,
      );
      return topUp;
    }

    if (isTopTierArchetype(leafKey, currentArchetype) || useFallback) {
      altDiag("peer fallback", { leafKey, archetype: currentArchetype, currentGut });
      const peerScored = await collectPeerCandidates(
        merged,
        detectedCategory,
        currentComparison,
        currentArchetype,
        leafKey,
        profile,
        excludeBarcode,
        funnel,
      );
      altDiag("peer eligible", { count: peerScored.length, ms: Date.now() - startTime });
      if (peerScored.length > 0) {
        return finalizeAlternativeResults(
          peerScored,
          currentComparison,
          scanResult,
          maxCount,
          excludeBarcode,
          "peer",
          startTime,
          profile,
        );
      }
    }

    if (useFallback) {
      altDiag("best-available fallback", { leafKey, archetype: currentArchetype, currentGut });
      const bestScored = await collectBestAvailableCandidates(
        merged,
        detectedCategory,
        currentComparison,
        currentArchetype,
        leafKey,
        profile,
        excludeBarcode,
        funnel,
      );
      altDiag("best-available eligible", {
        count: bestScored.length,
        ms: Date.now() - startTime,
      });
      if (bestScored.length > 0) {
        return finalizeAlternativeResults(
          bestScored,
          currentComparison,
          scanResult,
          maxCount,
          excludeBarcode,
          "best_available",
          startTime,
          profile,
        );
      }
    }

    return [];
  } catch (e) {
    altDiag("error", {
      error: e instanceof Error ? e.message : String(e),
      ms: Date.now() - startTime,
    });
    return [];
  }
}
