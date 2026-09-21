/** Pure OFF image URL helpers — safe for Node tests (no Expo / React Native). */

/** OFF CDN host that reliably serves product images on mobile. */
export function normalizeOffImageUrl(url: string | undefined): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(
    /^https?:\/\/static\.openfoodfacts\.org\//i,
    "https://images.openfoodfacts.org/",
  );
}

/** Prefer small/thumb URLs for fast UI loads; fall back to full front image. */
export function pickOffImageUrl(product: Record<string, unknown>): string | undefined {
  const small = product.image_front_small_url;
  const thumb = product.image_front_thumb_url;
  const full = product.image_front_url;
  const generic = product.image_url;
  if (typeof small === "string" && small) return normalizeOffImageUrl(small);
  if (typeof thumb === "string" && thumb) return normalizeOffImageUrl(thumb);
  if (typeof full === "string" && full) return normalizeOffImageUrl(full);
  if (typeof generic === "string" && generic) return normalizeOffImageUrl(generic);
  return undefined;
}

/** Fields for OFF v2 product/barcode lookups (smaller payload than v0). */
export const OFF_PRODUCT_IMAGE_FIELDS =
  "code,product_name,product_name_en,product_name_imported,generic_name,generic_name_en,brands,categories,ingredients_text,ingredients_text_en,serving_size,servings_per_container,nutriments,image_front_small_url,image_front_thumb_url,image_front_url,image_url";

/** Heuristic OFF URLs without a revision segment (e.g. front_en.200.jpg) almost always 404. */
export function isHeuristicOffImageUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /\/front_[a-z]{2}\.200\.jpg$/i.test(url);
}

/** Sync fallback disabled — use fetchOffImageByBarcode / recoverProductImageUrl instead. */
export function buildOffImageUrlGuess(_barcode: string): string | undefined {
  return undefined;
}
