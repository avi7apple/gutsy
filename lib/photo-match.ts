import { searchOFFFullText, searchTagToText } from "@/lib/product-lookup";
import type { ProductInfo } from "@/lib/product-lookup";

/**
 * Instant photo scan: turn what the camera read off a package (name, brand,
 * flavor) into a real US product record with a barcode, so the rest of the
 * scan runs exactly like a barcode scan.
 */

export type PhotoReading = {
  product_name: string;
  brand?: string;
  /** Flavor / variety as printed, e.g. "Peanut Butter Dark Chocolate". */
  variant?: string;
};

export type PhotoMatch = {
  best: ProductInfo | null;
  /** Next most likely products, for "Not this product?". Never includes `best`. */
  others: ProductInfo[];
};

/** Below this, a hit is a different product — show nothing rather than a guess. */
export const PHOTO_MATCH_MIN = 0.45;
/** Lower bar for the "Not this product?" list. */
const PHOTO_CANDIDATE_MIN = 0.25;
const MAX_OTHERS = 3;

/**
 * Words that describe the kind of product rather than which one it is. A
 * record named "Cheerios Oat Cereal" is still plain Cheerios; "Multi Grain"
 * is what makes a different product.
 */
const GENERIC_WORDS = new Set(
  (
    "the and with of in a an for by from brand brands flavor flavored flavour original classic real natural " +
    "naturally family size pack value net wt oz fl ct count each serving servings cereal cereals chip chips " +
    "cracker crackers cookie cookies snack snacks bar bars drink drinks beverage beverages soda sodas juice " +
    "sauce candy candies yogurt yoghurt product products food foods made"
  ).split(" "),
);

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function words(text: string | undefined): string[] {
  return searchTagToText(text ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(stem);
}

/** The words that identify a product, without the generic ones (unless that's all there is). */
export function identityWords(...parts: (string | undefined)[]): Set<string> {
  const all = parts.flatMap(words);
  const specific = all.filter((w) => !GENERIC_WORDS.has(w));
  return new Set(specific.length > 0 ? specific : all);
}

function wordsMatch(a: string, b: string): boolean {
  return a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)));
}

/**
 * How well a record's words fit the package's words (1 = same words). A word
 * on the record that isn't on the package ("Baked" Cheetos, "Multi Grain"
 * Cheerios) means a different product, so it costs a full point; a package
 * word the record leaves out ("cheese" on Cheetos Crunchy) is usually just
 * description, so it costs half.
 */
function overlap(pkg: Set<string>, record: Set<string>): number {
  if (pkg.size === 0 || record.size === 0) return 0;
  let shared = 0;
  for (const w of pkg) if ([...record].some((x) => wordsMatch(w, x))) shared++;
  const extra = [...record].filter((x) => ![...pkg].some((w) => wordsMatch(w, x))).length;
  const missing = pkg.size - shared;
  return shared / (shared + 0.5 * missing + extra);
}

function brandKey(brand: string | undefined): string {
  return words(brand).join("");
}

/**
 * true: same maker. Also true when the record's brand is a sub-brand named on
 * the package ("Goldfish" records for a Pepperidge Farm Goldfish box).
 */
function brandsAgree(reading: PhotoReading, hit: ProductInfo): boolean | null {
  const want = brandKey(reading.brand);
  const have = brandKey(hit.brand);
  if (!want || !have) return null;
  if (have.includes(want) || want.includes(have)) return true;
  // The brand is sometimes only in the record's name ("General Mills Cheerios").
  if (brandKey(hit.name).includes(want)) return true;
  return brandKey(`${reading.product_name} ${reading.variant ?? ""}`).includes(have);
}

/**
 * How well one search hit fits the package: overlap of identity words (brand +
 * name + flavor), plus a bonus when the brand agrees and a penalty when both
 * brands are known and differ (a store-brand copy is not the product in hand).
 * When the brands agree, the brand words may also be left out on both sides,
 * so a record filed under a sub-brand isn't marked down for not repeating the maker.
 */
