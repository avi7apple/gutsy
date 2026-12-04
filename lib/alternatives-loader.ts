/**
 * Shared Better Alternatives loader for scan sheet and scan-result page.
 *
 * Speed (phase 1 of the swap speed-up, 2026-12-04):
 *   - The saved list for this product (lib/swap-cache-storage.ts) shows at once,
 *     re-scored from canonical records so it matches each swap's own page.
 *   - The search can start before the scan finishes (prefetchAlternativesForScan
 *     from the quick result); the full load reuses that work.
 *   - Rows that already have a photo show before the slow photo lookups for the rest.
 *   - If the fresh search comes back empty (rate limit, offline), the saved list stays.
 */

import { reconcileAlternativesFromCache } from "@/lib/canonical-alternatives";
import { hydrateCanonicalProducts } from "@/lib/canonical-product";
import {
  enrichAlternativeProductsWithImages,
  getAlternatives,
  getInstantCuratedAlternatives,
  serializeAlternativesForStorage,
  type AlternativeProduct,
  type StoredAlternative,
} from "@/lib/product-alternatives";
import {
  finalizeAlternativesForDisplay,
  filterAlternativeProductsForScan,
} from "@/lib/alternative-display-filter";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { getCuratedSeedImageUrl, pickBestAlternativeImage } from "@/lib/product-image-recovery";
import { isGoodOffImageUrl } from "@/lib/product-image-display";
import { getStoredSwaps, primeStoredSwaps, storeSwaps, swapCacheKey } from "@/lib/swap-cache-storage";
import { track } from "@/lib/analytics";
import type { ScanResult } from "@/types/scan";

/** Hard stop for the whole search; the OFF part has its own shorter budget. */
const ALTERNATIVES_TIMEOUT_MS = 8_000;
/** A started search is reused by the full load for this long. */
const INFLIGHT_REUSE_MS = 60_000;

type Inflight = { at: number; promise: Promise<AlternativeProduct[]> };
const inflight = new Map<string, Inflight>();

function inflightKey(scanResult: ScanResult, profile: OnboardingProfile | null): string | null {
  const barcode = scanResult.barcode?.trim();
  if (!barcode) return null;
  return swapCacheKey(barcode, profile);
}

function searchWithTimeout(
  scanResult: ScanResult,
  profile: OnboardingProfile | null,
  maxCount: number,
): Promise<AlternativeProduct[]> {
  return Promise.race([
    getAlternatives(scanResult, profile, { maxCount }).catch(() => [] as AlternativeProduct[]),
    new Promise<AlternativeProduct[]>((resolve) => {
      setTimeout(() => resolve([]), ALTERNATIVES_TIMEOUT_MS);
    }),
  ]);
}

/** The search for this scan: an already-started one when there is one, else a new one. */
function search(scanResult: ScanResult, profile: OnboardingProfile | null, maxCount: number): Promise<AlternativeProduct[]> {
  const key = inflightKey(scanResult, profile);
  if (key) {
    const running = inflight.get(key);
    if (running && Date.now() - running.at < INFLIGHT_REUSE_MS) return running.promise;
  }
  const promise = searchWithTimeout(scanResult, profile, maxCount);
  if (key) {
    inflight.set(key, { at: Date.now(), promise });
    void promise.finally(() => {
      // Keep a finished result briefly so the full load right after a prefetch reuses it.
      setTimeout(() => {
        if (inflight.get(key)?.promise === promise) inflight.delete(key);
      }, INFLIGHT_REUSE_MS);
    });
  }
  return promise;
}

/**
 * Start finding swaps as soon as the product is known (the scan's quick result),
 * while the rest of the scan finishes. Safe to call repeatedly.
 */
export function prefetchAlternativesForScan(scanResult: ScanResult, profile: OnboardingProfile | null): void {
  if (!scanResult.barcode?.trim()) return;
  void primeStoredSwaps();
  void search(scanResult, profile, 6);
}

function fromStored(stored: StoredAlternative[]): AlternativeProduct[] {
  return stored.map((s) => ({
    product: s.product,
    scores: s.scores,
    whyBetter: s.whyBetter ?? undefined,
    mode: s.mode,
  }));
}

function hasGoodPhoto(alt: AlternativeProduct): boolean {
  const url = pickBestAlternativeImage(alt.product.imageUrl, getCuratedSeedImageUrl(alt.product.barcode));
  return !!url && isGoodOffImageUrl(url);
}

/** What the first rows on screen came from. */
type FirstSource = "saved" | "instant" | "photos" | "search";

export async function loadAlternativesForScanResult(
  scanResult: ScanResult,
  profile: OnboardingProfile | null,
  options?: {
    maxCount?: number;
    /** Called with a list to show now, before the final one (saved list, instant picks, rows with photos). */
    onEarlyResults?: (alts: AlternativeProduct[]) => void;
  },
): Promise<AlternativeProduct[]> {
  const maxCount = Math.min(options?.maxCount ?? 6, 6);
  const key = inflightKey(scanResult, profile);
  // Start the search before anything else so it runs while the saved list is read.
  const searching = search(scanResult, profile, maxCount);
  // Time from when the search started (often the scan's quick result) to rows on screen.
  const startedAt = (key && inflight.get(key)?.at) || Date.now();
  const first: { ms?: number; source?: FirstSource } = {};
  const emit = options?.onEarlyResults
    ? (alts: AlternativeProduct[], source: FirstSource) => {
        if (first.source === undefined) Object.assign(first, { ms: Date.now() - startedAt, source });
        options.onEarlyResults!(alts);
      }
    : null;

  await Promise.all([hydrateCanonicalProducts(), primeStoredSwaps()]);

  // 1. The saved list for this product, re-scored from canonical records.
  const stored = key ? getStoredSwaps(key) : null;
  const saved = stored
    ? finalizeAlternativesForDisplay(
        scanResult,
        reconcileAlternativesFromCache(fromStored(stored), profile, scanResult),
        maxCount,
      )
    : [];

  if (emit) {
    if (saved.length > 0) {
      emit(saved, "saved");
    } else {
      // 2. Instant curated picks whose canonical record is already known (no network).
      const instant = finalizeAlternativesForDisplay(
        scanResult,
        reconcileAlternativesFromCache(
          getInstantCuratedAlternatives(scanResult, profile, maxCount),
          profile,
          scanResult,
        ),
        maxCount,
      );
      if (instant.length > 0) emit(instant, "instant");
    }
  }

  const alts = await searching;
  const filtered = filterAlternativeProductsForScan(scanResult, alts);

  // 3. Rows that already have a good photo show now; photo lookups for the rest follow.
  if (emit && saved.length === 0) {
    const withPhotos = finalizeAlternativesForDisplay(scanResult, filtered.filter(hasGoodPhoto), maxCount);
    if (withPhotos.length > 0) emit(withPhotos, "photos");
  }

  const enriched = await enrichAlternativeProductsWithImages(filtered, scanResult.barcode?.trim() || undefined);
  const final = finalizeAlternativesForDisplay(scanResult, enriched, maxCount);

  const shown = final.length === 0 && saved.length > 0 ? saved : final;
  if (key && final.length > 0) storeSwaps(key, serializeAlternativesForStorage(final));

  // One event per swap load on a scan page (not the trip suggestions, which pass no onEarlyResults).
  if (emit) {
    const done = Date.now() - startedAt;
    track("swaps_loaded", {
      first_ms: first.ms ?? (shown.length > 0 ? done : null),
      first_source: first.source ?? (shown.length > 0 ? "search" : null),
      final_ms: done,
      count: shown.length,
    });
  }
  return shown;
}
