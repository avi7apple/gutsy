import { normalizeOffImageUrl } from "@/lib/off-image-utils";

export {
  buildOffImageUrlGuess,
  isHeuristicOffImageUrl,
  normalizeOffImageUrl,
  OFF_PRODUCT_IMAGE_FIELDS,
  pickOffImageUrl,
} from "@/lib/off-image-utils";

/** Prefetch via expo-image when running in the app; no-op in Node tests. */
export function prefetchProductImage(url: string | undefined): void {
  const normalized = normalizeOffImageUrl(url);
  if (!normalized) return;
  void import("expo-image")
    .then(({ Image }) => Image.prefetch(normalized))
    .catch(() => {
      /* Expo unavailable outside the RN runtime */
    });
}
