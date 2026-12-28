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
  applyCuratedDisplay,
  getCuratedIdentityForBarcode,
  lookupProductForCuratedIdentity,
} from "@/lib/curated-product-resolve";
import { normalizeProductForScoring } from "@/lib/ingredient-normalize";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { isNetworkRequestFailure } from "@/lib/network-errors";
import {
  askOpenFoodFacts,
  brandFromProductName,
  IngredientsUnavailableError,
  isOpenFoodFactsRateLimited,
  lookupProduct,
  type OffAnswer,
  type ProductInfo,
  withLateOffRecord,
} from "@/lib/product-lookup";
import { standsAlone } from "@/lib/off-record-quality";
import { markProductTiming } from "@/lib/product-timing";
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
/** Saving writes every record at once, so a burst of arriving products is saved once. */
const PERSIST_AFTER_MS = 3_000;

type Entry = { product: ProductInfo; at: number };
type Identity = { barcode: string; name: string; brand: string };

// Many cards can ask at once (a page of search results); OFF rate-limits hard,
// so network resolutions run through a small queue. Six keeps a 20-result
// search page to ~4 rounds while staying well under OFF's 100 product reads/min.
const MAX_CONCURRENT_LOOKUPS = 6;
// After a failed lookup, don't retry the same barcode for a while.
const FAILURE_BACKOFF_MS = 2 * 60 * 1000;
// How long the shared cache gets to answer before the phone starts its own lookup too.
const SHARED_HEAD_START_MS = 300;
const SHARED_HEAD_START = Symbol("shared-head-start");
// Open Food Facts gets 6 s in the normal lookup. Past that, go for the full record another way too.
const FULL_RECORD_AFTER_MS = 6_500;
const FULL_RECORD_TIMEOUT_MS = 8_000;
// A failure that came back at once needs a moment before asking again is worth anything.
const ASK_AGAIN_AFTER_MS = 700;

const memory = new Map<string, Entry>();
const inFlight = new Map<string, Promise<ProductInfo | null>>();
const failedAt = new Map<string, number>();
const listeners = new Set<() => void>();
let activeLookups = 0;
const waiting: Waiter[] = [];
let hydrated: Promise<void> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

