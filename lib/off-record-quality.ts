/**
 * Choosing the best product record, and the best parts of one — pure logic,
 * no network, so it can be tested in Node.
 *
 * Open Food Facts can hold several records or several versions of one record:
 * photos in different languages and sizes, names and ingredients per language.
 * Other databases (USDA, UPCitemdb) can answer the same barcode too. These
 * helpers decide, in the same way everywhere:
 *   1. a record that is English beats one that isn't,
 *   2. a record with a sharp photo beats one without,
 *   3. a richer record beats a bare one.
 */
import { languageOf, type TextLanguage } from "@/lib/english-text";
import { extractOffIngredientsWithLanguage } from "@/lib/off-ingredients";
import { pickBestFrontImage, SHARP_ENOUGH_PX } from "@/lib/off-image-utils";

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

export type OffName = { name: string; language: TextLanguage };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Edit distance, capped: enough to tell "harys" from "harrys". */
function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row.push(Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    prev = row;
  }
  return prev[b.length];
}

/** A one-word name that is just the brand ("Harys" for brand "Harrys") says nothing about the product. */
function isBrandOnly(name: string, brands: string): boolean {
  const n = norm(name);
  if (!n) return true;
  if (name.trim().split(/\s+/).length > 1) return false;
  return brands
    .split(",")
    .map((b) => norm(b))
    .some((b) => b && (b === n || b.includes(n) || n.includes(b) || (n.length >= 4 && editDistance(n, b) <= 1)));
}

/**
 * The display name of an OFF record, English first. `product_name` is in the
 * product's own language (often French), and `product_name_en` is not always
 * English either, so every candidate is checked.
 */
export function pickEnglishName(raw: Record<string, unknown>): OffName {
  const brands = String(raw.brands ?? "");
  const candidates = [raw.product_name_en, raw.product_name, raw.generic_name_en, raw.generic_name]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean)
    .map((name) => ({ name, language: languageOf(name) }));

  const english = candidates.find((c) => c.language === "en");
  if (english) return english;

  // Brand-ish names ("Nutella") are fine, but not when they've swallowed the
  // product description that a foreign-language name still carries.
  const unknown = candidates.find((c) => c.language === "unknown" && !isBrandOnly(c.name, brands));
  if (unknown) return unknown;

  const foreign = candidates.find((c) => c.language === "other");
  const brandOnly = candidates.find((c) => c.language === "unknown");
  if (foreign) return foreign;
  if (brandOnly) return brandOnly;

  const fallback = String(raw.brands ?? "").split(",")[0]?.trim() ?? "";
  return { name: fallback, language: languageOf(fallback) };
}

// ---------------------------------------------------------------------------
// Scoring a record
// ---------------------------------------------------------------------------

function hasNutrition(raw: Record<string, unknown>): boolean {
  const n = raw.nutriments as Record<string, unknown> | undefined;
  if (!n) return false;
  return ["energy-kcal_100g", "proteins_100g", "carbohydrates_100g", "fat_100g"].some((k) => n[k] != null);
}

/**
 * How good an OFF record is to show a user (higher is better). Only for
 * comparing records of the same product — never for comparing different ones.
 *
 *  photo        up to ~51   a photo at all (30), sharpness (to 15), English label (6)
 *  language     −50..+22    English name and ingredients help; foreign ones hurt a lot —
 *                           a missing photo can be recovered later, wrong-language
 *                           ingredients feed straight into the health score
 *  data         up to ~38   ingredients, nutrition, completeness, how often it's scanned, US market
 */
export function scoreOffRecord(raw: Record<string, unknown>): number {
  let score = 0;

  const image = pickBestFrontImage(raw);
  if (image) {
    score += 30;
    const side = image.width && image.height ? Math.min(image.width, image.height) : undefined;
    score += side === undefined ? 7 : (Math.min(side, 1000) / 1000) * 15;
    if (image.lang === "en") score += 6;
    if (side !== undefined && side < SHARP_ENOUGH_PX) score -= 4;
  }

  const name = pickEnglishName(raw);
  score += name.language === "en" ? 12 : name.language === "unknown" ? 4 : -25;

  const ingredients = extractOffIngredientsWithLanguage(raw);
  if (ingredients) {
    score += 8;
    score += ingredients.language === "en" ? 10 : ingredients.language === "unknown" ? 3 : -25;
  }

  if (hasNutrition(raw)) score += 6;
  if (typeof raw.completeness === "number") score += raw.completeness * 10;
  if (typeof raw.unique_scans_n === "number") score += Math.min(Math.log10(raw.unique_scans_n + 1), 3) * 2;
  const countries = Array.isArray(raw.countries_tags) ? raw.countries_tags.map(String) : [];
  if (countries.includes("en:united-states")) score += 5;

  return score;
}

