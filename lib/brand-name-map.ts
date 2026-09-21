/**
 * Maps FDA recalling_firm legal names to consumer-friendly brand labels.
 * Keys are normalized via normalizeFirmKey().
 */

const FIRM_TO_BRAND: Record<string, string> = {
  "general mills": "General Mills",
  "kellogg company": "Kellogg's",
  "kellanova": "Kellogg's",
  "kraft heinz foods company": "Kraft Heinz",
  "the kraft heinz company": "Kraft Heinz",
  "conagra brands": "Conagra",
  "campbell soup company": "Campbell's",
  "the campbell soup company": "Campbell's",
  "nestle usa": "Nestlé",
  "nestle usa inc": "Nestlé",
  "pepsico": "PepsiCo",
  "pepsico inc": "PepsiCo",
  "frito lay": "Frito-Lay",
  "frito lay inc": "Frito-Lay",
  "mondelez global llc": "Mondelez",
  "mondelez international": "Mondelez",
  "treehouse foods": "TreeHouse Foods",
  "treehouse foods inc": "TreeHouse Foods",
  "tyson foods": "Tyson",
  "tyson foods inc": "Tyson",
  "hormel foods": "Hormel",
  "hormel foods corporation": "Hormel",
  "j m smucker": "Smucker's",
  "the j m smucker company": "Smucker's",
  "danone north america": "Danone",
  "danone us": "Danone",
  "unilever united states": "Unilever",
  "mars chocolate north america": "Mars",
  "mars wrigley confectionery": "Mars",
  "coca cola": "Coca-Cola",
  "the coca cola company": "Coca-Cola",
  "walmart inc": "Walmart",
  "costco wholesale corporation": "Costco",
  "trader joes company": "Trader Joe's",
  "whole foods market": "Whole Foods",
  "lactalis american group": "Lactalis",
  "sargento foods": "Sargento",
  "sargento foods inc": "Sargento",
  "bel brands usa": "Bel Brands",
  "fresh express": "Fresh Express",
  "dole packaged foods": "Dole",
  "wawona frozen foods": "Wawona",
};

const LEGAL_SUFFIXES =
  /\b(inc|llc|l\.l\.c|corp|corporation|company|co|ltd|limited|lp|llp|plc|usa|u\.s\.a)\b\.?/gi;

export function normalizeFirmKey(firm: string): string {
  return (firm || "")
    .toLowerCase()
    .replace(/[.,'"()]/g, " ")
    .replace(LEGAL_SUFFIXES, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleCaseFirm(firm: string): string {
  const cleaned = (firm || "")
    .replace(LEGAL_SUFFIXES, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Unknown brand";
  return cleaned
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function firstBrandTokenFromDescription(description: string): string | null {
  const trimmed = (description || "").trim();
  if (!trimmed) return null;
  const firstSegment = trimmed.split(/[,;]/)[0]?.trim() ?? "";
  if (firstSegment.length < 3 || firstSegment.length > 40) return null;
  if (/^\d/.test(firstSegment)) return null;
  return firstSegment;
}

export function resolveConsumerBrandName(
  firm: string,
  productDescription?: string,
): string {
  const key = normalizeFirmKey(firm);
  if (key && FIRM_TO_BRAND[key]) {
    return FIRM_TO_BRAND[key];
  }

  for (const [mapKey, brand] of Object.entries(FIRM_TO_BRAND)) {
    if (key.includes(mapKey) || mapKey.includes(key)) {
      return brand;
    }
  }

  const fromDescription = firstBrandTokenFromDescription(productDescription ?? "");
  if (fromDescription) {
    return fromDescription;
  }

  return titleCaseFirm(firm);
}

export function resolveLogoKey(firm: string): string {
  return normalizeFirmKey(firm).replace(/\s+/g, "-");
}

/**
 * Given a consumer-facing brand name (e.g. "Cheerios", "Kraft Heinz"), return
 * likely FDA `recalling_firm` search terms. FDA lists the legal corporate
 * name (e.g. "General Mills Inc"), which rarely matches the sub-brand
 * printed on the package — so recall matching needs to search under the
 * parent firm too, not just the literal scanned brand string.
 */
export function getFirmSearchTermsForBrand(brand: string): string[] {
  const key = normalizeFirmKey(brand);
  if (!key) return [];

  const matches = new Set<string>([key]);
  for (const [firmKey, consumerBrand] of Object.entries(FIRM_TO_BRAND)) {
    const brandKey = normalizeFirmKey(consumerBrand);
    if (brandKey === key || brandKey.includes(key) || key.includes(brandKey)) {
      matches.add(firmKey);
    }
  }
  return [...matches];
}
