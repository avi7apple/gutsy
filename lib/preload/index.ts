/**
 * Loads the products a page links to before they're tapped. Cards report themselves
 * with <PreloadProduct /> (components/preload); lib/preload/scheduler.ts decides the
 * order; the product page picks the result up from prepared-products / saved-scan.
 */
import {
  getCachedCanonicalProduct,
  hydrateCanonicalProducts,
  loadCanonicalThroughServer,
  subscribeCanonicalProducts,
} from "@/lib/canonical-product";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import {
  clearPreparedProducts,
  getPreparedSwaps,
  isProductPrepared,
  prepareProductPage,
  prepareSwaps,
  setPreloadProfile,
} from "@/lib/preload/prepared-products";
import { createPreloadScheduler, type PreloadTarget } from "@/lib/preload/scheduler";
import { prefetchProductImageForBarcode } from "@/lib/product-image-recovery";
import { isOpenFoodFactsRateLimited } from "@/lib/product-lookup";
import { checkProductRecall } from "@/lib/product-recalls";
import {
  forgetSavedScan,
  peekSavedScan,
  peekSavedScanSwaps,
  preloadSavedScans,
  preloadSavedScanSwaps,
} from "@/lib/saved-scan";
import { supabase } from "@/lib/supabase";

export type { PreloadTarget } from "@/lib/preload/scheduler";

let profile: OnboardingProfile | null = null;

const scheduler = createPreloadScheduler({
  hasRecord: (t) => getCachedCanonicalProduct(t.barcode) !== null,
  fetchRecords: (ts) => loadCanonicalThroughServer(ts.map((t) => t.barcode!)),
  fetchScans: (ts) => preloadSavedScans(ts.map((t) => t.scanId!)),
  prepare: (t) =>
    prepareProductPage(
      { scan_type: "barcode", barcode: t.barcode, ...(t.curated ? { curated_product: t.curated } : {}) },
      profile,
    ),
  isPrepared: (t) => (t.scanId ? peekSavedScan(t.scanId) !== null : isProductPrepared(t.barcode!)),
  warm: async (t) => {
    const product = getCachedCanonicalProduct(t.barcode);
    if (!product) return;
    prefetchProductImageForBarcode(t.barcode!, { name: product.name, brand: product.brand, imageUrl: product.imageUrl });
    await checkProductRecall({
      barcode: product.barcode,
      productName: product.name,
      brandName: product.brand || "",
      background: true,
    });
  },
  loadSwaps: (t) => (t.scanId ? preloadSavedScanSwaps(t.scanId, profile) : prepareSwaps(t.barcode!, profile)),
  hasSwaps: (t) => (t.scanId ? peekSavedScanSwaps(t.scanId, profile) : getPreparedSwaps(t.barcode!, profile)) !== null,
  isBlocked: isOpenFoodFactsRateLimited,
});

export const isPreloaded = (t: PreloadTarget): boolean => scheduler.isDone(t);

let request = 0;

/** The cards in view now, top first. Reads the user's answers fresh, so an edited diet counts. */
export async function preloadInView(onScreen: PreloadTarget[], justBelow: PreloadTarget[]): Promise<void> {
  const mine = ++request;
  const [answers] = await Promise.all([getOnboardingProfile().catch(() => null), hydrateCanonicalProducts()]);
  if (mine !== request) return;
  profile = answers;
  setPreloadProfile(answers);
  scheduler.setWanted(onScreen, justBelow);
}

// A batch's cached records come back in ~0.1 s, but the batch ends only when our server has
// fetched the ones it lacked (seconds). Records arrive in bursts, so look once per burst.
let arrivals: ReturnType<typeof setTimeout> | null = null;
subscribeCanonicalProducts(() => {
  arrivals ??= setTimeout(() => {
    arrivals = null;
    scheduler.recordArrived();
  }, 30);
});

// Another account must never see this one's pages.
supabase.auth.onAuthStateChange((event) => {
  if (event !== "SIGNED_OUT") return;
  request++;
  profile = null;
  scheduler.reset();
  clearPreparedProducts();
  forgetSavedScan();
});