/**
 * Among search hits, pick the best record. Name similarity decides which hits
 * are "the same product" (anything within `tolerance` of the best match); among
 * those, the highest-quality record wins. A better-looking record of a
 * different product never beats the right product.
 */
export function pickBestHit<T>(
  hits: T[],
  nameSimilarity: (hit: T) => number,
  quality: (hit: T) => number,
  tolerance = 0.08,
): T | null {
  if (hits.length === 0) return null;
  const sims = hits.map(nameSimilarity);
  const top = Math.max(...sims);
  let best: { hit: T; quality: number } | null = null;
  hits.forEach((hit, i) => {
    if (sims[i] < top - tolerance) return;
    const q = quality(hit);
    if (!best || q > best.quality) best = { hit, quality: q };
  });
  return (best as { hit: T } | null)?.hit ?? null;
}

// ---------------------------------------------------------------------------
// Merging answers from different databases
// ---------------------------------------------------------------------------

/** The slice of a product record these helpers need (ProductInfo satisfies it). */
export type SourcedProduct = {
  name: string;
  ingredients?: string;
  imageUrl?: string;
  /** Short side of the original photo in pixels, when known (Open Food Facts only). */
  imageMinSide?: number;
  imageLang?: string;
  source: string;
};

/**
 * Overall language of a record's text. A foreign name makes the record foreign
 * (it's what the user reads first); otherwise a foreign ingredient list does.
 */
export function productTextLanguage(p: Pick<SourcedProduct, "name" | "ingredients">): TextLanguage {
  const name = languageOf(p.name);
  const ingredients = languageOf(p.ingredients);
  if (name === "other" || ingredients === "other") return "other";
  if (name === "en" || ingredients === "en") return "en";
  return "unknown";
}

/**
 * Which of several answers should supply the name, brand and nutrition.
 * Order is the caller's preference (Open Food Facts first); only a clearly
 * non-English record gets passed over for one that isn't.
 */
export function pickPrimaryIndex(products: Pick<SourcedProduct, "name" | "ingredients">[]): number {
  const firstReadable = products.findIndex((p) => productTextLanguage(p) !== "other");
  return firstReadable === -1 ? 0 : firstReadable;
}

/**
 * True when an Open Food Facts record needs nothing from another database: readable,
 * with ingredients and the nutrition we score. Merging a second ingredient list into
 * one that's already complete only repeats ingredients (and moved the score by a point
 * or two), and products from the shared cache never had one merged in.
 */
export function standsAlone(
  p: Pick<SourcedProduct, "name" | "ingredients"> & {
    nutrition?: { calories?: number; protein_g?: number; carbs_g?: number; fat_g?: number; sugar_g?: number; sodium_mg?: number };
  },
): boolean {
  const n = p.nutrition ?? {};
  return (
    Boolean(p.name.trim() && p.ingredients?.trim()) &&
    productTextLanguage(p) !== "other" &&
    [n.calories, n.protein_g, n.carbs_g, n.fat_g, n.sugar_g, n.sodium_mg].every(
      (v) => typeof v === "number" && Number.isFinite(v),
    )
  );
}

/**
 * Merge two ingredient lists — but never mix languages. When one list is
 * English and the other isn't, only the English one is used.
 */
export function chooseIngredients(
  primary: string | undefined,
  secondary: string | undefined,
  merge: (a?: string, b?: string) => string | undefined,
): string | undefined {
  const p = primary?.trim();
  const s = secondary?.trim();
  if (!p && !s) return undefined;
  if (!p) return s;
  if (!s) return p;
  const lp = languageOf(p);
  const ls = languageOf(s);
  if (lp === "other" && ls !== "other") return s;
  if (ls === "other" && lp !== "other") return p;
  return merge(p, s);
}

export type ChosenImage = { url: string; lang?: string; minSide?: number };

/**
 * Pick the product photo across every database that answered. Open Food Facts
 * first (sharp and English preferred, soft ones last); retailer-database
 * photos are used when Open Food Facts has none or only a blurry one.
 */
export function chooseBestImage(products: SourcedProduct[]): ChosenImage | undefined {
  let best: { image: ChosenImage; rank: number } | undefined;
  products.forEach((p, order) => {
    if (!p.imageUrl) return;
    const isOff = p.source === "openfoodfacts";
    const known = p.imageMinSide !== undefined;
    const sharp = !known || (p.imageMinSide as number) >= SHARP_ENOUGH_PX;
    // 3 = sharp OFF photo, 2 = other database, 1 = soft OFF photo.
    let rank = isOff ? (sharp ? 3 : 1) : 2;
    if (isOff && sharp && p.imageLang === "en") rank += 0.5;
    rank -= order * 0.001; // earlier answers win ties
    if (!best || rank > best.rank) {
      best = { image: { url: p.imageUrl, lang: p.imageLang, minSide: p.imageMinSide }, rank };
    }
  });
  return (best as { image: ChosenImage } | undefined)?.image;
}

