/**
 * Canonical product data — the single source every Gutsy score is computed from.
 *
 * Why this exists: a product's score was computed from whatever record each
 * surface happened to have. Alternative cards and Discover search cards scored
 * sparse data (OFF *search* hits carry no nutriments; curated seeds carry none
 * at all), and the network lookups behind them fall back to bare records when
 * OFF is slow or rate-limited. The scan result page then re-looked the product
 * up and often got the full record — so a card could say 55 and the page 74.
 *
 * The rule now: once any surface resolves a barcode to a data-backed record,
 * that record is reused everywhere (cards and the scan page alike). Scores are
 * still computed live from it, so they follow the user's current profile.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getBakedSeedProduct } from "@/lib/alternative-seeds/baked";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import {
  getCuratedIdentityForBarcode,
  lookupProductForCuratedIdentity,
} from "@/lib/curated-product-resolve";
import { normalizeProductForScoring } from "@/lib/ingredient-normalize";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import {
  brandFromProductName,
  isOpenFoodFactsRateLimited,
  lookupProduct,
  type ProductInfo,
} from "@/lib/product-lookup";
import { computeScoresWithBreakdown, type ComputedScoresWithBreakdown } from "@/lib/scoring-engine";

const STORAGE_KEY = "gutsy:canonical-products:v2";
/**
 * v1 also saved records a lookup fell back to while Open Food Facts was
 * unreachable, so one barcode could be locked to different records (and scores)
 * on different devices. Only its Open Food Facts records carry over; the rest
 * are looked up again.
 */
const LEGACY_STORAGE_KEY = "gutsy:canonical-products:v1";
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 500;

type Entry = { product: ProductInfo; at: number };
type Identity = { barcode: string; name: string; brand: string };

// Many cards can ask at once (a page of search results); OFF rate-limits hard,
// so network resolutions run through a small queue. Six keeps a 20-result
// search page to ~4 rounds while staying well under OFF's 100 product reads/min.
const MAX_CONCURRENT_LOOKUPS = 6;
// After a failed lookup, don't retry the same barcode for a while.
const FAILURE_BACKOFF_MS = 2 * 60 * 1000;

const memory = new Map<string, Entry>();
const inFlight = new Map<string, Promise<ProductInfo | null>>();
const failedAt = new Map<string, number>();
const listeners = new Set<() => void>();
let activeLookups = 0;
const waiting: (() => void)[] = [];
let hydrated: Promise<void> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

/** True when a record carries enough real data for a score worth showing. */
export function isDataBackedProduct(product: ProductInfo | null | undefined): product is ProductInfo {
  if (!product) return false;
  if (product.ingredients?.trim()) return true;
  const n = product.nutrition ?? {};
  return [n.calories, n.protein_g, n.carbs_g, n.fat_g, n.sugar_g].some(
    (v) => typeof v === "number" && Number.isFinite(v),
  );
}

/**
 * The shared product cache (lib/shared-product-cache.ts), loaded lazily: it pulls in
 * the Supabase client, which the Node scoring tests don't have. Null when unavailable.
 */
function sharedCache(): typeof import("@/lib/shared-product-cache") | null {
  try {
    return require("@/lib/shared-product-cache") as typeof import("@/lib/shared-product-cache");
  } catch {
    return null;
  }
}

/** The one scoring call every surface uses. Same input record → same score. */
export function scoreCanonicalProduct(
  product: ProductInfo,
  profile: OnboardingProfile | null | undefined,
): ComputedScoresWithBreakdown {
  return computeScoresWithBreakdown(normalizeProductForScoring(product), profile ?? null);
}

/** Records cached before a brand fix shipped get the same display brand as fresh ones. */
function withDisplayBrand(product: ProductInfo): ProductInfo {
  const brand = brandFromProductName(product.name, product.brand ?? "");
  return brand === product.brand ? product : { ...product, brand };
}

function keyFor(barcode: string): string {
  return canonicalBarcodeKey(barcode) || barcode.trim();
}

