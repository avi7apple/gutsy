/**
 * Many generated alternative seeds are placeholders that can never resolve to
 * a real product. Barcodes:
 *  - GS1 prefix 20–29 (13 digits): reserved for in-store/internal use.
 *  - 85001323xxxx: a sequential block used as filler during seed generation.
 *  - 1000000000xxx: another generated filler block.
 * Names: generator templates like "driedFruit Conventional Product" or
 * "Organic bbqSauce" (a camelCase category key standing in for a product).
 */
export function isPlaceholderSeedBarcode(barcode: string | null | undefined): boolean {
  const digits = (barcode ?? "").replace(/\D/g, "");
  if (!digits) return true;
  if (/^2\d{12}$/.test(digits)) return true;
  if (/^85001323\d{4}$/.test(digits)) return true;
  if (/^1000000000\d{3}$/.test(digits)) return true;
  return false;
}

const TEMPLATE_NAME = /\b(?:conventional|better[\s_-]?for[\s_-]?you)\s+product\b/i;
/** A camelCase token (e.g. "bbqSauce", "driedFruit") never appears in a real product name. */
const CAMEL_CASE_KEY = /\b[a-z]+[A-Z][a-zA-Z]*\b/;

export function isPlaceholderSeedName(name: string | null | undefined): boolean {
  const n = (name ?? "").trim();
  if (!n) return true;
  return TEMPLATE_NAME.test(n) || CAMEL_CASE_KEY.test(n);
}

export function isPlaceholderSeed(seed: { barcode?: string | null; name?: string | null }): boolean {
  return isPlaceholderSeedBarcode(seed.barcode) || isPlaceholderSeedName(seed.name);
}
