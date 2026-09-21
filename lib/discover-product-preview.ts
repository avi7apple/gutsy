import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import type { DiscoverRetailer } from "@/lib/discover-content";
import type { DiscoverChainGuide } from "@/lib/discover-chains";
import { getRetailerCatalogEntry } from "@/lib/discover-retailer-catalog";
import {
  applyPersistedDiscoverPreview,
  ensureDiscoverPreviewStorageHydrated,
  persistDiscoverPreviews,
} from "@/lib/discover-product-preview-storage";
import {
  lookupDiscoverProductPreview,
  DISCOVER_LOOKUP_CONCURRENCY,
  DISCOVER_LOOKUP_RETRY_TIMEOUT_MS,
  type DiscoverLookupOptions,
} from "@/lib/discover-product-lookup";
import { enrichDiscoverPreviewsWithImages } from "@/lib/product-image-recovery";
import { isHeuristicOffImageUrl } from "@/lib/off-image";
import {
  searchOFFByBrand,
  searchOFFByTerm,
  searchUsdaByQuery,
  type ProductInfo,
} from "@/lib/product-lookup";

export type DiscoverProductSource = {
  searchTerms: string[];
  seedBarcodes: string[];
  /** When true, resolve only seedBarcodes in listed order (no live search). */
  curatedOnly?: boolean;
  /** Private-label names required for curated retailer previews. */
  storeBrandNames?: string[];
  /** Product names to drop after lookup (e.g. bad OFF collisions). */
  excludedProductNames?: string[];
  /** Fallback label when searchTerms is empty */
  fallbackTerm?: string;
};

export type DiscoverProductPreview = {
  barcode: string;
  name: string;
  brand?: string;
  imageUrl?: string;
  lookupFailed: boolean;
  gutScore?: number;
  scoreConfidence?: "high" | "medium" | "low";
};

export type ResolveDiscoverProductsOptions = {
  /** Re-fetch every seed barcode (pull-to-refresh). Default: only weak catalog entries. */
  fullRefresh?: boolean;
  /** Skip slow per-barcode retry pass (background refresh). */
  skipRetry?: boolean;
  /** Bundled catalog retailer — keeps curated seeds tappable when live lookup fails. */
  retailerId?: string;
};

function normalizeBarcode(value: string): string {
  return value.replace(/\D/g, "");
}

function discoverBarcodeKey(value: string): string {
  return canonicalBarcodeKey(normalizeBarcode(value));
}

function orderPreviewsByBarcodes(
  previews: DiscoverProductPreview[],
  barcodes: string[],
): DiscoverProductPreview[] {
  const order = new Map<string, number>();
  barcodes.forEach((barcode, index) => {
    const key = discoverBarcodeKey(barcode);
    if (key && !order.has(key)) order.set(key, index);
  });

  return [...previews].sort((a, b) => {
    const aIndex = order.get(discoverBarcodeKey(a.barcode)) ?? Number.MAX_SAFE_INTEGER;
    const bIndex = order.get(discoverBarcodeKey(b.barcode)) ?? Number.MAX_SAFE_INTEGER;
    return aIndex - bIndex;
  });
}

async function enrichDiscoverPreviewsIfNeeded(
  previews: DiscoverProductPreview[],
): Promise<DiscoverProductPreview[]> {
  if (previews.length === 0) return previews;
  if (previews.every(
    (preview) =>
      !preview.lookupFailed &&
      preview.imageUrl &&
      !isHeuristicOffImageUrl(preview.imageUrl),
  )) {
    return previews;
  }
  return enrichDiscoverPreviewsWithImages(previews);
}

const RETAILER_PRODUCT_LIMIT = 24;
/** Collect extra candidates before image enrichment filters the list. */
const DISCOVER_CANDIDATE_POOL = 56;
const RETAILER_SEARCH_PAGE_SIZE = 48;

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/['']/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeDiscoverText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function matchesAllowedStoreBrand(
  brand: string | undefined,
  allowedBrands: string[],
): boolean {
  if (allowedBrands.length === 0) return true;
  if (!brand?.trim()) return false;
  const hay = normalizeDiscoverText(brand);
  return allowedBrands.some((term) =>
    hay.includes(normalizeDiscoverText(term)),
  );
}

function isBlockedDiscoverProductName(
  name: string,
  blockedNames: string[],
): boolean {
  if (blockedNames.length === 0) return false;
  const hay = normalizeDiscoverText(name);
  return blockedNames.some((term) => {
    const needle = normalizeDiscoverText(term);
    return hay === needle || hay.includes(needle);
  });
}

