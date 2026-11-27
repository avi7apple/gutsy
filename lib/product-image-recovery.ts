import { canonicalBarcodeKey, getGtinLookupVariants } from "@/lib/barcode-normalize";
import { isShowableRecord, PHOTO_MATCH_MIN, scorePhotoHit } from "@/lib/photo-match";
import {
  lookupProductImageFromFallbackApis,
  searchOFFFullText,
  type ProductInfo,
} from "@/lib/product-lookup";
import {
  isHeuristicOffImageUrl,
  normalizeOffImageUrl,
  OFF_PRODUCT_IMAGE_FIELDS,
  pickOffImageUrl,
} from "@/lib/off-image-utils";
import { prefetchProductImage } from "@/lib/off-image";
import {
  getCuratedSeedImageUrl,
  isGoodOffImageUrl,
  pickBestAlternativeImage,
} from "@/lib/product-image-display";

const IMAGE_RECOVERY_TIMEOUT_MS = 6_000;
const IMAGE_RECOVERY_SEARCH_PAGE_SIZE = 8;
const OFF_IMAGE_LOOKUP_TIMEOUT_MS = 4_000;
const IMAGE_CACHE_TTL_MS = 30 * 60 * 1000;

const _imageCache = new Map<string, { url: string; ts: number }>();
const _inflightImage = new Map<string, Promise<string | undefined>>();

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), timeoutMs)),
  ]);
}

function setCachedProductImageUrl(barcode: string, url: string): void {
  const key = canonicalBarcodeKey(barcode);
  if (!key || !isGoodOffImageUrl(url)) return;
  _imageCache.set(key, { url, ts: Date.now() });
}

export function getCachedProductImageUrl(barcode: string): string | undefined {
  const key = canonicalBarcodeKey(barcode);
  if (!key) return undefined;
  const entry = _imageCache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.ts > IMAGE_CACHE_TTL_MS) {
    _imageCache.delete(key);
    return undefined;
  }
  return entry.url;
}

