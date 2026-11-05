/**
 * Matching a recall to an Open Food Facts search hit — pure logic, no network.
 *
 * The goal is the *exact* product: for "28 oz. Gatorade Lemon Lime, …" we want
 * Gatorade's lemon-lime bottle, not Gatorade powder, and never another brand's
 * lemon-lime. A wrong photo on a recall is worse than none, so every rule below
 * errs toward "no match".
 */

const STOP_WORDS = new Set([
  "the", "and", "with", "for", "from", "oz", "fl", "lb", "lbs", "net", "wt", "pack", "count", "ct",
  "bag", "box", "jar", "bottle", "can", "case", "per", "each", "brand", "inc", "llc", "product", "products",
  "packaged", "keep", "refrigerated", "plastic", "container", "upc",
]);

/** Ways a product is sold. A hit in a different form isn't the recalled item. */
const FORM_WORDS = new Set([
  "powder", "mix", "concentrate", "syrup", "packet", "packets", "sticks", "capsules", "tablets", "gummies",
  "cereal", "bar", "bars", "chews", "drops", "sauce", "seasoning", "kit", "pods", "cups", "kcup",
]);

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z\s']/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/'s$|'/g, ""))
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

/** Product-name part of an FDA description, before packaging/ingredient detail. */
export function productName(description: string): string {
  // Not split on ". " — descriptions often start "28 oz. Gatorade Lemon Lime…".
  return (description.split(/ingredients?\s*:|;|,\s*packaged|\bpackaged\b/i)[0] ?? "").slice(0, 120);
}

export type NameSearchHit = {
  product_name?: string;
  brands?: string[] | string;
  image_front_url?: string;
  image_front_small_url?: string;
};

/** The words the search should use, or null when the recall is too vague to match safely. */
export function searchTermsFor(brand: string, description: string): { brandWords: string[]; productWords: string[] } | null {
  const brandWords = words(brand);
  if (brandWords.length === 0) return null;
  const productWords = [...new Set(words(productName(description)).filter((w) => !brandWords.includes(w)))];
  return productWords.length >= 2 ? { brandWords, productWords } : null;
}

/**
 * Pick the photo of the best-matching hit, or null.
 *  - the brand must be the record's *brand* (a brand word appearing only in
 *    another brand's product name doesn't count) — unless the record lists no
 *    brand at all, then the product name must carry it;
 *  - at least two product words must match; the hit sharing the most wins;
 *  - a hit sold in a form the recall doesn't mention (powder vs bottles) is out.
 */
export function pickNameSearchHit(brand: string, description: string, hits: NameSearchHit[]): string | null {
  const terms = searchTermsFor(brand, description);
  if (!terms) return null;
  const recallWords = new Set(words(productName(description)));

  let best: { shared: number; url: string } | null = null;
  for (const hit of hits) {
    const url = hit.image_front_url || hit.image_front_small_url;
    if (!url || !hit.product_name) continue;

    const hitBrand = Array.isArray(hit.brands) ? hit.brands.join(" ") : (hit.brands ?? "");
    const brandText = words(hitBrand);
    const nameText = words(hit.product_name);
    const sameBrand =
      brandText.length > 0
        ? terms.brandWords.every((w) => brandText.includes(w))
        : terms.brandWords.every((w) => nameText.includes(w));
    if (!sameBrand) continue;

    const wrongForm = nameText.some((w) => FORM_WORDS.has(w) && !recallWords.has(w));
    if (wrongForm) continue;

    const shared = terms.productWords.filter((w) => nameText.includes(w) || brandText.includes(w)).length;
    if (shared < 2) continue;
    if (!best || shared > best.shared) best = { shared, url };
  }
  return best?.url ?? null;
}
