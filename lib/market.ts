/**
 * Which country's stores Gutsy recommends products from.
 *
 * The same brand is a different product in each country (US Coca-Cola uses
 * corn syrup, UK Coca-Cola uses sugar), with its own barcode, label and score.
 * So every market gets its own products, and anything we recommend — Discover
 * shelves, swaps, search — must be the edition sold in the user's market.
 *
 * Only the US exists today. Adding a market means adding a MarketConfig here
 * and baking that market's products; the checks below stay the same.
 */
import type { ProductInfo } from "@/lib/product-lookup";

export type MarketId = "us";

export type MarketConfig = {
  id: MarketId;
  /** Open Food Facts country tag for products sold there. */
  offCountryTag: string;
  /**
   * GS1 company prefixes issued there, as inclusive ranges of the first three
   * digits of the 13-digit barcode. A product's barcode is registered by its
   * maker in the country it was made for.
   */
  gs1Ranges: [number, number][];
  /** Product databases that only cover this market. */
  localSources: ProductInfo["source"][];
};

export const MARKETS: Record<MarketId, MarketConfig> = {
  us: {
    id: "us",
    offCountryTag: "en:united-states",
    // GS1 US (shared with Canada). 020–029 are in-store codes, 040–049 restricted, 050–059 coupons.
    gs1Ranges: [
      [0, 19],
      [30, 39],
      [60, 139],
    ],
    localSources: ["usda"],
  },
};

/**
 * The market for a country the user picked in onboarding ("US", "GB", …), or
 * null when we have no products for that country yet. Add a country here when
 * its market is added to MARKETS.
 */
export function marketForCountry(country: string | null | undefined): MarketConfig | null {
  if (country === "US") return MARKETS.us;
  return null;
}

/**
 * The market the user shops in. The US for everyone today: it is the only
 * market with products. Onboarding saves where the user shops
 * (lib/onboarding-country.ts); once a second market exists, read that answer
 * here through marketForCountry, falling back to the US. Callers read it per
 * call, so switching needs no other changes.
 */
export function getActiveMarket(): MarketConfig {
  return MARKETS.us;
}

/** Arabic, Hebrew, Cyrillic, CJK, Devanagari, Thai… */
export const NON_LATIN_SCRIPT = /[؀-ۿݐ-ݿࢠ-ࣿ֐-׿Ѐ-ӿ一-鿿぀-ヿऀ-ॿ฀-๿]/;

export function latinLetterRatio(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const latin = (trimmed.match(/[A-Za-z]/g) ?? []).length;
  return latin / trimmed.length;
}

/**
 * Whether the barcode was registered in this market. UPC-A (12 digits) is read
 * as its 13-digit form ("0" + code), so 850… is US prefix 085, not Cuba's 850.
 * 8-digit codes starting 0/1 are US UPC-E; other 8-digit codes are EAN-8, issued
 * outside the US.
 */
export function barcodeInMarket(barcode: string, market: MarketConfig): boolean {
  let digits = String(barcode || "").replace(/\D/g, "");
  if (digits.length === 8) {
    if (market.id !== "us") return false;
    return digits[0] === "0" || digits[0] === "1";
  }
  if (digits.length === 14) digits = digits.slice(1); // GTIN-14: drop the packaging indicator
  if (digits.length === 12) digits = `0${digits}`;
  if (digits.length !== 13) return false;
  const prefix = Number(digits.slice(0, 3));
  return market.gs1Ranges.some(([lo, hi]) => prefix >= lo && prefix <= hi);
}

function countryTags(product: ProductInfo, raw?: Record<string, unknown>): string[] {
  const tags = Array.isArray(raw?.countries_tags) ? raw.countries_tags : product.countries;
  return Array.isArray(tags) ? tags.map((t) => String(t).toLowerCase()) : [];
}

/**
 * Is this the edition of the product sold in `market`?
 *
 * 1. The name must be readable (Latin script).
 * 2. When Open Food Facts lists the countries it's sold in, the market must be one of them.
 * 3. Otherwise: from a market-only database (USDA for the US), or a barcode
 *    registered in the market.
 */
export function isInMarket(product: ProductInfo, market: MarketConfig, raw?: Record<string, unknown>): boolean {
  const name = product.name || "";
  if (!name.trim() || NON_LATIN_SCRIPT.test(name) || latinLetterRatio(name) < 0.35) return false;

  const ingredients = product.ingredients || "";
  if (ingredients && NON_LATIN_SCRIPT.test(ingredients) && latinLetterRatio(ingredients) < 0.2) return false;

  const tags = countryTags(product, raw);
  if (tags.length > 0) return tags.includes(market.offCountryTag);

  if (market.localSources.includes(product.source)) return true;
  return barcodeInMarket(product.barcode, market);
}

export function filterToMarket(
  products: ProductInfo[],
  market: MarketConfig,
  rawByBarcode?: Map<string, Record<string, unknown>>,
): ProductInfo[] {
  return products.filter((p) => isInMarket(p, market, rawByBarcode?.get(String(p.barcode).replace(/\D/g, ""))));
}
