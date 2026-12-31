import { normalizeOffImageUrl } from "@/lib/off-image-utils";

export {
  buildOffImageUrlGuess,
  isHeuristicOffImageUrl,
  normalizeOffImageUrl,
  OFF_BARCODE_FIELDS,
  OFF_PACKAGING_FIELDS,
  OFF_PRODUCT_IMAGE_FIELDS,
  pickBestFrontImage,
  pickOffImageUrl,
  SHARP_ENOUGH_PX,
  type OffFrontImage,
} from "@/lib/off-image-utils";

/** Load a photo ahead of time in the app (lib/product-photos.ts); no-op in Node tests. */
export function prefetchProductImage(url: string | undefined): void {
  const normalized = normalizeOffImageUrl(url);
  if (!normalized) return;
  void import("@/lib/product-photos")
    .then(({ prefetchProductPhoto }) => prefetchProductPhoto(normalized))
    .catch(() => {
      /* Expo unavailable outside the RN runtime */
    });
}
