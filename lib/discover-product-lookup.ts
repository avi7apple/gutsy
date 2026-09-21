import type { DiscoverProductPreview } from "@/lib/discover-product-preview";
import {
  canonicalBarcodeKey,
  getGtinLookupVariants,
} from "@/lib/barcode-normalize";
import {
  findRetailerCatalogEntry,
  getRetailerCatalogEntry,
  type RetailerCatalogEntry,
} from "@/lib/discover-retailer-catalog";
import {
  getPersistedDiscoverPreview,
  persistDiscoverPreview,
} from "@/lib/discover-product-preview-storage";
import { pickOffImageUrl, prefetchProductImage } from "@/lib/off-image";
import {
  isOpenFoodFactsRateLimited,
  lookupProduct,
  markOpenFoodFactsRateLimited,
} from "@/lib/product-lookup";

const DISCOVER_LOOKUP_TIMEOUT_MS = 10_000;
const DISCOVER_LOOKUP_RETRY_TIMEOUT_MS = 12_000;
const DISCOVER_LOOKUP_CONCURRENCY = 2;
const OFF_PREVIEW_FIELDS =
  "code,product_name,product_name_en,brands,image_front_small_url,image_front_thumb_url,image_front_url";

const previewCache = new Map<string, DiscoverProductPreview>();

function cacheKey(barcode: string): string {
  return canonicalBarcodeKey(barcode);
}

export type DiscoverLookupOptions = {
  timeoutMs?: number;
  skipCache?: boolean;
  /** When true, skip the fast OFF path and use the full product pipeline. */
  forceFullLookup?: boolean;
  /** Prefer bundled catalog for this retailer before hitting the network. */
  retailerId?: string;
};

function getDiscoverBarcodeVariants(barcode: string): string[] {
  return getGtinLookupVariants(barcode);
}

function isPlaceholderCatalogName(name: string): boolean {
  return name.trim().toLowerCase() === "store brand product";
}

function previewFromCatalogEntry(
  barcode: string,
  entry: RetailerCatalogEntry,
): DiscoverProductPreview {
  const placeholder = isPlaceholderCatalogName(entry.name);
  return {
    barcode,
    name: placeholder ? entry.brand?.trim() || "Store brand item" : entry.name,
    brand: entry.brand,
    imageUrl: entry.imageUrl,
    lookupFailed: false,
  };
}

function isCompletePersistedPreview(
  persisted: ReturnType<typeof getPersistedDiscoverPreview>,
): persisted is NonNullable<typeof persisted> {
  if (!persisted?.name?.trim()) return false;
  if (isPlaceholderCatalogName(persisted.name)) return false;
  if (persisted.name.trim().toLowerCase() === persisted.brand?.trim().toLowerCase()) {
    return Boolean(persisted.imageUrl?.trim());
  }
  return true;
}

async function rememberDiscoverPreview(
  preview: DiscoverProductPreview,
): Promise<void> {
  previewCache.set(cacheKey(preview.barcode), preview);
  await persistDiscoverPreview(preview);
}

function resolveCatalogEntry(
  barcode: string,
  retailerId?: string,
): RetailerCatalogEntry | undefined {
  if (retailerId) {
    const scoped = getRetailerCatalogEntry(retailerId, barcode);
    if (scoped) return scoped;
  }
  return findRetailerCatalogEntry(barcode);
}

async function fetchOffDiscoverPreview(
  barcode: string,
  timeoutMs = DISCOVER_LOOKUP_TIMEOUT_MS,
): Promise<DiscoverProductPreview | null> {
  if (isOpenFoodFactsRateLimited()) return null;

  const variants = getDiscoverBarcodeVariants(barcode);
  if (variants.length === 0) return null;

  for (const digits of variants) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const url = `https://world.openfoodfacts.org/api/v2/product/${digits}.json?fields=${OFF_PREVIEW_FIELDS}`;
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)",
          Accept: "application/json",
        },
        signal: controller.signal,
      });
      if (res.status === 429) {
        markOpenFoodFactsRateLimited();
        return null;
      }
      if (!res.ok) continue;

      const json = (await res.json().catch(() => null)) as {
        status?: number;
        product?: Record<string, unknown>;
      } | null;
      if (json?.status !== 1 || !json.product) continue;

      const p = json.product;
      const name = String(
        p.product_name || p.product_name_en || p.brands || "",
      ).trim();
      if (!name) continue;

      const brand = typeof p.brands === "string" ? p.brands.trim() : undefined;
      const code = typeof p.code === "string" ? p.code : digits;

      const imageUrl = pickOffImageUrl(p);
      if (imageUrl) prefetchProductImage(imageUrl);

      return {
        barcode: code,
        name,
        brand: brand || undefined,
        imageUrl,
        lookupFailed: false,
      };
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

/** Lightweight OFF lookup for Discover lists — skips USDA and full product pipeline. */
export async function lookupDiscoverProductPreview(
  barcode: string,
  options?: DiscoverLookupOptions,
): Promise<DiscoverProductPreview | null> {
  const trimmed = barcode.trim();
  if (!trimmed) return null;

  const key = cacheKey(trimmed);
  if (!options?.skipCache) {
    const cached = previewCache.get(key);
    if (cached) return { ...cached };

    const persisted = getPersistedDiscoverPreview(trimmed);
    if (isCompletePersistedPreview(persisted)) {
      const fromPersisted: DiscoverProductPreview = {
        barcode: trimmed,
        name: persisted.name,
        brand: persisted.brand,
        imageUrl: persisted.imageUrl,
        lookupFailed: false,
      };
      previewCache.set(key, fromPersisted);
      return fromPersisted;
    }
  }

  const timeoutMs = options?.timeoutMs ?? DISCOVER_LOOKUP_TIMEOUT_MS;
  const catalogEntry = resolveCatalogEntry(trimmed, options?.retailerId);

  if (!options?.forceFullLookup) {
    const fast = await fetchOffDiscoverPreview(trimmed, timeoutMs);
    if (fast) {
      await rememberDiscoverPreview({ ...fast, barcode: trimmed });
      return { ...fast, barcode: trimmed };
    }
  }

  if (catalogEntry) {
    const preview = previewFromCatalogEntry(trimmed, catalogEntry);
    const persisted = getPersistedDiscoverPreview(trimmed);
    const merged = persisted
      ? {
          ...preview,
          name:
            isPlaceholderCatalogName(persisted.name) ||
            persisted.name.trim().toLowerCase() ===
              preview.brand?.trim().toLowerCase()
              ? preview.name
              : persisted.name,
          brand: preview.brand ?? persisted.brand,
          imageUrl: preview.imageUrl ?? persisted.imageUrl,
        }
      : preview;
    previewCache.set(key, merged);
    return merged;
  }

  if (isOpenFoodFactsRateLimited()) return null;

  try {
    const product = await lookupProduct(trimmed);
    if (!product?.name?.trim()) return null;
    const preview: DiscoverProductPreview = {
      barcode: product.barcode || trimmed,
      name: product.name,
      brand: product.brand || undefined,
      imageUrl: product.imageUrl,
      lookupFailed: false,
    };
    await rememberDiscoverPreview(preview);
    return preview;
  } catch {
    return null;
  }
}

export { DISCOVER_LOOKUP_CONCURRENCY, DISCOVER_LOOKUP_RETRY_TIMEOUT_MS };
