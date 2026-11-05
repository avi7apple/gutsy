import {
  adoptCanonicalProduct,
  isDataBackedProduct,
  resolveCanonicalProduct,
  scoreCanonicalProduct,
} from "@/lib/canonical-product";
import { isConfidentMatch } from "@/lib/haul/match";
import { flushProductCache, getCachedProduct, putCachedProduct } from "@/lib/haul/product-cache";
import type { HaulItem, RawHaulItem } from "@/lib/haul/types";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { isOpenFoodFactsRateLimited, searchProductByName, type ProductInfo } from "@/lib/product-lookup";

// Open Food Facts text search is rate-limited. Firing many lookups at once
// trips a 429, after which *every* lookup quietly returns nothing for ~25s —
// so keep concurrency low and wait out the cooldown instead of giving up.
const CONCURRENCY = 2;
const MAX_ATTEMPTS = 3;
const RATE_LIMIT_POLL_MS = 1_000;
const RATE_LIMIT_MAX_WAIT_MS = 40_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitOutRateLimit(): Promise<void> {
  const started = Date.now();
  while (isOpenFoodFactsRateLimited() && Date.now() - started < RATE_LIMIT_MAX_WAIT_MS) {
    await sleep(RATE_LIMIT_POLL_MS);
  }
}

async function searchWithRetry(name: string, brand: string | null): Promise<ProductInfo | null> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    await waitOutRateLimit();
    const product = await searchProductByName(name, brand);
    if (product) return product;
    // A null with no rate limit set means the database genuinely has no match.
    if (!isOpenFoodFactsRateLimited()) return null;
  }
  return null;
}

async function scoreOne(
  raw: RawHaulItem,
  index: number,
  profile: OnboardingProfile | null,
): Promise<HaulItem> {
  const base: HaulItem = {
    id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    name: raw.name,
    brand: raw.brand,
    kind: raw.kind,
    score: null,
    matchedName: null,
    barcode: null,
  };
  // Loose produce has no barcode or label to look up; don't invent a score.
  if (raw.kind === "fresh") return base;

  try {
    const cached = await getCachedProduct(raw.name, raw.brand);
    const match = cached ?? (await searchWithRetry(raw.name, raw.brand));
    if (!match || !isConfidentMatch(raw, match)) return base;
    if (!cached) await putCachedProduct(raw.name, raw.brand, match);

    // The search hit only identifies the product. Score the canonical record
    // for its barcode — the one the scan result page uses — so a haul never
    // shows a different number than scanning the same item would.
    let canonical = match.barcode ? adoptCanonicalProduct(match) : null;
    if (!canonical && match.barcode) {
      const fetched = await resolveCanonicalProduct(match.barcode, null, { timeoutMs: 4_000 }).catch(() => null);
      if (isDataBackedProduct(fetched)) canonical = fetched;
    }
    if (!canonical && match.barcode) canonical = adoptCanonicalProduct(match, { minimum: "data" });
    if (!canonical) return { ...base, matchedName: match.name, barcode: match.barcode || null };

    const scores = scoreCanonicalProduct(canonical, profile);
    if (scores.confidence === "low") return { ...base, matchedName: match.name, barcode: match.barcode || null };

    return {
      ...base,
      score: Math.round(scores.gut_score),
      matchedName: canonical.name || match.name,
      barcode: canonical.barcode || match.barcode || null,
    };
  } catch {
    return base;
  }
}

/** Score items with a small worker pool so we don't hammer the food database. */
export async function scoreHaulItems(
  raw: RawHaulItem[],
  profile: OnboardingProfile | null,
  onProgress?: (done: number, total: number) => void,
): Promise<HaulItem[]> {
  const results: HaulItem[] = new Array(raw.length);
  let next = 0;
  let done = 0;

  async function worker() {
    while (next < raw.length) {
      const i = next++;
      results[i] = await scoreOne(raw[i], i, profile);
      done++;
      onProgress?.(done, raw.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, raw.length) }, worker));
  await flushProductCache();
  return results;
}
