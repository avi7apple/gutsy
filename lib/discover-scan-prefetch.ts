/**
 * Start loading a product the moment the user asks for it (a tap, a press-in or a
 * barcode read), before the product page opens.
 *
 * The record is resolved with the exact call the page makes (resolveCanonicalProduct),
 * so the page joins this lookup instead of starting a second one.
 */
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import { resolveCanonicalProduct } from "@/lib/canonical-product";
import { getCuratedIdentityForBarcode } from "@/lib/curated-product-resolve";
import { prefetchProductImageForBarcode } from "@/lib/product-image-recovery";
import { warmUpConnections } from "@/lib/product-lookup";
import { prefetchProductRecall } from "@/lib/product-recalls";
import { startProductTiming } from "@/lib/product-timing";

const inflight = new Map<string, Promise<void>>();

export type BarcodeScanPrefetchMeta = {
  name: string;
  brand?: string;
  imageUrl?: string;
};

export type BarcodeScanPrefetchOptions = {
  /**
   * The name and brand are the curated identity the page will resolve with
   * (Discover shelf routes that pass productName). Leave unset for a search row's
   * display hint: the page then resolves by barcode alone, and so must this.
   */
  curated?: boolean;
  /** For the dev timing log: what started it. */
  via?: string;
};

/** Fire-and-forget: product record, photo, recall check and connection warm-up. */
export function prefetchBarcodeScan(
  barcode: string,
  meta?: BarcodeScanPrefetchMeta,
  options?: BarcodeScanPrefetchOptions,
): void {
  const key = canonicalBarcodeKey(barcode);
  if (!key || inflight.has(key)) return;
  startProductTiming(barcode, options?.via ?? "prefetch");

  warmUpConnections();

  const known = meta?.name?.trim() ? null : getCuratedIdentityForBarcode(barcode);
  prefetchProductImageForBarcode(barcode, {
    name: meta?.name ?? known?.name,
    brand: meta?.brand ?? known?.brand,
    imageUrl: meta?.imageUrl,
  });

  if (meta?.name) {
    prefetchProductRecall({
      barcode,
      productName: meta.name,
      brandName: meta.brand ?? "",
    });
  }

  const identity =
    options?.curated && meta?.name?.trim() ? { barcode, name: meta.name, brand: meta.brand ?? "" } : null;

  const job = resolveCanonicalProduct(barcode, identity, { priority: true })
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, job);
}
