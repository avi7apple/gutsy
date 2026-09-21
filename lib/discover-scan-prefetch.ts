/**
 * Warm product lookup + recall caches before opening scan-result (discover taps).
 */
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import {
  getCuratedIdentityForBarcode,
  lookupProductForCuratedIdentity,
} from "@/lib/curated-product-resolve";
import { prefetchProductImageForBarcode } from "@/lib/product-image-recovery";
import { lookupProduct, warmUpConnections } from "@/lib/product-lookup";
import { prefetchProductRecall } from "@/lib/product-recalls";

const inflight = new Map<string, Promise<void>>();

export type BarcodeScanPrefetchMeta = {
  name: string;
  brand?: string;
  imageUrl?: string;
};

/** Fire-and-forget: image resolve, product lookup, recall check, connection warmup. */
export function prefetchBarcodeScan(
  barcode: string,
  meta?: BarcodeScanPrefetchMeta,
): void {
  const key = canonicalBarcodeKey(barcode);
  if (!key || inflight.has(key)) return;

  warmUpConnections();

  const identity =
    meta?.name?.trim()
      ? { barcode, name: meta.name, brand: meta.brand ?? "" }
      : getCuratedIdentityForBarcode(barcode);

  prefetchProductImageForBarcode(barcode, {
    name: meta?.name ?? identity?.name,
    brand: meta?.brand ?? identity?.brand,
    imageUrl: meta?.imageUrl,
  });

  if (meta?.name) {
    prefetchProductRecall({
      barcode,
      productName: meta.name,
      brandName: meta.brand ?? "",
    });
  }

  const job = (() => {
    if (identity) {
      return lookupProductForCuratedIdentity(identity).then(() => undefined);
    }

    return lookupProduct(barcode).then(() => undefined);
  })()
    .catch(() => undefined)
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, job);
}
