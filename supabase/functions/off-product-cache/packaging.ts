// Packaging, stored with every product but not named in the row's `fields`: installed
// copies of the app only read rows whose `fields` equals their own list, so adding to
// that list would cut them off from the cache.

export const PACKAGING_FIELDS = "packaging_tags,packaging_materials_tags";

type Product = Record<string, unknown>;

/** OFF leaves packaging_tags out when it has none. Store [], so we know it was asked for. */
export function markPackagingAsked(product: Product): Product {
  return Array.isArray(product.packaging_tags) ? product : { ...product, packaging_tags: [] };
}

/** False for a product stored before packaging was asked for: it should be fetched again. */
export function packagingWasAsked(product: Product): boolean {
  return Array.isArray(product.packaging_tags);
}