function filterCuratedDiscoverPreviews(
  previews: DiscoverProductPreview[],
  options: {
    storeBrandNames?: string[];
    excludedProductNames?: string[];
    /** When true, only drop explicitly blocked names — seeds are pre-vetted. */
    trustSeeds?: boolean;
  },
): DiscoverProductPreview[] {
  const storeBrandNames = options.storeBrandNames ?? [];
  const excludedProductNames = options.excludedProductNames ?? [];
  const trustSeeds = options.trustSeeds ?? false;

  return previews.filter((preview) => {
    if (!trustSeeds && preview.lookupFailed) return false;
    if (isBlockedDiscoverProductName(preview.name, excludedProductNames)) {
      return false;
    }
    if (trustSeeds) return true;
    return matchesAllowedStoreBrand(preview.brand, storeBrandNames);
  });
}

function catalogDisplayName(entry: { name: string; brand: string }): string {
  if (entry.name.trim().toLowerCase() === "store brand product") {
    return entry.brand?.trim() || "Store brand item";
  }
  return entry.name;
}

function catalogEntryToPreview(
  seedBarcode: string,
  entry: { name: string; brand: string; imageUrl?: string },
): DiscoverProductPreview {
  return applyPersistedDiscoverPreview({
    barcode: seedBarcode,
    name: catalogDisplayName(entry),
    brand: entry.brand,
    imageUrl: entry.imageUrl,
    lookupFailed: false,
  });
}

function isPlaceholderCatalogPreview(preview: DiscoverProductPreview): boolean {
  return preview.name.trim().toLowerCase() === "store brand product";
}

