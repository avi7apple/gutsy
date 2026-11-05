import { normalizeFirmKey } from "@/lib/brand-name-map";
import type { BrandReport } from "@/lib/product-recalls";

/** Household-name brands — matched against display name, firm, and product text. */
const FAMOUS_BRAND_TOKENS: { token: string; score: number }[] = [
  { token: "coca-cola", score: 100 },
  { token: "coca cola", score: 100 },
  { token: "pepsi", score: 100 },
  { token: "pepsico", score: 100 },
  { token: "frito-lay", score: 95 },
  { token: "frito lay", score: 95 },
  { token: "lay's", score: 95 },
  { token: "lays", score: 95 },
  { token: "doritos", score: 95 },
  { token: "cheetos", score: 95 },
  { token: "tostitos", score: 90 },
  { token: "general mills", score: 100 },
  { token: "cheerios", score: 95 },
  { token: "betty crocker", score: 90 },
  { token: "pillsbury", score: 90 },
  { token: "nature valley", score: 85 },
  { token: "kellogg", score: 100 },
  { token: "frosted flakes", score: 90 },
  { token: "pop-tarts", score: 90 },
  { token: "pringles", score: 90 },
  { token: "kraft", score: 95 },
  { token: "heinz", score: 95 },
  { token: "kraft heinz", score: 100 },
  { token: "oscar mayer", score: 90 },
  { token: "lunchables", score: 85 },
  { token: "campbell", score: 95 },
  { token: "nestle", score: 100 },
  { token: "nestlé", score: 100 },
  { token: "hot pockets", score: 85 },
  { token: "stouffer", score: 85 },
  { token: "tyson", score: 100 },
  { token: "hormel", score: 90 },
  { token: "smithfield", score: 85 },
  { token: "perdue", score: 85 },
  { token: "mondelez", score: 95 },
  { token: "oreo", score: 95 },
  { token: "ritz", score: 90 },
  { token: "chips ahoy", score: 85 },
  { token: "triscuit", score: 80 },
  { token: "mars", score: 95 },
  { token: "m&m", score: 90 },
  { token: "snickers", score: 90 },
  { token: "hershey", score: 95 },
  { token: "reeses", score: 90 },
  { token: "unilever", score: 95 },
  { token: "hellmann", score: 90 },
  { token: "best foods", score: 85 },
  { token: "ben & jerry", score: 95 },
  { token: "halo top", score: 80 },
  { token: "enlightened", score: 75 },
  { token: "rebel", score: 72 },
  { token: "yasso", score: 72 },
  { token: "haagen-dazs", score: 90 },
  { token: "danone", score: 95 },
  { token: "dannon", score: 90 },
  { token: "oikos", score: 85 },
  { token: "chobani", score: 95 },
  { token: "yoplait", score: 90 },
  { token: "smucker", score: 90 },
  { token: "jif", score: 90 },
  { token: "skippy", score: 85 },
  { token: "nutella", score: 95 },
  { token: "ferrero", score: 90 },
  { token: "quaker", score: 90 },
  { token: "gatorade", score: 95 },
  { token: "powerade", score: 85 },
  { token: "monster energy", score: 90 },
  { token: "red bull", score: 95 },
  { token: "starbucks", score: 100 },
  { token: "trader joe", score: 100 },
  { token: "whole foods", score: 95 },
  { token: "costco", score: 95 },
  { token: "kirkland", score: 90 },
  { token: "walmart", score: 95 },
  { token: "sargento", score: 85 },
  { token: "tillamook", score: 85 },
  { token: "land o lakes", score: 85 },
  { token: "philadelphia cream cheese", score: 85 },
  { token: "philadelphia", score: 80 },
  { token: "dole", score: 85 },
  { token: "del monte", score: 80 },
  { token: "fresh express", score: 80 },
  { token: "boar's head", score: 90 },
  { token: "jimmy dean", score: 85 },
  { token: "hillshire", score: 85 },
  { token: "conagra", score: 90 },
  { token: "healthy choice", score: 80 },
  { token: "bird's eye", score: 80 },
  { token: "fly by jing", score: 85 },
  { token: "birch benders", score: 75 },
  { token: "kind bar", score: 80 },
  { token: "clif bar", score: 80 },
  { token: "rxbar", score: 75 },
  { token: "olipop", score: 82 },
  { token: "poppi", score: 80 },
  { token: "zevia", score: 78 },
  { token: "spindrift", score: 76 },
  { token: "liquid death", score: 78 },
  { token: "health-ade", score: 75 },
  { token: "health ade", score: 75 },
  { token: "culture pop", score: 72 },
  { token: "siggi", score: 82 },
  { token: "siggi's", score: 82 },
  { token: "siggis", score: 82 },
  { token: "simple mills", score: 80 },
  { token: "larabar", score: 78 },
  { token: "lara bar", score: 78 },
  { token: "kashi", score: 85 },
  { token: "cascadian farm", score: 78 },
  { token: "annie's", score: 80 },
  { token: "annies", score: 80 },
  { token: "orgain", score: 72 },
  { token: "partake", score: 70 },
  { token: "bubly", score: 85 },
  { token: "la croix", score: 88 },
  { token: "lacroix", score: 88 },
  { token: "topo chico", score: 82 },
  { token: "hint water", score: 75 },
  { token: "hint", score: 72 },
];

