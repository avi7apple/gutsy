// Shared by the swap-search-cache Edge Function and the app's tests (no imports).
//
// OFF search rows are ~50 KB each; the app reads only these keys from them
// (lib/product-lookup.ts offHitToProductInfo, pickEnglishName, the ingredient
// picker and the market filter). Ingredient text comes in per-language keys
// (ingredients_text_fr, …), which OFF's `fields=` can't select by pattern, so
// the server fetches whole rows and trims them here.

const KEEP_EXACT = new Set([
  "_id",
  "code",
  "lang",
  "lc",
  "brands",
  "categories",
  "serving_size",
  "servings_per_container",
  "quantity",
  "countries",
  "countries_tags",
  "unique_scans_n",
  "completeness",
  "image_front_url",
  "image_url",
  "image_front_small_url",
  "image_front_thumb_url",
]);
const KEEP_PREFIX = ["product_name", "generic_name", "ingredients_text"];

/** The nutriments the app's search mapper reads (per 100 g, then per serving). */
const NUTRIMENT_KEYS = [
  "energy-kcal_100g",
  "energy-kcal",
  "energy_100g",
  "energy",
  "proteins_100g",
  "proteins",
  "carbohydrates_100g",
  "carbohydrates",
  "fat_100g",
  "fat",
  "fiber_100g",
  "fiber",
  "sugars_100g",
  "sugars",
  "sodium_100g",
  "sodium",
  "saturated-fat_100g",
  "saturated-fat",
];

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : undefined);

/** Ingredient tree: only text, id, percent and sub-ingredients (2 levels are read). */
function trimIngredients(nodes: unknown, depth = 0): unknown[] | undefined {
  if (!Array.isArray(nodes)) return undefined;
  return nodes.map((n) => {
    const node = asObj(n) ?? {};
    const out: Obj = {};
    for (const k of ["text", "id", "percent", "percent_estimate"]) if (node[k] !== undefined) out[k] = node[k];
    if (depth < 2 && Array.isArray(node.ingredients)) out.ingredients = trimIngredients(node.ingredients, depth + 1);
    return out;
  });
}

/** Front photos only: original sizes per language, and the search-engine "selected" entry. */
function trimImages(images: unknown): Obj | undefined {
  const all = asObj(images);
  if (!all) return undefined;
  const out: Obj = {};
  for (const [key, value] of Object.entries(all)) {
    if (!/^front_[a-z]{2,3}$/.test(key)) continue;
    const full = asObj(asObj(asObj(value)?.sizes)?.full);
    if (full) out[key] = { sizes: { full: { w: full.w, h: full.h } } };
  }
  const front = asObj(asObj(all.selected)?.front);
  if (front) {
    const slim: Obj = {};
    for (const [lang, value] of Object.entries(front)) {
      const entry = asObj(value);
      const full = asObj(asObj(entry?.sizes)?.full);
      slim[lang] = { rev: entry?.rev, sizes: full ? { full: { w: full.w, h: full.h } } : undefined };
    }
    out.selected = { front: slim };
  }
  return out;
}

/** US only for now (lib/market.ts): a row whose country list leaves out the US is never shown. */
const MARKET_COUNTRY_TAG = "en:united-states";

/** Trimmed copy of one OFF search row, or null if it isn't a product the app could show. */
export function trimSwapSearchRow(row: unknown): Obj | null {
  const src = asObj(row);
  if (!src) return null;
  const tags = src.countries_tags;
  if (Array.isArray(tags) && tags.length > 0 && !tags.map((t) => String(t).toLowerCase()).includes(MARKET_COUNTRY_TAG)) {
    return null;
  }
  const out: Obj = {};
  for (const [key, value] of Object.entries(src)) {
    if (KEEP_EXACT.has(key) || KEEP_PREFIX.some((p) => key.startsWith(p))) out[key] = value;
  }
  if (!out.code && !out._id) return null;
  const nutriments = asObj(src.nutriments);
  if (nutriments) {
    const n: Obj = {};
    for (const k of NUTRIMENT_KEYS) if (nutriments[k] !== undefined) n[k] = nutriments[k];
    out.nutriments = n;
  }
  const ingredients = trimIngredients(src.ingredients);
  if (ingredients) out.ingredients = ingredients;
  const images = trimImages(src.images);
  if (images) out.images = images;
  const display = asObj(asObj(asObj(src.selected_images)?.front)?.display);
  if (display) out.selected_images = { front: { display } };
  return out;
}

/**
 * The CGI search URL a swap search key stands for. Must build the same query as
 * searchOFFByTerm / searchOFFByCategory with the swap search options (us host, CGI).
 */
export const SWAP_SEARCH_PAGE_SIZE = 24;

export function swapSearchUrl(key: string): string | null {
  const m = /^(term|cat):(.+)$/.exec(key);
  if (!m) return null;
  const base = "https://us.openfoodfacts.org/cgi/search.pl";
  const tail = `&action=process&json=1&page=1&page_size=${SWAP_SEARCH_PAGE_SIZE}`;
  if (m[1] === "term") {
    const term = m[2].trim().slice(0, 80);
    if (!term) return null;
    return `${base}?search_terms=${encodeURIComponent(term)}${tail}`;
  }
  const slug = m[2].trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
  if (!slug) return null;
  return `${base}?tagtype_0=categories&tag_contains_0=contains&tag_0=${encodeURIComponent(slug)}${tail}`;
}

/** Keys the server accepts: "term:<words>" or "cat:<slug>", lowercase. Same pattern as lib/swap-search-key.ts. */
export function isValidSwapSearchKey(key: unknown): key is string {
  return typeof key === "string" && key.length <= 90 && /^(term:[a-z0-9 '&.,+-]{2,80}|cat:[a-z0-9:_-]{2,80})$/.test(key);
}
