/**
 * Product pages built ahead of time. The product page asks here first: a finished
 * page opens at once, one still being built is joined instead of started again.
 *
 * Kept in memory for 30 minutes and only for the answers (diet, allergies, goal) it
 * was built with. Nothing here is saved to History: only opening a page does that.
 */
import { loadAlternativesForScanResult } from "@/lib/alternatives-loader";
import { analyzeScan } from "@/lib/analyze-scan";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import { resolveCanonicalProduct } from "@/lib/canonical-product";
import { prefetchProductImage } from "@/lib/off-image";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import type { AnalyzeScanRequest, ScanResult } from "@/types/scan";

const KEEP_MS = 30 * 60_000;
const MAX_PAGES = 80;

type Entry = {
  at: number;
  /** Set once the first card is known, before the text and recall check are in. */
  quick: ScanResult | null;
  final: ScanResult | null;
  promise: Promise<ScanResult>;
  background: boolean;
  onQuick: Set<(quick: ScanResult) => void>;
  swaps: AlternativeProduct[] | null;
};

const pages = new Map<string, Entry>();
let lastProfile: OnboardingProfile | null = null;

const barcodeKey = (barcode: string) => canonicalBarcodeKey(barcode) || barcode.trim();
const keyFor = (barcode: string, profile: OnboardingProfile | null) => `${barcodeKey(barcode)}|${JSON.stringify(profile)}`;

function get(barcode: string, profile: OnboardingProfile | null): Entry | null {
  const key = keyFor(barcode, profile);
  const entry = pages.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > KEEP_MS) {
    pages.delete(key);
    return null;
  }
  return entry;
}

export type PreparedPage = { result: ScanResult; swaps: AlternativeProduct[] | null; profile: OnboardingProfile | null };

/**
 * What can be shown for this product right now, or null: the finished page, or one
 * whose description or recall check is still on its way. Uses the last known answers.
 */
export function peekPreparedProduct(barcode: string): PreparedPage | null {
  const entry = get(barcode, lastProfile);
  const result = entry?.final ?? (entry?.quick?.analysis.productInsight ? entry.quick : null);
  return entry && result ? { result, swaps: entry.swaps, profile: lastProfile } : null;
}

export function getPreparedSwaps(barcode: string, profile: OnboardingProfile | null): AlternativeProduct[] | null {
  return get(barcode, profile)?.swaps ?? null;
}

export function isProductPrepared(barcode: string): boolean {
  return get(barcode, lastProfile)?.final != null;
}

export function setPreloadProfile(profile: OnboardingProfile | null): void {
  lastProfile = profile;
}

function build(request: AnalyzeScanRequest, profile: OnboardingProfile | null, background: boolean): Entry {
  const key = keyFor(request.barcode!, profile);
  const entry: Entry = {
    at: Date.now(),
    quick: null,
    final: null,
    background,
    onQuick: new Set(),
    swaps: null,
    promise: Promise.resolve(null as unknown as ScanResult),
  };
  const drop = () => {
    if (pages.get(key) === entry) pages.delete(key);
  };
  entry.promise = analyzeScan({ ...request, background }, profile, (quick) => {
    entry.quick = quick;
    entry.onQuick.forEach((fn) => fn(quick));
  }).then(
    (final) => {
      entry.final = final;
      entry.at = Date.now();
      // The FDA didn't answer: don't keep a page that can't say whether there's a recall.
      if (final.analysis.productInsight?.recallStatus === "unknown") drop();
      return final;
    },
    (error) => {
      drop();
      throw error;
    },
  );
  // Rejections are handled by whoever is waiting; a background build has nobody.
  entry.promise.catch(() => undefined);
  pages.delete(key);
  pages.set(key, entry);
  while (pages.size > MAX_PAGES) pages.delete(pages.keys().next().value as string);
  return entry;
}

/** For the product page: the prepared page, the one being built, or a new one. */
export async function openProductPage(
  request: AnalyzeScanRequest,
  profile: OnboardingProfile | null,
  onQuick: (quick: ScanResult) => void,
): Promise<ScanResult> {
  lastProfile = profile;
  const existing = get(request.barcode!, profile);
  if (existing?.final) return existing.final;
  if (existing) {
    // Someone is waiting now: move its lookup to the front of the queue.
    if (existing.background) {
      const pinned = request.curated_product ? { barcode: request.barcode!, ...request.curated_product } : null;
      void resolveCanonicalProduct(request.barcode!, pinned, { priority: true }).catch(() => undefined);
    }
    if (existing.quick) onQuick(existing.quick);
    existing.onQuick.add(onQuick);
    try {
      const final = await existing.promise;
      if (final.analysis.productInsight?.recallStatus !== "unknown") return final;
    } catch (error) {
      if (!existing.background) throw error;
    } finally {
      existing.onQuick.delete(onQuick);
    }
    // A background build gives up more easily: try once more, properly.
  }
  const entry = build(request, profile, false);
  entry.onQuick.add(onQuick);
  try {
    return await entry.promise;
  } finally {
    entry.onQuick.delete(onQuick);
  }
}

/** Build a page nobody has asked for yet. */
export async function prepareProductPage(request: AnalyzeScanRequest, profile: OnboardingProfile | null): Promise<void> {
  const entry = get(request.barcode!, profile) ?? build(request, profile, true);
  await entry.promise;
}

/** Find the swaps for a prepared page and load their photos. */
export async function prepareSwaps(barcode: string, profile: OnboardingProfile | null): Promise<void> {
  const entry = get(barcode, profile);
  if (!entry?.final || entry.swaps) return;
  const swaps = await loadAlternativesForScanResult(entry.final, profile, { maxCount: 6 });
  if (swaps.length === 0) return;
  entry.swaps = swaps;
  for (const s of swaps) prefetchProductImage(s.product.imageUrl);
}

export function clearPreparedProducts(): void {
  pages.clear();
  lastProfile = null;
}