async function fetchOffImageByCode(code: string): Promise<string | undefined> {
  const digits = String(code || "").replace(/\D/g, "");
  if (digits.length < 8) return undefined;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OFF_IMAGE_LOOKUP_TIMEOUT_MS);
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${digits}.json?fields=${OFF_PRODUCT_IMAGE_FIELDS}`,
      {
        headers: {
          "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)",
          Accept: "application/json",
        },
        signal: controller.signal,
      },
    );
    if (!res.ok) return undefined;

    const json = (await res.json().catch(() => null)) as
      | { product?: Record<string, unknown>; status?: number }
      | null;
    if (json?.status === 0 || !json?.product) return undefined;

    return pickOffImageUrl(json.product);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/** Lightweight OFF barcode fetch for image URLs only (races all GTIN variants in parallel). */
export async function fetchOffImageByBarcode(barcode: string): Promise<string | undefined> {
  const variants = getGtinLookupVariants(barcode);
  if (variants.length === 0) return undefined;

  const results = await Promise.all(variants.map((code) => fetchOffImageByCode(code)));
  return results.find((image): image is string => Boolean(image));
}

export { getCuratedSeedImageUrl, isGoodOffImageUrl, pickBestAlternativeImage } from "@/lib/product-image-display";

/**
 * Whether another record is the same product as the one we need a photo for.
 * Same test the photo scan uses to pick a product, so a borrowed photo is never
 * of something else (a tub of Fromage Blanc on a box of Goldfish).
 */
function isSameProduct(name: string, brand: string, other: ProductInfo): boolean {
  if (!name.trim()) return false;
  return scorePhotoHit({ product_name: name, brand: brand || undefined }, other) >= PHOTO_MATCH_MIN;
}

/**
 * A photo from another record of the same product (another size or an older
 * upload). Uses the search engine that honours the words (the classic search
 * ignores them and returns popular products), and only takes a close match.
 */
async function searchOffImageByName(
  name: string,
  brand?: string,
  excludeBarcode?: string,
): Promise<string | undefined> {
  const query = [brand && !name.toLowerCase().includes(brand.toLowerCase()) ? brand : "", name]
    .filter(Boolean)
    .join(" ")
    .trim();
  if (!query) return undefined;

  const hits = await withTimeout(
    searchOFFFullText(query, { pageSize: IMAGE_RECOVERY_SEARCH_PAGE_SIZE })
      .then((r) => r.products)
      .catch(() => [] as ProductInfo[]),
    IMAGE_RECOVERY_TIMEOUT_MS,
    [] as ProductInfo[],
  );
  const excluded = canonicalBarcodeKey(excludeBarcode ?? "");
  const best = hits
    .filter((h) => isShowableRecord(h) && (!excluded || canonicalBarcodeKey(h.barcode) !== excluded))
    .map((h, index) => ({ h, index, score: scorePhotoHit({ product_name: name, brand: brand || undefined }, h) }))
    .filter((x) => x.score >= PHOTO_MATCH_MIN)
    .sort((a, b) => b.score - a.score || (b.h.scans ?? 0) - (a.h.scans ?? 0) || a.index - b.index)[0];
  return best?.h.imageUrl;
}

export type ResolveProductImageInput = {
  barcode: string;
  name?: string;
  brand?: string;
  existingUrl?: string;
  forceRefresh?: boolean;
  excludeBarcode?: string;
};

/** Single source of truth: OFF variants → fallback APIs → OFF name search → seed. */
export async function resolveProductImageUrl(
  input: ResolveProductImageInput,
): Promise<string | undefined> {
  const {
    barcode,
    name = "",
    brand = "",
    existingUrl,
    forceRefresh,
    excludeBarcode,
  } = input;

  if (!forceRefresh) {
    const cached = getCachedProductImageUrl(barcode);
    if (cached) {
      prefetchProductImage(cached);
      return cached;
    }
    if (existingUrl && isGoodOffImageUrl(existingUrl)) {
      return existingUrl;
    }
  }

  const key = canonicalBarcodeKey(barcode);
  if (key && _inflightImage.has(key)) {
    return _inflightImage.get(key);
  }

  const job = (async () => {
    const curated = getCuratedSeedImageUrl(barcode);
    const normalizedExisting = normalizeOffImageUrl(existingUrl);
    const placeholder = normalizedExisting;

    const [freshOff, fallbackImage, searchImage] = await Promise.all([
      fetchOffImageByBarcode(barcode),
      // Same barcode in another database, but those mix products up: the name must match too.
      lookupProductImageFromFallbackApis(barcode, (hit) => !name.trim() || isSameProduct(name, brand, hit)).catch(
        () => undefined,
      ),
      name.trim()
        ? searchOffImageByName(name, brand, excludeBarcode)
        : Promise.resolve(undefined),
    ]);

    const best = pickBestAlternativeImage(
      curated,
      placeholder,
      freshOff,
      fallbackImage,
      searchImage,
    );

    if (best) {
      prefetchProductImage(best);
      setCachedProductImageUrl(barcode, best);
    }
    return best ?? placeholder;
  })();

  if (key) {
    _inflightImage.set(key, job);
    void job.finally(() => {
      _inflightImage.delete(key);
    });
  }

  return job;
}

/** Fire-and-forget: resolve + prefetch product image before scan result opens. */
export function prefetchProductImageForBarcode(
  barcode: string,
  meta?: { name?: string; brand?: string; imageUrl?: string },
): void {
  const cached = getCachedProductImageUrl(barcode);
  if (cached) {
    prefetchProductImage(cached);
    return;
  }
  if (meta?.imageUrl && isGoodOffImageUrl(meta.imageUrl)) {
    prefetchProductImage(meta.imageUrl);
  }
  void resolveProductImageUrl({
    barcode,
    name: meta?.name,
    brand: meta?.brand,
    existingUrl: meta?.imageUrl,
  }).catch(() => undefined);
}

/** Sync best-known image for alternatives; async recovery when still missing. */
export async function resolveAlternativeImageUrl(
  product: Pick<ProductInfo, "barcode" | "name" | "brand" | "imageUrl">,
  seedImageUrl?: string,
  excludeBarcode?: string,
): Promise<string | undefined> {
  return resolveProductImageUrl({
    barcode: product.barcode,
    name: product.name,
    brand: product.brand,
    existingUrl: pickBestAlternativeImage(product.imageUrl, seedImageUrl),
    excludeBarcode,
  });
}

/** Prefer live OFF barcode image, then curated / cached resolution. */
export async function resolveAlternativeImageUrlFresh(
  product: Pick<ProductInfo, "barcode" | "name" | "brand" | "imageUrl">,
  seedImageUrl?: string,
  excludeBarcode?: string,
): Promise<string | undefined> {
  return resolveProductImageUrl({
    barcode: product.barcode,
    name: product.name,
    brand: product.brand,
    existingUrl: pickBestAlternativeImage(product.imageUrl, seedImageUrl),
    excludeBarcode,
  });
}

/**
 * Resolve a display image for a product: OFF direct → fallback APIs → OFF name search → seed.
 */
export async function recoverProductImageUrl(
  product: Pick<ProductInfo, "barcode" | "name" | "brand" | "imageUrl">,
  excludeBarcode?: string,
  options?: { forceRefresh?: boolean },
): Promise<string | undefined> {
  return resolveProductImageUrl({
    barcode: product.barcode,
    name: product.name,
    brand: product.brand,
    existingUrl: product.imageUrl,
    excludeBarcode,
    forceRefresh: options?.forceRefresh,
  });
}

const DISCOVER_IMAGE_BATCH_SIZE = 6;

/** Enrich previews missing images; keeps entries even when no image is found. */
export async function enrichDiscoverPreviewsWithImages<
  T extends { barcode: string; name: string; brand?: string; imageUrl?: string; lookupFailed: boolean },
>(previews: T[]): Promise<T[]> {
  const enriched: T[] = [];

  for (let i = 0; i < previews.length; i += DISCOVER_IMAGE_BATCH_SIZE) {
    const batch = previews.slice(i, i + DISCOVER_IMAGE_BATCH_SIZE);
    const resolved = await Promise.all(
      batch.map(async (preview) => {
        if (preview.lookupFailed) return null;
        if (preview.imageUrl && !isHeuristicOffImageUrl(preview.imageUrl)) return preview;

        const imageUrl = await recoverProductImageUrl({
          barcode: preview.barcode,
          name: preview.name,
          brand: preview.brand ?? "",
          imageUrl: preview.imageUrl,
        });

        return { ...preview, imageUrl };
      }),
    );

    for (const item of resolved) {
      if (item) enriched.push(item);
    }
  }

  return enriched;
}