export function hydrateCanonicalProducts(): Promise<void> {
  if (!hydrated) {
    hydrated = (async () => {
      try {
        let raw = await AsyncStorage.getItem(STORAGE_KEY);
        let fromLegacy = false;
        if (raw == null) {
          raw = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
          fromLegacy = raw != null;
        }
        const parsed = raw ? (JSON.parse(raw) as Record<string, Entry>) : {};
        const now = Date.now();
        for (const [key, entry] of Object.entries(parsed ?? {})) {
          if (!entry?.product || entry.product.provisional) continue;
          if (fromLegacy && entry.product.source !== "openfoodfacts") continue;
          if (now - entry.at < TTL_MS && !memory.has(key)) {
            memory.set(key, { ...entry, product: withDisplayBrand(entry.product) });
          }
        }
        if (fromLegacy) {
          schedulePersist();
          void AsyncStorage.removeItem(LEGACY_STORAGE_KEY).catch(() => undefined);
        }
      } catch {
        // Cache is best-effort.
      }
    })();
  }
  return hydrated;
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    // Provisional records hold for this session only; next launch looks again.
    const entries = [...memory.entries()]
      .filter(([, entry]) => !entry.product.provisional)
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, MAX_ENTRIES);
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries))).catch(() => undefined);
  }, 500);
}

/**
 * Synchronous read for render paths. Returns null when not resolved yet.
 * Order: this device's cached record (so a product never changes score
 * mid-session), then the record baked into the app for curated seeds.
 */
export function getCachedCanonicalProduct(barcode: string | null | undefined): ProductInfo | null {
  if (!barcode?.trim()) return null;
  const entry = memory.get(keyFor(barcode));
  if (entry && Date.now() - entry.at <= TTL_MS) return entry.product;
  if (entry) memory.delete(keyFor(barcode));
  return getBakedSeedProduct(barcode);
}

function remember(barcode: string, product: ProductInfo): void {
  // First record wins: once a score has been shown from a record, a later
  // lookup (e.g. one that finished after a timeout) must not change it. A
  // provisional record (Open Food Facts was unreachable) wins for this session
  // only: it isn't saved, so the next launch can find the preferred record.
  if (getCachedCanonicalProduct(barcode)) return;
  memory.set(keyFor(barcode), { product: withDisplayBrand(product), at: Date.now() });
  failedAt.delete(keyFor(barcode));
  schedulePersist();
  listeners.forEach((l) => l());
}

/**
 * Complete enough to become the canonical record without a network lookup —
 * e.g. curated seeds that ship with label nutrition. Ingredients alone don't
 * qualify: OFF search hits often have ingredients but no nutriments.
 */
export function hasCompleteNutrition(product: ProductInfo | null | undefined): boolean {
  const n = product?.nutrition ?? {};
  const present = [n.calories, n.protein_g, n.carbs_g, n.fat_g].filter(
    (v) => typeof v === "number" && Number.isFinite(v),
  );
  return present.length >= 3;
}

/**
 * Adopt a record we already hold as the canonical one for its barcode, if no
 * canonical record exists yet — saves a network lookup (and OFF's rate limit).
 * Returns whichever record is canonical afterwards, or null when this record
 * isn't complete enough and nothing is cached. Call after hydration.
 */
export function adoptCanonicalProduct(
  product: ProductInfo,
  options?: {
    /**
     * "complete" (default): label nutrition AND ingredients — as good as a full
     * lookup, so the scan page loses nothing. "data": any real data; used to
     * commit the record a card is about to be shown from when no better
     * record could be fetched, so the page shows that same score.
     */
    minimum?: "complete" | "data";
  },
): ProductInfo | null {
  const barcode = product.barcode?.trim();
  if (!barcode) return null;
  const existing = getCachedCanonicalProduct(barcode);
  if (existing) return existing;
  const ok =
    options?.minimum === "data"
      ? isDataBackedProduct(product)
      : hasCompleteNutrition(product) && Boolean(product.ingredients?.trim());
  if (!ok) return null;
  remember(barcode, product);
  return getCachedCanonicalProduct(barcode) ?? product;
}