function previewNeedsEnrichment(preview: DiscoverProductPreview): boolean {
  if (!preview.imageUrl) return true;
  if (isPlaceholderCatalogPreview(preview)) return true;
  if (
    preview.brand?.trim() &&
    preview.name.trim().toLowerCase() === preview.brand.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

function seedNeedsLiveLookup(
  preview: DiscoverProductPreview | undefined,
  fullRefresh: boolean,
): boolean {
  if (fullRefresh) return true;
  if (!preview) return true;
  if (previewNeedsEnrichment(preview)) return true;
  return false;
}

/** Instant store product list from the bundled catalog (no network). */
export function getRetailerCatalogPreviews(
  retailer: DiscoverRetailer,
): DiscoverProductPreview[] {
  const seeds = retailer.seedBarcodes;
  if (seeds.length === 0) return [];

  const merged: DiscoverProductPreview[] = [];

  for (const seed of seeds) {
    const catalog = getRetailerCatalogEntry(retailer.id, seed);
    const preview: DiscoverProductPreview = catalog
      ? catalogEntryToPreview(seed, catalog)
      : {
          barcode: seed,
          name: retailer.storeBrandNames?.[0] ?? "Store product",
          brand: retailer.storeBrandNames?.[0],
          lookupFailed: false,
        };

    if (
      isBlockedDiscoverProductName(preview.name, retailer.excludedProductNames ?? [])
    ) {
      continue;
    }

    merged.push(preview);
  }

  return merged.slice(0, RETAILER_PRODUCT_LIMIT);
}

function mergeCuratedRetailerPreviews(
  retailer: DiscoverRetailer,
  liveByKey: Map<string, DiscoverProductPreview>,
): DiscoverProductPreview[] {
  const seeds = retailer.seedBarcodes;
  const merged: DiscoverProductPreview[] = [];

  for (const seed of seeds) {
    const key = discoverBarcodeKey(seed);
    const catalog = getRetailerCatalogEntry(retailer.id, seed);
    const live = liveByKey.get(key);

    let preview: DiscoverProductPreview = catalog
      ? catalogEntryToPreview(seed, catalog)
      : {
          barcode: seed,
          name: retailer.storeBrandNames?.[0] ?? "Store product",
          brand: retailer.storeBrandNames?.[0],
          lookupFailed: false,
        };

    if (live && !live.lookupFailed) {
      const brandOk = matchesAllowedStoreBrand(
        live.brand,
        retailer.storeBrandNames ?? [],
      );
      const liveNameUsable =
        Boolean(live.name?.trim()) &&
        live.name.trim().toLowerCase() !== "store brand product";

      if (brandOk && liveNameUsable) {
        preview = {
          ...preview,
          name: live.name,
          brand: live.brand ?? preview.brand,
          imageUrl: live.imageUrl ?? preview.imageUrl,
          lookupFailed: false,
        };
      } else if (live.imageUrl && !preview.imageUrl) {
        preview = { ...preview, imageUrl: live.imageUrl };
      }
    }

    if (
      isBlockedDiscoverProductName(preview.name, retailer.excludedProductNames ?? [])
    ) {
      continue;
    }

    merged.push(preview);
  }

  return merged;
}

function finalizeCuratedPreviews(
  previews: DiscoverProductPreview[],
): DiscoverProductPreview[] {
  return previews.map((preview) => applyPersistedDiscoverPreview(preview));
}

async function resolveCuratedRetailerProducts(
  retailer: DiscoverRetailer,
  options?: ResolveDiscoverProductsOptions,
): Promise<DiscoverProductPreview[]> {
  const seeds = retailer.seedBarcodes;
  if (seeds.length === 0) return [];

  await ensureDiscoverPreviewStorageHydrated();

  const fullRefresh = options?.fullRefresh ?? false;
  const catalogBase = getRetailerCatalogPreviews(retailer);
  const catalogByKey = new Map(
    catalogBase.map((preview) => [discoverBarcodeKey(preview.barcode), preview]),
  );

  const seedsToLookup = fullRefresh
    ? seeds
    : seeds.filter((seed) =>
        seedNeedsLiveLookup(catalogByKey.get(discoverBarcodeKey(seed)), false),
      );

  if (seedsToLookup.length === 0) {
    return finalizeCuratedPreviews(catalogBase);
  }

  const livePreviews = await resolveDiscoverProductPreviews(seedsToLookup, {
    ...options,
    skipRetry: options?.skipRetry ?? false,
    retailerId: retailer.id,
  });
  const liveByKey = new Map(
    livePreviews.map((preview) => [discoverBarcodeKey(preview.barcode), preview]),
  );

  const merged = mergeCuratedRetailerPreviews(retailer, liveByKey);

  const needsEnrichment = merged.filter(
    (preview) => !preview.lookupFailed && !preview.imageUrl,
  );

  let finalized = merged;
  if (needsEnrichment.length > 0) {
    const enriched = await enrichDiscoverPreviewsIfNeeded(needsEnrichment);
    const enrichedByKey = new Map(
      enriched.map((preview) => [discoverBarcodeKey(preview.barcode), preview]),
    );

    finalized = merged.map((preview) => {
      if (preview.lookupFailed) return preview;
      return enrichedByKey.get(discoverBarcodeKey(preview.barcode)) ?? preview;
    });
  }

  const result = finalizeCuratedPreviews(finalized).slice(0, RETAILER_PRODUCT_LIMIT);
  void persistDiscoverPreviews(result);
  return result;
}

function matchesSearchTerm(hit: ProductInfo, term: string): boolean {
  const haystack = normalizeForMatch([hit.brand, hit.name].filter(Boolean).join(" "));
  const needle = normalizeForMatch(term);
  if (!haystack || !needle) return false;
  return haystack.includes(needle);
}

function productInfoToPreview(hit: ProductInfo): DiscoverProductPreview {
  return {
    barcode: hit.barcode,
    name: hit.name,
    brand: hit.brand || undefined,
    imageUrl: hit.imageUrl,
    lookupFailed: false,
  };
}

function sortRetailerHits(a: DiscoverProductPreview, b: DiscoverProductPreview): number {
  const aHasImage = a.imageUrl ? 1 : 0;
  const bHasImage = b.imageUrl ? 1 : 0;
  if (aHasImage !== bHasImage) return bHasImage - aHasImage;
  return a.name.localeCompare(b.name);
}

function addHit(
  hit: ProductInfo,
  term: string,
  seen: Set<string>,
  out: DiscoverProductPreview[],
  requireMatch: boolean,
): void {
  if (out.length >= DISCOVER_CANDIDATE_POOL) return;

  const barcode = String(hit.barcode ?? "").replace(/\D/g, "");
  if (!barcode || barcode.length < 8 || seen.has(barcode)) return;
  if (!hit.name?.trim()) return;
  if (requireMatch && !matchesSearchTerm(hit, term)) return;

  seen.add(barcode);
  out.push(productInfoToPreview(hit));
}

async function collectOffSearchHits(
  term: string,
  seen: Set<string>,
  out: DiscoverProductPreview[],
): Promise<void> {
  if (out.length >= DISCOVER_CANDIDATE_POOL) return;

  const hosts = ["us", "world"] as const;

  for (const host of hosts) {
    if (out.length >= DISCOVER_CANDIDATE_POOL) break;
    const options = { host, maxPageSize: 48 as const };

    let brandHits: ProductInfo[] = [];
    let termHits: ProductInfo[] = [];

    try {
      brandHits = await searchOFFByBrand(term, RETAILER_SEARCH_PAGE_SIZE, null, options);
    } catch {
      brandHits = [];
    }

    for (const hit of brandHits) {
      addHit(hit, term, seen, out, true);
    }

    if (out.length >= DISCOVER_CANDIDATE_POOL) break;

    try {
      termHits = await searchOFFByTerm(term, RETAILER_SEARCH_PAGE_SIZE, null, options);
    } catch {
      termHits = [];
    }

    for (const hit of termHits) {
      addHit(hit, term, seen, out, true);
    }
  }
}

export async function resolveDiscoverProducts(
  source: DiscoverProductSource,
  options?: ResolveDiscoverProductsOptions,
): Promise<DiscoverProductPreview[]> {
  if (source.curatedOnly && source.seedBarcodes.length > 0) {
    const previews = await resolveDiscoverProductPreviews(source.seedBarcodes, options);
    return filterCuratedDiscoverPreviews(previews, {
      storeBrandNames: source.storeBrandNames,
      excludedProductNames: source.excludedProductNames,
      trustSeeds: true,
    }).slice(0, RETAILER_PRODUCT_LIMIT);
  }

  const terms =
    source.searchTerms.length > 0
      ? source.searchTerms
      : [source.fallbackTerm ?? ""].filter(Boolean);
  const seen = new Set<string>();
  const candidates: DiscoverProductPreview[] = [];

  for (const term of terms) {
    await collectOffSearchHits(term, seen, candidates);
  }

  if (candidates.length < DISCOVER_CANDIDATE_POOL) {
    for (const term of terms) {
      if (candidates.length >= DISCOVER_CANDIDATE_POOL) break;
      let usdaHits: ProductInfo[] = [];
      try {
        usdaHits = await searchUsdaByQuery(term, 20);
      } catch {
        usdaHits = [];
      }
      for (const hit of usdaHits) {
        addHit(hit, term, seen, candidates, true);
      }
    }
  }

  if (candidates.length < DISCOVER_CANDIDATE_POOL) {
    for (const term of terms) {
      if (candidates.length >= DISCOVER_CANDIDATE_POOL) break;
      for (const host of ["us", "world"] as const) {
        if (candidates.length >= DISCOVER_CANDIDATE_POOL) break;
        let looseHits: ProductInfo[] = [];
        try {
          looseHits = await searchOFFByTerm(term, RETAILER_SEARCH_PAGE_SIZE, null, {
            host,
            maxPageSize: 48,
          });
        } catch {
          looseHits = [];
        }
        for (const hit of looseHits) {
          addHit(hit, term, seen, candidates, false);
        }
      }
    }
  }

  if (candidates.length < DISCOVER_CANDIDATE_POOL && source.seedBarcodes.length > 0) {
    const seeds = await resolveDiscoverProductPreviews(source.seedBarcodes);
    for (const preview of seeds) {
      if (candidates.length >= DISCOVER_CANDIDATE_POOL) break;
      const barcode = preview.barcode.replace(/\D/g, "");
      if (!barcode || preview.lookupFailed || seen.has(barcode)) continue;
      seen.add(barcode);
      candidates.push(preview);
    }
  }

  const sorted = candidates.sort(sortRetailerHits);
  const withImages = await enrichDiscoverPreviewsIfNeeded(sorted);

  return withImages.slice(0, RETAILER_PRODUCT_LIMIT);
}

export async function resolveDiscoverRetailerProducts(
  retailer: DiscoverRetailer,
  options?: ResolveDiscoverProductsOptions,
): Promise<DiscoverProductPreview[]> {
  if (retailer.curatedOnly && retailer.seedBarcodes.length > 0) {
    return resolveCuratedRetailerProducts(retailer, options);
  }

  return resolveDiscoverProducts(
    {
      searchTerms: retailer.searchTerms,
      seedBarcodes: retailer.seedBarcodes,
      curatedOnly: retailer.curatedOnly,
      storeBrandNames: retailer.storeBrandNames,
      excludedProductNames: retailer.excludedProductNames,
      fallbackTerm: retailer.curatedOnly ? undefined : retailer.title,
    },
    options,
  );
}

export async function resolveDiscoverChainProducts(
  chain: DiscoverChainGuide,
  options?: ResolveDiscoverProductsOptions,
): Promise<DiscoverProductPreview[]> {
  return resolveDiscoverProducts(
    {
      searchTerms: chain.searchTerms,
      seedBarcodes: chain.seedBarcodes,
      fallbackTerm: chain.name,
    },
    options,
  );
}

async function resolveOneSeedBarcode(
  seedBarcode: string,
  lookupOptions?: DiscoverLookupOptions,
  retailerId?: string,
): Promise<DiscoverProductPreview> {
  const resolvedRetailerId = lookupOptions?.retailerId ?? retailerId;

  try {
    const preview = await lookupDiscoverProductPreview(seedBarcode, {
      ...lookupOptions,
      retailerId: resolvedRetailerId,
    });
    if (preview) {
      return { ...preview, barcode: seedBarcode, lookupFailed: false };
    }
  } catch {
    // fall through to bundled catalog
  }

  if (resolvedRetailerId) {
    const catalog = getRetailerCatalogEntry(resolvedRetailerId, seedBarcode);
    if (catalog) {
      return catalogEntryToPreview(seedBarcode, catalog);
    }
  }

  return {
    barcode: seedBarcode,
    name: "Tap to scan",
    brand: undefined,
    imageUrl: undefined,
    lookupFailed: false,
  };
}

async function retryFailedSeedBarcodes(
  results: DiscoverProductPreview[],
  retailerId?: string,
): Promise<DiscoverProductPreview[]> {
  const next = [...results];
  const failedIndexes = next
    .map((result, index) => (result.lookupFailed ? index : -1))
    .filter((index) => index >= 0);

  if (failedIndexes.length === 0) return next;

  for (const index of failedIndexes) {
    const seedBarcode = next[index].barcode;
    const preview = await resolveOneSeedBarcode(
      seedBarcode,
      {
        skipCache: true,
        timeoutMs: DISCOVER_LOOKUP_RETRY_TIMEOUT_MS,
        retailerId,
      },
      retailerId,
    );
    if (!preview.lookupFailed) {
      next[index] = preview;
      continue;
    }

    const fullLookup = await resolveOneSeedBarcode(
      seedBarcode,
      {
        skipCache: true,
        forceFullLookup: true,
        timeoutMs: DISCOVER_LOOKUP_RETRY_TIMEOUT_MS,
        retailerId,
      },
      retailerId,
    );
    if (!fullLookup.lookupFailed) {
      next[index] = fullLookup;
    }
  }

  return next;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker(workerId: number): Promise<void> {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      if (index > 0) {
        await new Promise((resolve) =>
          setTimeout(resolve, 150 * (workerId + (index % limit))),
        );
      }
      results[index] = await fn(items[index], index);
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    (_, workerId) => worker(workerId),
  );
  await Promise.all(workers);
  return results;
}

export async function resolveDiscoverProductPreviews(
  barcodes: string[],
  options?: ResolveDiscoverProductsOptions,
): Promise<DiscoverProductPreview[]> {
  const unique = [...new Set(barcodes.map((b) => b.trim()).filter(Boolean))];
  const retailerId = options?.retailerId;

  const initialResults = await mapWithConcurrency(
    unique,
    DISCOVER_LOOKUP_CONCURRENCY,
    (seedBarcode) =>
      resolveOneSeedBarcode(
        seedBarcode,
        { retailerId },
        retailerId,
      ),
  );

  const results = options?.skipRetry
    ? initialResults
    : await retryFailedSeedBarcodes(initialResults, retailerId);

  const successful = results.filter((result) => result && !result.lookupFailed);
  const enriched = await enrichDiscoverPreviewsIfNeeded(successful);
  const enrichedByBarcode = new Map(
    enriched.map((preview) => [discoverBarcodeKey(preview.barcode), preview]),
  );

  const ordered = unique.map((seedBarcode) => {
    const key = discoverBarcodeKey(seedBarcode);
    const hit = enrichedByBarcode.get(key);
    if (hit) return { ...hit, barcode: seedBarcode, lookupFailed: false };
    const fromResults = results.find(
      (result) => result && discoverBarcodeKey(result.barcode) === key,
    );
    if (fromResults) {
      return { ...fromResults, barcode: seedBarcode, lookupFailed: false };
    }

    if (retailerId) {
      const catalog = getRetailerCatalogEntry(retailerId, seedBarcode);
      if (catalog) {
        return catalogEntryToPreview(seedBarcode, catalog);
      }
    }

    return {
      barcode: seedBarcode,
      name: "Tap to scan",
      brand: undefined,
      imageUrl: undefined,
      lookupFailed: false,
    } satisfies DiscoverProductPreview;
  });

  const finalized = orderPreviewsByBarcodes(ordered, unique);

  return finalized;
}