/** True when a record carries enough real data for a score worth showing. */
export function isDataBackedProduct(product: ProductInfo | null | undefined): product is ProductInfo {
  if (!product || product.ingredientsUnavailable) return false;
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

/** The last score worked out for each record, and the answers it was for. */
const scored = new WeakMap<ProductInfo, { answers: string; scores: ComputedScoresWithBreakdown }>();

/**
 * The one scoring call every surface uses. Same input record → same score.
 * Remembered per record: scoring takes milliseconds, and long lists ask again
 * every time any product record arrives. Treat the result as read-only.
 */
export function scoreCanonicalProduct(
  product: ProductInfo,
  profile: OnboardingProfile | null | undefined,
): ComputedScoresWithBreakdown {
  const answers = JSON.stringify(profile ?? null);
  const known = scored.get(product);
  if (known?.answers === answers) return known.scores;
  const scores = computeScoresWithBreakdown(normalizeProductForScoring(product), profile ?? null);
  scored.set(product, { answers, scores });
  return scores;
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
  }, PERSIST_AFTER_MS);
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
     * lookup, so the scan page loses nothing. "data": ingredients at least; used
     * to commit the record a card is about to be shown from when no better record
     * could be fetched, so the page shows that same score. Without ingredients the
     * card gets no score: a guess here would stick to the product's page as well.
     */
    minimum?: "complete" | "data";
  },
): ProductInfo | null {
  const barcode = product.barcode?.trim();
  if (!barcode) return null;
  const existing = getCachedCanonicalProduct(barcode);
  if (existing) return existing;
  if (!product.ingredients?.trim()) return null;
  const complete = hasCompleteNutrition(product);
  if (!complete && options?.minimum !== "data") return null;
  // An incomplete record stands in for one that didn't load: for this session only.
  remember(barcode, complete ? product : { ...product, provisional: true });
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

type Waiter = { key: string; resume: () => void };

async function withLookupSlot<T>(key: string, priority: boolean, fn: () => Promise<T>): Promise<T> {
  if (activeLookups >= MAX_CONCURRENT_LOOKUPS) {
    await new Promise<void>((resolve) => {
      const waiter = { key, resume: resolve };
      if (priority) waiting.unshift(waiter);
      else waiting.push(waiter);
    });
  }
  activeLookups++;
  try {
    return await fn();
  } finally {
    activeLookups--;
    waiting.shift()?.resume();
  }
}

/** Move a queued lookup to the front of the queue. */
function promoteWaiting(key: string): void {
  const i = waiting.findIndex((w) => w.key === key);
  if (i > 0) waiting.unshift(...waiting.splice(i, 1));
}

/**
 * Go for the Open Food Facts record again, on two ways at once: from this phone, and
 * through our server, which has its own connection and allowance. The first real answer wins.
 */
async function askAgainForFullRecord(barcode: string): Promise<OffAnswer> {
  const viaPhone = new Promise<void>((resolve) => setTimeout(resolve, ASK_AGAIN_AFTER_MS)).then(() =>
    askOpenFoodFacts(barcode, FULL_RECORD_TIMEOUT_MS),
  );
  // The server not having it could mean either thing, so only a record counts as an answer.
  const viaServer = (sharedCache()?.fetchSharedProductNow(barcode) ?? Promise.resolve(null))
    .catch(() => null)
    .then((found): OffAnswer => ({ product: found && { ...found, barcode }, unavailable: !found }));
  return new Promise((resolve) => {
    const answers = [viaPhone, viaServer].map((asked) =>
      asked.then((answer) => {
        if (!answer.unavailable) resolve(answer);
      }),
    );
    void Promise.all(answers).then(() => resolve({ product: null, unavailable: true }));
  });
}

/**
 * True when a record only stands in for the Open Food Facts one, which didn't load. Not
 * for a product Open Food Facts did answer about and has no ingredient list for.
 */
function isStandIn(product: ProductInfo | null): boolean {
  if (!product?.provisional) return false;
  return Boolean(product.ingredientsUnavailable || product.ingredients?.trim());
}

/**
 * Run a lookup, and when Open Food Facts didn't answer it, ask again before settling for
 * another database's record: that one scores a little differently (or, without
 * ingredients, very wrongly). A lookup that answers normally is returned untouched, with
 * no extra request. If asking again fails too, a stand-in with ingredients is used for
 * this session.
 * Throws IngredientsUnavailableError when the ingredients can't be had right now, so no
 * caller can score the product by accident. Null means it's in no database.
 */
async function lookupFullRecord(
  barcode: string,
  lookup: () => Promise<ProductInfo | null>,
): Promise<ProductInfo | null> {
  let again: Promise<OffAnswer> | null = null;
  const askAgain = () => (again ??= askAgainForFullRecord(barcode));

  // The lookup can go on for a while trying lesser databases: don't wait for that to end.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const whileSlow = new Promise<ProductInfo>((resolve) => {
    timer = setTimeout(() => {
      void askAgain().then(({ product }) => {
        // One with gaps waits for the lookup, which may have what fills them.
        if (product && standsAlone(product)) resolve(product);
      });
    }, FULL_RECORD_AFTER_MS);
  });

  let found: ProductInfo | null = null;
  let failure: unknown = null;
  try {
    found = await Promise.race([lookup(), whileSlow]);
  } catch (error) {
    failure = error;
  } finally {
    clearTimeout(timer);
  }
  if (!failure && !isStandIn(found)) return found;

  const { product, unavailable } = await askAgain();
  if (product) return withLateOffRecord(product, found);
  // It did answer, and doesn't have the product: what the other databases gave is all there is.
  if (!unavailable && found) return { ...found, provisional: undefined, ingredientsUnavailable: undefined };
  if (!unavailable && failure instanceof IngredientsUnavailableError) return null;
  if (found && !found.ingredientsUnavailable) return found;
  throw new IngredientsUnavailableError(barcode, { product: found, offline: isNetworkRequestFailure(failure) });
}