function markFailed(key: string): void {
  failedAt.set(key, Date.now());
  // Cards waiting on this barcode can stop showing a loading state.
  listeners.forEach((l) => l());
}

/** Notified whenever a new canonical record is cached or a lookup gives up. */
export function subscribeCanonicalProducts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True when a recent lookup for this barcode failed; callers can skip retrying. */
export function recentlyFailed(barcode: string): boolean {
  const at = failedAt.get(keyFor(barcode));
  return at != null && Date.now() - at < FAILURE_BACKOFF_MS;
}

async function withLookupSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeLookups >= MAX_CONCURRENT_LOOKUPS) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  activeLookups++;
  try {
    return await fn();
  } finally {
    activeLookups--;
    waiting.shift()?.();
  }
}

/**
 * Resolve a barcode to its canonical record — the same resolution the scan
 * result page uses (curated identity when known, plain barcode lookup
 * otherwise). Data-backed results are cached and reused by every surface.
 */
export async function resolveCanonicalProduct(
  barcode: string,
  identity?: Identity | null,
  options?: {
    /**
     * Give up waiting after this long and return null. The lookup keeps
     * running and still caches its result for later callers.
     */
    timeoutMs?: number;
  },
): Promise<ProductInfo | null> {
  if (options?.timeoutMs) {
    return Promise.race([
      resolveCanonicalProduct(barcode, identity),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), options.timeoutMs)),
    ]);
  }
  const trimmed = barcode.trim();
  if (!trimmed) return null;
  await hydrateCanonicalProducts();

  const cached = getCachedCanonicalProduct(trimmed);
  if (cached) return cached;

  const key = keyFor(trimmed);
  const pending = inFlight.get(key);
  if (pending) return pending;

  const run = withLookupSlot(async () => {
    // Another caller may have filled the cache while we waited for a slot.
    const filled = getCachedCanonicalProduct(trimmed);
    if (filled) return filled;
    const resolvedIdentity = identity ?? getCuratedIdentityForBarcode(trimmed);
    const cache = resolvedIdentity ? null : sharedCache();
    // 1. Our shared cache: fast, and it doesn't use up this phone's Open Food Facts allowance.
    const shared = cache
      ? await cache.readSharedProducts([trimmed]).then((m) => m.get(trimmed) ?? null).catch(() => null)
      : null;
    if (isDataBackedProduct(shared)) {
      remember(trimmed, { ...shared, barcode: trimmed });
      return getCachedCanonicalProduct(trimmed) ?? shared;
    }
    const product = resolvedIdentity
      ? await lookupProductForCuratedIdentity(resolvedIdentity)
      : await lookupProduct(trimmed);
    if (isDataBackedProduct(product)) {
      remember(trimmed, product);
      return getCachedCanonicalProduct(trimmed) ?? product;
    }
    // 2. Open Food Facts is rate-limiting this phone: our server fetches it instead.
    // A rate limit is temporary, so the barcode isn't marked as failed.
    if (cache && isOpenFoodFactsRateLimited()) {
      const viaServer = await cache.fetchSharedProductNow(trimmed).catch(() => null);
      if (isDataBackedProduct(viaServer)) {
        remember(trimmed, { ...viaServer, barcode: trimmed });
        return getCachedCanonicalProduct(trimmed) ?? viaServer;
      }
      return product;
    }
    markFailed(key);
    return product;
  }).catch((error) => {
    markFailed(key);
    throw error;
  }).finally(() => {
    inFlight.delete(key);
  });

  inFlight.set(key, run);
  return run;
}

/** Test-only: reset in-memory state. */
export function __resetCanonicalProductsForTests(): void {
  memory.clear();
  inFlight.clear();
  failedAt.clear();
  hydrated = null;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = null;
}
