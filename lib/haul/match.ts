import type { ProductInfo } from "@/lib/product-lookup";

const STOPWORDS = new Set([
  "the", "and", "with", "for", "from", "of", "in", "a", "an", "organic", "original", "classic",
]);

export function matchTokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

/**
 * The food database search is fuzzy and will happily return *something*. We'd
 * rather leave an item unscored than put a wrong score on a user's card, so
 * require the result to actually look like the product we asked for.
 */
export function isConfidentMatch(query: { name: string; brand: string | null }, product: ProductInfo): boolean {
  const haystack = new Set(matchTokens(`${product.name} ${product.brand ?? ""}`));
  const nameTokens = matchTokens(query.name);
  if (nameTokens.length === 0) return false;

  const hits = nameTokens.filter((t) => haystack.has(t)).length;
  if (hits / nameTokens.length < 0.6) return false;

  if (query.brand) {
    const brandTokens = matchTokens(query.brand);
    if (brandTokens.length > 0 && !brandTokens.some((t) => haystack.has(t))) return false;
  }
  return true;
}
