/** Pure OFF image URL helpers — safe for Node tests (no Expo / React Native). */
import { noteUpload } from "@/lib/photo-uploads";

/** OFF CDN host that reliably serves product images on mobile. */
export function normalizeOffImageUrl(url: string | undefined): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(
    /^https?:\/\/static\.openfoodfacts\.org\//i,
    "https://images.openfoodfacts.org/",
  );
}

export type OffFrontImage = {
  /** The 400px "display" version — sharp at card size without a big download. */
  url: string;
  /** Language of the photo's label ("en", "fr"…), when Open Food Facts says. */
  lang?: string;
  /** Pixel size of the original upload, when the record carries `images`. */
  width?: number;
  height?: number;
};

/** An original smaller than this is blown up when shown at 400px — it looks soft. */
export const SHARP_ENOUGH_PX = 400;

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function frontImageCandidates(product: Record<string, unknown>): OffFrontImage[] {
  const display = asRecord(asRecord(asRecord(product.selected_images)?.front)?.display) ?? {};
  const images = asRecord(product.images) ?? {};
  const out: OffFrontImage[] = [];
  for (const [lang, rawUrl] of Object.entries(display)) {
    const url = typeof rawUrl === "string" ? normalizeOffImageUrl(rawUrl) : undefined;
    if (!url || isHeuristicOffImageUrl(url)) continue;
    const full = asRecord(asRecord(asRecord(images[`front_${lang}`])?.sizes)?.full);
    const width = typeof full?.w === "number" ? full.w : undefined;
    const height = typeof full?.h === "number" ? full.h : undefined;
    out.push({ url, lang, width, height });
  }
  if (out.length === 0) out.push(...searchEngineFrontImages(product));
  return out;
}

/** Open Food Facts' photo folder for a barcode: 0016000275645 → 001/600/027/5645. */
export function offImageFolder(code: string): string | undefined {
  const digits = code.replace(/\D/g, "");
  if (!digits) return undefined;
  if (digits.length <= 8) return digits;
  return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d+)$/, "$1/$2/$3/$4");
}

/**
 * Search-a-licious (since Nov 2026) returns no photo URLs, only
 * `images.selected.front.<lang> = { rev, sizes.full }`. The 400px URL is built
 * from the barcode folder and the revision.
 */
function searchEngineFrontImages(product: Record<string, unknown>): OffFrontImage[] {
  const front = asRecord(asRecord(asRecord(product.images)?.selected)?.front) ?? {};
  const folder = offImageFolder(String(product.code ?? ""));
  if (!folder) return [];
  const out: OffFrontImage[] = [];
  for (const [lang, raw] of Object.entries(front)) {
    const entry = asRecord(raw);
    const rev = entry?.rev;
    if (!/^[a-z]{2,3}$/.test(lang) || (typeof rev !== "number" && typeof rev !== "string")) continue;
    const full = asRecord(asRecord(entry?.sizes)?.full);
    out.push({
      url: `https://images.openfoodfacts.org/images/products/${folder}/front_${lang}.${rev}.400.jpg`,
      lang,
      width: typeof full?.w === "number" ? full.w : undefined,
      height: typeof full?.h === "number" ? full.h : undefined,
    });
  }
  return out;
}

const minSide = (i: OffFrontImage) => (i.width && i.height ? Math.min(i.width, i.height) : undefined);
const area = (i: OffFrontImage) => (i.width && i.height ? i.width * i.height : 0);

/**
 * Choose the best front photo from one Open Food Facts record.
 *
 * Records often hold several front photos, one per label language, at very
 * different sizes. We take the English one unless it is too small to look
 * sharp (then the biggest original wins); a photo of unknown size counts as
 * fine. Records without `selected_images` fall back to the 400px
 * `image_front_url` — never the 200px version when a 400px exists.
 */
export function pickBestFrontImage(product: Record<string, unknown>): OffFrontImage | undefined {
  const best = chooseFrontImage(product);
  // The record says which upload the photo is: remembered, so it can load faster.
  if (best) noteUpload(best.url, product.images);
  return best;
}

function chooseFrontImage(product: Record<string, unknown>): OffFrontImage | undefined {
  const candidates = frontImageCandidates(product);
  if (candidates.length > 0) {
    const sharp = (i: OffFrontImage) => (minSide(i) ?? SHARP_ENOUGH_PX) >= SHARP_ENOUGH_PX;
    const byArea = (a: OffFrontImage, b: OffFrontImage) => area(b) - area(a);
    const english = candidates.filter((i) => i.lang === "en").sort(byArea);

    const englishSharp = english.find(sharp);
    if (englishSharp) return englishSharp;

    // No usable English photo. The product's own-language photo matches its
    // name and ingredients; otherwise the biggest original, whatever language.
    const ownLanguage = typeof product.lang === "string" ? product.lang : undefined;
    const own = candidates.filter((i) => i.lang === ownLanguage && sharp(i)).sort(byArea)[0];
    const fallback = own ?? [...candidates].sort(byArea)[0];

    // A merely-soft English photo still beats a foreign one of similar size.
    if (english[0] && area(english[0]) >= area(fallback) * 0.5) return english[0];
    return fallback;
  }

  for (const key of ["image_front_url", "image_url", "image_front_small_url", "image_front_thumb_url"]) {
    const value = product[key];
    const url = typeof value === "string" && value ? normalizeOffImageUrl(value) : undefined;
    if (url && !isHeuristicOffImageUrl(url)) return { url };
  }
  return undefined;
}

/** Best front-photo URL for a record, or undefined when it has none. */
export function pickOffImageUrl(product: Record<string, unknown>): string | undefined {
  return pickBestFrontImage(product)?.url;
}

/** Fields for OFF v2 product/barcode lookups (smaller payload than v0). */
export const OFF_PRODUCT_IMAGE_FIELDS =
  "code,lang,product_name,product_name_en,product_name_imported,generic_name,generic_name_en,brands,categories,ingredients_text,ingredients_text_en,serving_size,servings_per_container,nutriments,selected_images,image_front_small_url,image_front_thumb_url,image_front_url,image_url";

/**
 * Single-barcode lookups also ask for `images` (original sizes, 6–25 KB for one
 * product) so we can judge photo quality. Never use this for list searches.
 */
export const OFF_BARCODE_FIELDS = `${OFF_PRODUCT_IMAGE_FIELDS},images,completeness,unique_scans_n,countries_tags`;

/**
 * Packaging, asked for on barcode lookups by the phone and by the shared server cache
 * (supabase/functions/off-product-cache/packaging.ts). Not part of OFF_BARCODE_FIELDS:
 * that list is the cache's key, and changing it cuts off installed copies of the app.
 */
export const OFF_PACKAGING_FIELDS = "packaging_tags,packaging_materials_tags";

/** Heuristic OFF URLs without a revision segment (e.g. front_en.200.jpg) almost always 404. */
export function isHeuristicOffImageUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /\/front_[a-z]{2}\.200\.jpg$/i.test(url);
}

/** Sync fallback disabled — use fetchOffImageByBarcode / recoverProductImageUrl instead. */
export function buildOffImageUrlGuess(_barcode: string): string | undefined {
  return undefined;
}
