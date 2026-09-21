import { fetchBrandReportsByFirmTerms, type BrandReport } from "@/lib/product-recalls";

/** openFDA recalling_firm search terms keyed by discover entity id. */
const ENTITY_FDA_TERMS: Record<string, string[]> = {
  "trader-joes": ["trader joe", "trader joes"],
  costco: ["costco", "kirkland"],
  "whole-foods": ["whole foods", "365"],
  target: ["target", "good gather"],
  walmart: ["walmart", "great value"],
  sprouts: ["sprouts"],
  aldi: ["aldi"],
  kroger: ["kroger", "simple truth"],
  chipotle: ["chipotle"],
  starbucks: ["starbucks"],
  subway: ["subway"],
  "chick-fil-a": ["chick fil a", "chick-fil-a"],
  mcdonalds: ["mcdonald"],
  wendys: ["wendy"],
  popeyes: ["popeyes"],
  "in-n-out": ["in-n-out", "in n out"],
  "taco-bell": ["taco bell"],
  "five-guys": ["five guys"],
  dominos: ["domino"],
  "pizza-hut": ["pizza hut"],
  arbys: ["arby"],
  dunkin: ["dunkin"],
  "burger-king": ["burger king"],
};

export function getFdaTermsForEntity(entityId: string): string[] {
  return ENTITY_FDA_TERMS[entityId] ?? [];
}

export async function fetchDiscoverEntityRecalls(
  entityId: string,
  limit = 5,
): Promise<BrandReport[]> {
  const terms = getFdaTermsForEntity(entityId);
  if (terms.length === 0) return [];
  return fetchBrandReportsByFirmTerms(terms, limit);
}
