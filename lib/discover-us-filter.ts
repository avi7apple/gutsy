import type { ProductInfo } from "@/lib/product-lookup";

/** Arabic, Hebrew, Cyrillic, CJK, Thai, etc. */
const NON_LATIN_SCRIPT =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\u0590-\u05FF\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\u0900-\u097F\u0E00-\u0E7F]/;

/** GS1 prefixes that are clearly outside US retail (EAN-13 / UPC check digit stripped). */
const NON_US_GS1_PREFIX =
  /^(?:501|500|400|401|300|301|303|800|801|840|869|890|893|899|471|490|880|885|955|977|570|590|600|611|628|729|750|780|789|850|880|885|890|893|899|930|940|950|955|977)/;

function normalizeBarcode(value: string): string {
  return String(value || "").replace(/\D/g, "");
}

function latinLetterRatio(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const latin = (trimmed.match(/[A-Za-z]/g) ?? []).length;
  return latin / trimmed.length;
}

function gs1Prefix(digits: string): string {
  if (digits.length >= 13) return digits.slice(0, 3);
  if (digits.length >= 12) return digits.slice(0, 3);
  return digits.padStart(12, "0").slice(0, 3);
}

function looksLikeUsRetailBarcode(barcode: string): boolean {
  const digits = normalizeBarcode(barcode);
  if (digits.length < 8 || digits.length > 14) return false;
  const prefix = gs1Prefix(digits);
  if (NON_US_GS1_PREFIX.test(prefix)) return false;
  if (digits.length === 12) return true;
  if (digits.length === 13 && digits.startsWith("0")) return true;
  if (digits.length >= 8 && digits.length < 12) return true;
  return false;
}

function rawCountriesTags(raw: Record<string, unknown> | undefined): string[] {
  if (!raw) return [];
  const tags = raw.countries_tags;
  if (!Array.isArray(tags)) return [];
  return tags.map((t) => String(t).toLowerCase());
}

function isUnitedStatesTagged(raw: Record<string, unknown> | undefined): boolean {
  const tags = rawCountriesTags(raw);
  if (tags.length === 0) return false;
  return tags.some(
    (t) =>
      t.includes("united-states") ||
      t.includes("en:us") ||
      t === "us" ||
      t.endsWith(":united-states"),
  );
}

function isExplicitlyNonUs(raw: Record<string, unknown> | undefined): boolean {
  const tags = rawCountriesTags(raw);
  if (tags.length === 0) return false;
  if (isUnitedStatesTagged(raw)) return false;
  return tags.every(
    (t) =>
      !t.includes("united-states") &&
      !t.includes("en:us") &&
      (t.includes("france") ||
        t.includes("morocco") ||
        t.includes("germany") ||
        t.includes("spain") ||
        t.includes("italy") ||
        t.includes("canada") ||
        t.includes("mexico") ||
        t.includes("en:fr") ||
        t.includes("en:de") ||
        t.includes("en:gb") ||
        t.includes("united-kingdom")),
  );
}

/** Prefer English display name from OFF hit. */
export function pickUsEnglishName(raw: Record<string, unknown>): string {
  const candidates = [
    raw.product_name_en,
    raw.generic_name_en,
    raw.product_name,
    raw.generic_name,
    raw.brands,
  ];
  for (const c of candidates) {
    const text = String(c || "").trim();
    if (!text) continue;
    if (NON_LATIN_SCRIPT.test(text)) continue;
    if (latinLetterRatio(text) >= 0.35) return text;
  }
  return String(raw.product_name_en || raw.product_name || raw.brands || "").trim();
}

export function isUsMarketProduct(
  product: ProductInfo,
  raw?: Record<string, unknown>,
): boolean {
  const name = product.name || "";
  if (!name.trim()) return false;
  if (NON_LATIN_SCRIPT.test(name)) return false;
  if (latinLetterRatio(name) < 0.35) return false;

  if (raw && isExplicitlyNonUs(raw)) return false;
  if (raw && isUnitedStatesTagged(raw)) return true;

  if (product.source === "usda") return true;

  const barcode = normalizeBarcode(product.barcode);
  if (!barcode) return false;
  if (!looksLikeUsRetailBarcode(barcode)) return false;

  const ingredients = product.ingredients || "";
  if (
    ingredients &&
    NON_LATIN_SCRIPT.test(ingredients) &&
    latinLetterRatio(ingredients) < 0.2
  ) {
    return false;
  }

  return true;
}

export function filterUsMarketProducts(
  products: ProductInfo[],
  rawByBarcode?: Map<string, Record<string, unknown>>,
): ProductInfo[] {
  return products.filter((p) => {
    const key = normalizeBarcode(p.barcode);
    const raw = rawByBarcode?.get(key);
    return isUsMarketProduct(p, raw);
  });
}
