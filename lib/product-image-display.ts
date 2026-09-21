/**
 * Sync product image pickers for display — no Expo / network deps (Node-test safe).
 */

import { getDiscoverCategoryCuratedByBarcode } from "@/lib/discover-category-seeds";
import { isHeuristicOffImageUrl, normalizeOffImageUrl } from "@/lib/off-image-utils";

export function isGoodOffImageUrl(url?: string): boolean {
  const trimmed = normalizeOffImageUrl(url);
  return !!trimmed && !isHeuristicOffImageUrl(trimmed);
}

/** Pick the first usable product image from candidates. */
export function pickBestAlternativeImage(
  ...candidates: (string | undefined)[]
): string | undefined {
  for (const url of candidates) {
    const normalized = normalizeOffImageUrl(url);
    if (isGoodOffImageUrl(normalized)) return normalized!;
  }
  return undefined;
}

export function getCuratedSeedImageUrl(barcode?: string): string | undefined {
  if (!barcode) return undefined;
  return normalizeOffImageUrl(getDiscoverCategoryCuratedByBarcode(barcode)?.imageUrl);
}