/** Established wellness / better-for-you brands (household-adjacent). */
const WELLNESS_BRAND_TOKENS: { token: string; score: number }[] = [
  { token: "olipop", score: 82 },
  { token: "poppi", score: 80 },
  { token: "zevia", score: 78 },
  { token: "spindrift", score: 76 },
  { token: "culture pop", score: 72 },
  { token: "virgil's", score: 70 },
  { token: "virgils", score: 70 },
  { token: "liquid death", score: 78 },
  { token: "health-ade", score: 75 },
  { token: "simple mills", score: 80 },
  { token: "rxbar", score: 75 },
  { token: "kind bar", score: 80 },
  { token: "kind", score: 78 },
  { token: "larabar", score: 78 },
  { token: "siggi", score: 82 },
  { token: "kashi", score: 85 },
  { token: "cascadian farm", score: 78 },
  { token: "annie's", score: 80 },
  { token: "partake", score: 70 },
  { token: "orgain", score: 72 },
  { token: "birch benders", score: 75 },
  { token: "fly by jing", score: 85 },
];

const ALTERNATIVE_BRAND_TRUST_MIN = 65;

/** Normalized firm keys for targeted openFDA recall searches. */
export const FAMOUS_FIRM_SEARCH_TERMS = [
  "tyson",
  "general mills",
  "kellogg",
  "pepsico",
  "nestle",
  "kraft heinz",
  "campbell",
  "conagra",
  "mondelez",
  "mars",
  "coca cola",
  "frito lay",
  "hormel",
  "danone",
  "unilever",
  "smucker",
  "treehouse",
  "sargento",
  "fresh express",
  "tyson foods",
  "hershey",
  "chobani",
  "starbucks",
  "trader joe",
] as const;

function classificationBonus(classification: string): number {
  const lower = classification.toLowerCase();
  if (lower.includes("class i") && !lower.includes("class ii") && !lower.includes("class iii")) {
    return 12;
  }
  if (lower.includes("class ii")) return 6;
  return 0;
}

function recencyBonus(initiatedDate: string): number {
  if (!initiatedDate) return 0;
  const initiated = new Date(initiatedDate).getTime();
  if (Number.isNaN(initiated)) return 0;
  const daysAgo = (Date.now() - initiated) / (1000 * 60 * 60 * 24);
  if (daysAgo <= 14) return 10;
  if (daysAgo <= 45) return 6;
  if (daysAgo <= 90) return 3;
  return 0;
}

/** Higher = more recognizable household brand. 0 = obscure/regional. */
export function scoreBrandFame(report: BrandReport): number {
  const firmKey = normalizeFirmKey(report.firmName);
  const haystack = [
    report.displayName,
    report.firmName,
    report.details.productDescription,
    firmKey,
  ].join(" ");

  const tokenScore = matchFameTokens(haystack);
  const classBonus = classificationBonus(report.classification);
  const recency = recencyBonus(report.initiatedDate);

  return tokenScore + classBonus + recency;
}

