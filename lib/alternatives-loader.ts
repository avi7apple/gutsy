/**
 * Shared Better Alternatives loader for scan sheet and scan-result page.
 * Timeout, single retry on empty, and display filter applied consistently.
 */

import { reconcileAlternativesFromCache } from "@/lib/canonical-alternatives";
import { hydrateCanonicalProducts } from "@/lib/canonical-product";
import {
  enrichAlternativeProductsWithImages,
  getAlternatives,
  getInstantCuratedAlternatives,
  type AlternativeProduct,
} from "@/lib/product-alternatives";
import {
  finalizeAlternativesForDisplay,
  filterAlternativeProductsForScan,
} from "@/lib/alternative-display-filter";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { ScanResult } from "@/types/scan";

const ALTERNATIVES_TIMEOUT_MS = 20_000;
const RETRY_DELAY_MS = 500;

function hasAlternativesCategoryContext(scanResult: ScanResult): boolean {
  const name = (scanResult.product_name || scanResult.food_name || "").trim();
  return !!name || !!scanResult.barcode?.trim();
}

async function getAlternativesWithTimeout(
  scanResult: ScanResult,
  profile: OnboardingProfile | null,
  maxCount: number,
): Promise<AlternativeProduct[]> {
  return Promise.race([
    getAlternatives(scanResult, profile, { maxCount }),
    new Promise<AlternativeProduct[]>((resolve) => {
      setTimeout(() => resolve([]), ALTERNATIVES_TIMEOUT_MS);
    }),
  ]);
}

async function getAlternativesWithRetry(
  scanResult: ScanResult,
  profile: OnboardingProfile | null,
  maxCount: number,
): Promise<AlternativeProduct[]> {
  const first = await getAlternativesWithTimeout(scanResult, profile, maxCount);
  if (first.length > 0 || !hasAlternativesCategoryContext(scanResult)) {
    return first;
  }

  await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  return getAlternativesWithTimeout(scanResult, profile, maxCount);
}

export async function loadAlternativesForScanResult(
  scanResult: ScanResult,
  profile: OnboardingProfile | null,
  options?: {
    maxCount?: number;
    /** Called as soon as candidates are scored, before the full OFF search completes. */
    onEarlyResults?: (alts: AlternativeProduct[]) => void;
  },
): Promise<AlternativeProduct[]> {
  const maxCount = Math.min(options?.maxCount ?? 6, 6);

  // Emit instant curated results immediately — no network calls. Only ones
  // whose canonical product record is already known are shown, scored from
  // that record, so the card always matches the scan page when tapped.
  if (options?.onEarlyResults) {
    await hydrateCanonicalProducts();
    // Same display rules as the final list, so nothing flashes and then vanishes.
    const instant = finalizeAlternativesForDisplay(
      scanResult,
      reconcileAlternativesFromCache(
        getInstantCuratedAlternatives(scanResult, profile, maxCount),
        profile,
        scanResult,
      ),
      maxCount,
    );
    if (instant.length > 0) options.onEarlyResults(instant);
  }

  const alts = await getAlternativesWithRetry(scanResult, profile, maxCount);
  const filtered = filterAlternativeProductsForScan(scanResult, alts);

  const enriched = await enrichAlternativeProductsWithImages(
    filtered,
    scanResult.barcode?.trim() || undefined,
  );
  return finalizeAlternativesForDisplay(scanResult, enriched, maxCount);
}
