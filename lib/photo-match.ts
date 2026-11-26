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

/** Share of identity words the two have in common (Jaccard, with plural/prefix tolerance). */
function overlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const w of a) if ([...b].some((x) => wordsMatch(w, x))) shared++;
  return shared / (a.size + b.size - shared);
}

function brandKey(brand: string | undefined): string {
  return words(brand).join("");
}

function brandsAgree(reading: PhotoReading, hit: ProductInfo): boolean | null {
  const want = brandKey(reading.brand);
  const have = brandKey(hit.brand);
  if (!want || !have) return null;
  if (have.includes(want) || want.includes(have)) return true;
  // The brand is sometimes only in the record's name ("General Mills Cheerios").
  return brandKey(hit.name).includes(want) ? true : false;
}

/**
 * How well one search hit fits the package: overlap of identity words (brand +
 * name + flavor), plus a bonus when the brand agrees and a penalty when both
 * brands are known and differ (a store-brand copy is not the product in hand).
 */
export function scorePhotoHit(reading: PhotoReading, hit: ProductInfo): number {
  const brandWords = identityWords(reading.brand);
  const readWords = identityWords(reading.brand, reading.product_name, reading.variant);
  // The record usually repeats the brand in its name; count it once either way.
  const hitWords = identityWords(hit.brand, hit.name);
  for (const w of brandWords) if (!readWords.has(w)) readWords.add(w);
  let score = overlap(readWords, hitWords);
  const agree = brandsAgree(reading, hit);
  if (agree === true) score += 0.15;
  else if (agree === false) score -= 0.25;
  return Math.max(0, Math.min(1, score));
}

/** Rank search hits. Ties keep the search order (most-scanned first), so the common record wins. */
export function rankPhotoHits(reading: PhotoReading, hits: ProductInfo[]): PhotoMatch {
  const seen = new Set<string>();
  const scored = hits
    .filter((h) => {
      if (!h.barcode || seen.has(h.barcode)) return false;
      seen.add(h.barcode);
      return true;
    })
    .map((hit, index) => ({ hit, index, score: scorePhotoHit(reading, hit) }))
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const top = scored[0];
  const best = top && top.score >= PHOTO_MATCH_MIN ? top.hit : null;
  const others = scored
    .filter((s) => s.hit !== best && s.score >= PHOTO_CANDIDATE_MIN)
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
  const queries = photoSearchQueries(reading);
  const settled = await Promise.allSettled(queries.map((q) => searchOFFFullText(q, { pageSize: 20 })));
  const pages = settled.flatMap((r) => (r.status === "fulfilled" ? [r.value.products] : []));
  if (pages.length === 0) throw new Error("Product search failed");
  // Interleave so each search's top hits come before any search's long tail.
  const merged: ProductInfo[] = [];
  const longest = Math.max(...pages.map((p) => p.length));
  for (let i = 0; i < longest; i++) for (const page of pages) if (page[i]) merged.push(page[i]);
  return rankPhotoHits(reading, merged);
}