function titleCaseToken(token: string): string {
  return token
    .split(/[\s'-]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(token.includes("-") ? "-" : " ");
}

function matchFameTokens(text: string): number {
  const lower = text.toLowerCase();
  let best = 0;
  for (const { token, score } of FAMOUS_BRAND_TOKENS) {
    if (lower.includes(token)) {
      best = Math.max(best, score);
    }
  }
  for (const { token, score } of WELLNESS_BRAND_TOKENS) {
    if (lower.includes(token)) {
      best = Math.max(best, score);
    }
  }
  return best;
}

/** True for household or established wellness brands — filters obscure OFF noise. */
export function meetsAlternativeBrandTrust(name: string, brand?: string): boolean {
  const fame = matchFameTokens([name, brand ?? ""].join(" "));
  return fame >= ALTERNATIVE_BRAND_TRUST_MIN;
}

/** Higher = more recognizable US household brand. 0 = obscure/regional. */
export function scoreProductFame(name: string, brand?: string): number {
  return matchFameTokens([name, brand ?? ""].join(" "));
}

/** Prefer a household brand name from product copy when present. */
export function extractFamousBrandLabel(text: string): string | null {
  const lower = text.toLowerCase();
  let best: { token: string; score: number } | null = null;
  for (const entry of FAMOUS_BRAND_TOKENS) {
    if (lower.includes(entry.token) && (!best || entry.score > best.score)) {
      best = entry;
    }
  }
  return best ? titleCaseToken(best.token) : null;
}

export function resolveFamousDisplayName(
  firm: string,
  productDescription?: string,
  fallbackResolver?: (firm: string, description?: string) => string,
): string {
  const fromDescription = extractFamousBrandLabel(productDescription ?? "");
  if (fromDescription) return fromDescription;
  return fallbackResolver?.(firm, productDescription) ?? firm;
}

export function isFamousBrandReport(report: BrandReport, minScore = 70): boolean {
  return scoreBrandFame(report) >= minScore;
}

/** Sort by fame first, then recency. */
export function rankBrandReportsByFame(reports: BrandReport[]): BrandReport[] {
  return [...reports].sort((a, b) => {
    const fameDiff = scoreBrandFame(b) - scoreBrandFame(a);
    if (fameDiff !== 0) return fameDiff;
    return b.initiatedDate.localeCompare(a.initiatedDate);
  });
}

/** Pick 5–7 reports, preferring nationally recognizable brands. */
export function selectFamousBrandReports(
  reports: BrandReport[],
  limit: number,
): BrandReport[] {
  const clamped = Math.min(Math.max(limit, 5), 7);
  const ranked = rankBrandReportsByFame(reports);
  const famous = ranked.filter((r) => isFamousBrandReport(r));
  const pool = famous.length >= clamped ? famous : ranked;
  return pool.slice(0, clamped);
}

/** Big US retail/store and grocery brands people buy weekly — "popular" for recall stories. */
const POPULAR_US_RETAIL_TOKENS: { token: string; score: number }[] = [
  { token: "gatorade", score: 95 },
  { token: "quaker", score: 90 },
  { token: "tropicana", score: 90 },
  { token: "starbucks", score: 90 },
  { token: "chobani", score: 85 },
  { token: "sargento", score: 80 },
  { token: "jif", score: 90 },
  { token: "smucker", score: 85 },
  { token: "conagra", score: 85 },
  { token: "birds eye", score: 80 },
  { token: "dole", score: 85 },
  { token: "fresh express", score: 80 },
  { token: "boar's head", score: 85 },
  { token: "almond joy", score: 85 },
  { token: "so delicious", score: 75 },
  { token: "kirkland", score: 90 },
  { token: "costco", score: 90 },
  { token: "great value", score: 90 },
  { token: "walmart", score: 90 },
  { token: "trader joe", score: 90 },
  { token: "whole foods", score: 90 },
  { token: "365 by whole foods", score: 80 },
  { token: "365 everyday value", score: 80 },
  { token: "kroger", score: 85 },
  { token: "good & gather", score: 80 },
  { token: "publix", score: 75 },
  { token: "h-e-b", score: 75 },
  { token: "heb", score: 75 },
  { token: "aldi", score: 75 },
  { token: "safeway", score: 75 },
  { token: "signature select", score: 70 },
  { token: "blue bell", score: 75 },
  { token: "clif", score: 75 },
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * How recognizable a US brand named in `text` is (0 = unknown), matching whole
 * words only — "mars" must not match "marshmallow". Pass brand and product
 * name text, never an ingredient list.
 */
export function popularBrandScore(text: string): number {
  return matchPopularBrand(text)?.score ?? 0;
}

/** Brand names that are also everyday words ("one of a kind") — never matched alone. */
const AMBIGUOUS_TOKENS = new Set(["kind", "rebel", "enlightened"]);

function matchPopularBrand(text: string): { token: string; score: number } | null {
  const lower = text.toLowerCase();
  let best: { token: string; score: number } | null = null;
  for (const entry of [...FAMOUS_BRAND_TOKENS, ...WELLNESS_BRAND_TOKENS, ...POPULAR_US_RETAIL_TOKENS]) {
    if (AMBIGUOUS_TOKENS.has(entry.token) || (best && entry.score <= best.score)) continue;
    if (new RegExp(`(^|[^a-z0-9])${escapeRegExp(entry.token)}($|[^a-z0-9])`).test(lower)) best = entry;
  }
  return best;
}

/** The popular brand named in `text`, title-cased ("almond joy" → "Almond Joy"), or null. */
const BRAND_DISPLAY: Record<string, string> = {
  "trader joe": "Trader Joe's",
  "ben & jerry": "Ben & Jerry's",
  "boar's head": "Boar's Head",
  "h-e-b": "H-E-B",
  heb: "H-E-B",
  pepsico: "PepsiCo",
  "m&m": "M&M's",
  reeses: "Reese's",
  "haagen-dazs": "Häagen-Dazs",
  "365 by whole foods": "365 by Whole Foods",
  "365 everyday value": "365",
  "good & gather": "Good & Gather",
  aldi: "ALDI",
};

export function popularBrandLabel(text: string): string | null {
  const match = matchPopularBrand(text);
  return match ? (BRAND_DISPLAY[match.token] ?? titleCaseToken(match.token)) : null;
}