/**
 * Resolve a barcode to its canonical record — the same resolution the scan
 * result page uses (curated identity when known, plain barcode lookup
 * otherwise). Data-backed results are cached and reused by every surface.
 * Throws when the ingredients couldn't be loaded (see lookupFullRecord).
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
    /** Someone is waiting on this one (an opened product): skip ahead of background card lookups. */
    priority?: boolean;
  },
): Promise<ProductInfo | null> {
  if (options?.timeoutMs) {
    return Promise.race([
      resolveCanonicalProduct(barcode, identity, { priority: options.priority }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), options.timeoutMs)),
    ]);
  }
  const trimmed = barcode.trim();
  if (!trimmed) return null;
  await hydrateCanonicalProducts();

  const cached = getCachedCanonicalProduct(trimmed);
  if (cached) {
    markProductTiming(trimmed, "record", "from memory");
    return cached;
  }

  const key = keyFor(trimmed);
  const pending = inFlight.get(key);
  if (pending) {
    // A card lookup is queued for this barcode and now someone opened it: let it skip ahead.
    if (options?.priority) promoteWaiting(key);
    return pending;
  }

  const run = withLookupSlot(key, Boolean(options?.priority), async () => {
    // Another caller may have filled the cache while we waited for a slot.
    const filled = getCachedCanonicalProduct(trimmed);
    if (filled) return filled;
    const resolvedIdentity = identity ?? getCuratedIdentityForBarcode(trimmed);
    if (resolvedIdentity) {
      const looked = await lookupFullRecord(trimmed, () => lookupProductForCuratedIdentity(resolvedIdentity));
      const product = looked && applyCuratedDisplay(resolvedIdentity, looked);
      if (isDataBackedProduct(product)) {
        remember(trimmed, product);
        markProductTiming(trimmed, "record", "from curated lookup");
        return getCachedCanonicalProduct(trimmed) ?? product;
      }
      markFailed(key);
      return product;
    }

    const cache = sharedCache();
    // 1. Our shared cache: fast, and it doesn't use up this phone's Open Food Facts allowance.
    // If it hasn't answered in a moment, start the phone's own lookup alongside it instead
    // of waiting it out. Which record wins doesn't change: a shared-cache record is still
    // preferred whenever it arrives, the phone's lookup only fills in when it has none.
    const sharedRead: Promise<ProductInfo | null> = cache
      ? cache.readSharedProducts([trimmed]).then((m) => m.get(trimmed) ?? null).catch(() => null)
      : Promise.resolve(null);
    const early = await Promise.race([
      sharedRead,
      new Promise<typeof SHARED_HEAD_START>((resolve) => setTimeout(() => resolve(SHARED_HEAD_START), SHARED_HEAD_START_MS)),
    ]);
    if (early !== SHARED_HEAD_START && isDataBackedProduct(early)) {
      remember(trimmed, { ...early, barcode: trimmed });
      markProductTiming(trimmed, "record", "from shared cache");
      return getCachedCanonicalProduct(trimmed) ?? early;
    }
    const ownLookup = lookupFullRecord(trimmed, () => lookupProduct(trimmed));
    // Whether it failed only matters once the shared cache has had its say.
    ownLookup.catch(() => undefined);
    if (early === SHARED_HEAD_START) {
      const shared = await sharedRead;
      if (isDataBackedProduct(shared)) {
        remember(trimmed, { ...shared, barcode: trimmed });
        markProductTiming(trimmed, "record", "from shared cache (slow)");
        return getCachedCanonicalProduct(trimmed) ?? shared;
      }
    }
    const product = await ownLookup;
    if (isDataBackedProduct(product)) {
      remember(trimmed, product);
      markProductTiming(trimmed, "record", `from lookup (${product.source})`);
      return getCachedCanonicalProduct(trimmed) ?? product;
    }
    markFailed(key);
    return product;
  }).catch((error) => {
    // A rate limit passes in seconds: cards may ask again right after.
    if (!isOpenFoodFactsRateLimited()) markFailed(key);
    throw error;
  }).finally(() => {
    inFlight.delete(key);
  });

  inFlight.set(key, run);
  return run;
}

/**
 * Read the shared cache for a batch of barcodes in one query and keep every
 * data-backed record — e.g. the top search results once typing pauses, so the
 * one the user taps is already here. Costs no Open Food Facts allowance; barcodes
 * the cache doesn't hold are handed to the server to cache, not looked up here.
 */
export async function primeCanonicalFromSharedCache(barcodes: string[]): Promise<void> {
  const cache = sharedCache();
  if (!cache) return;
  await hydrateCanonicalProducts();
  const wanted = [...new Set(barcodes.map((b) => b.trim()).filter(Boolean))].filter(
    (b) => !getCachedCanonicalProduct(b) && !inFlight.has(keyFor(b)) && !getCuratedIdentityForBarcode(b),
  );
  if (wanted.length === 0) return;
  const found = await cache.readSharedProducts(wanted).catch(() => new Map<string, ProductInfo>());
  const missing: string[] = [];
  for (const barcode of wanted) {
    const record = found.get(barcode);
    if (isDataBackedProduct(record)) remember(barcode, { ...record, barcode });
    else missing.push(barcode);
  }
  if (missing.length > 0) cache.fillSharedProducts(missing);
}

/**
 * Get these products' records ready without using this phone's Open Food Facts
 * allowance: our shared cache first, then our server fetches the ones it lacks.
 * Products pinned by a curated name are left to their own lookup, so which record is
 * chosen doesn't change. Never throws; products nobody has are simply still missing.
 */
export async function loadCanonicalThroughServer(barcodes: string[]): Promise<void> {
  const cache = sharedCache();
  if (!cache) return;
  await hydrateCanonicalProducts();
  const missing = () =>
    [...new Set(barcodes.map((b) => b.trim()).filter(Boolean))].filter(
      (b) => !getCachedCanonicalProduct(b) && !inFlight.has(keyFor(b)) && !getCuratedIdentityForBarcode(b),
    );
  const keep = (found: Map<string, ProductInfo>) => {
    for (const [barcode, record] of found) {
      if (isDataBackedProduct(record)) remember(barcode, { ...record, barcode });
    }
  };
  const wanted = missing();
  if (wanted.length === 0) return;
  keep(await cache.readSharedProducts(wanted).catch(() => new Map<string, ProductInfo>()));
  const rest = missing();
  if (rest.length === 0) return;
  keep(await cache.fetchSharedProductsNow(rest).catch(() => new Map<string, ProductInfo>()));
}

/** Test-only: reset in-memory state. */
export function __resetCanonicalProductsForTests(): void {
  memory.clear();
  inFlight.clear();
  failedAt.clear();
  waiting.length = 0;
  activeLookups = 0;
  hydrated = null;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = null;
}