export function scorePhotoHit(reading: PhotoReading, hit: ProductInfo): number {
  const brandWords = identityWords(reading.brand);
  const readWords = identityWords(reading.brand, reading.product_name, reading.variant);
  // The record usually repeats the brand in its name; count it once either way.
  const hitWords = identityWords(hit.brand, hit.name);
  for (const w of brandWords) if (!readWords.has(w)) readWords.add(w);
  let score = overlap(readWords, hitWords);
  const agree = brandsAgree(reading, hit);
  if (agree === true) {
    const makerWords = new Set([...brandWords, ...identityWords(hit.brand)]);
    const without = (set: Set<string>) => new Set([...set].filter((w) => !makerWords.has(w)));
    const nameOnly = identityWords(reading.product_name, reading.variant);
    score = Math.max(score, overlap(without(nameOnly), without(identityWords(hit.name)))) + 0.15;
  } else if (agree === false) score -= 0.25;
  return Math.max(0, Math.min(1, score));
}

/**
 * A record good enough to show as "the product": its own package photo and a
 * brand. Open Food Facts holds many bare copies of popular products (old
 * imports with no photo, no brand, never scanned) that match the name just as well.
 */
export function isShowableRecord(hit: ProductInfo): boolean {
  return Boolean(hit.imageUrl?.trim() && hit.brand?.trim());
}

/**
 * Rank search hits. Best match first; among equally good matches the record
 * more people scanned wins (the common package, not a one-off upload). Only
 * showable records are picked; bare copies can still be offered as "others"
 * when nothing better fits.
 */
export function rankPhotoHits(reading: PhotoReading, hits: ProductInfo[]): PhotoMatch {
  const seen = new Set<string>();
  const scored = hits
    .filter((h) => {
      if (!h.barcode || seen.has(h.barcode)) return false;
      seen.add(h.barcode);
      return true;
    })
    .map((hit, index) => ({ hit, index, score: scorePhotoHit(reading, hit), showable: isShowableRecord(hit) }))
    .sort((a, b) => b.score - a.score || (b.hit.scans ?? 0) - (a.hit.scans ?? 0) || a.index - b.index);

  const pick = scored.find((s) => s.showable && s.score >= PHOTO_MATCH_MIN);
  const best = pick?.hit ?? null;
  const others = scored
    .filter((s) => s.hit !== best && s.score >= PHOTO_CANDIDATE_MIN)
    .sort((a, b) => Number(b.showable) - Number(a.showable))
    .slice(0, MAX_OTHERS)
    .map((s) => s.hit);
  return { best, others };
}

/**
 * The searches to run for one package. The engine needs every word to match
 * and doesn't search the brand field, so: the name with its flavor, the name
 * alone, and brand + name (records often repeat the brand in the name).
 */
export function photoSearchQueries(reading: PhotoReading): string[] {
  const name = reading.product_name.trim();
  const brand = reading.brand?.trim() ?? "";
  const variant = reading.variant?.trim() ?? "";
  const lower = (s: string) => s.toLowerCase();
  const queries = [
    variant && !lower(name).includes(lower(variant)) ? `${name} ${variant}` : "",
    name,
    brand && !lower(name).includes(lower(brand)) ? `${brand} ${name}` : "",
  ];
  return [...new Set(queries.map((q) => q.replace(/\s+/g, " ").trim().slice(0, 80)).filter(Boolean))];
}

/** Search the US market for the package. All searches run at once; one round trip. */
export async function findUsProductForPhoto(reading: PhotoReading): Promise<PhotoMatch> {
  if (!reading.product_name.trim()) return { best: null, others: [] };
  return rankPhotoHits(reading, await searchPhotoHits(photoSearchQueries(reading)));
}

/**
 * Run these searches at once and merge the hits, each search's top hits before
 * any search's long tail. Throws only when every search failed.
 */
export async function searchPhotoHits(queries: string[]): Promise<ProductInfo[]> {
  if (queries.length === 0) return [];
  const settled = await Promise.allSettled(queries.map((q) => searchOFFFullText(q, { pageSize: 20 })));
  const pages = settled.flatMap((r) => (r.status === "fulfilled" ? [r.value.products] : []));
  if (pages.length === 0) throw new Error("Product search failed");
  const merged: ProductInfo[] = [];
  const longest = Math.max(...pages.map((p) => p.length));
  for (let i = 0; i < longest; i++) for (const page of pages) if (page[i]) merged.push(page[i]);
  return merged;
}
