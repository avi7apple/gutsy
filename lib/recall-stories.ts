/**
 * Home "This week's recalls" stories: live FDA recalls as story bubbles.
 * Pure helpers plus the on-device "seen" set — no curated or placeholder data.
 */
import { extractFamousBrandLabel, popularBrandLabel, popularBrandScore } from "@/lib/brand-fame";
import { resolveConsumerBrandName } from "@/lib/brand-name-map";
import type { BrandReport } from "@/lib/product-recalls";
import { recallPhotoCategory, type RecallPhotoCategory } from "@/lib/recall-photo-category";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type RecallSeverity = "serious" | "moderate" | "minor";

/** MaterialCommunityIcons glyph shown when a recall has no product photo. */
export type RecallIconName =
  | "bottle-soda-outline"
  | "cheese"
  | "bread-slice-outline"
  | "sprout-outline"
  | "popcorn"
  | "pill"
  | "fish"
  | "egg-outline"
  | "food-drumstick-outline"
  | "candy-outline"
  | "ice-cream"
  | "shaker-outline"
  | "bowl-mix-outline"
  | "cookie-outline"
  | "peanut-outline"
  | "food-variant";

export type RecallStory = {
  report: BrandReport;
  /** Brand shown on the story — see storyBrandName. */
  brand: string;
  severity: RecallSeverity;
  icon: RecallIconName;
  /** True when the brand appears in the user's scans or shopping trips. */
  matchesUser: boolean;
  /** A widely sold US brand (Gatorade, Whole Foods, Ben & Jerry's…), shown before obscure ones. */
  popular: boolean;
  seen: boolean;
  /** Reported to the FDA within the last 7 days. */
  isNew: boolean;
  /** Real product photo when one could be found reliably (see recall-photos.ts). */
  photoUrl?: string | null;
  /** Product type for the representative-photo fallback (recall-photo-category.ts). */
  photoCategory: RecallPhotoCategory;
};

export function recallSeverity(classification: string): RecallSeverity {
  const c = classification.trim().toLowerCase();
  if (c === "class i") return "serious";
  if (c === "class iii") return "minor";
  return "moderate";
}

export const SEVERITY_LABEL: Record<RecallSeverity, string> = {
  serious: "Serious",
  moderate: "Moderate",
  minor: "Minor",
};

const ICON_RULES: [RegExp, RecallIconName][] = [
  [/capsule|tablet|supplement|sachet|enhancement|softgel/i, "pill"],
  [/sprout|alfalfa|seed mix|microgreen/i, "sprout-outline"],
  // Before drinks and nuts: "2 fl. oz. ice cream bar", "cashewmilk frozen dessert".
  [/ice cream|gelato|frozen dessert|sorbet/i, "ice-cream"],
  // Before cheese: "cheddar cheese popcorn" is popcorn.
  [/popcorn|chips|crisps|pretzel/i, "popcorn"],
  [/cheese|fromage|queso|brie|cheddar/i, "cheese"],
  [/beverage|drink|soda|juice|water|tea\b|coffee|kombucha|gatorade|\bml\b|fl\.? ?oz/i, "bottle-soda-outline"],
  [/bread|roll|bun|bagel|donut|doughnut|cake|muffin|pastr|bakery|croissant|tortilla/i, "bread-slice-outline"],
  [/cookie|biscuit|cracker/i, "cookie-outline"],
  [/\bsnack/i, "popcorn"],
  [/candy|chocolate|gummy|confection/i, "candy-outline"],
  [/peanut|almond|cashew|walnut|pistachio|nut butter/i, "peanut-outline"],
  [/fish|salmon|tuna|shrimp|crab|seafood/i, "fish"],
  [/\begg/i, "egg-outline"],
  [/chicken|beef|pork|sausage|jerky|meat|turkey/i, "food-drumstick-outline"],
  [/spice|seasoning|cinnamon|pepper|salt|powder/i, "shaker-outline"],
  [/salsa|sauce|dressing|dip|pico|soup|pasta|fettuccine|meal/i, "bowl-mix-outline"],
];

export function recallIcon(report: BrandReport): RecallIconName {
  const text = productNameSegment(report.details.productDescription, 200) || report.details.productDescription;
  for (const [pattern, icon] of ICON_RULES) {
    if (pattern.test(text)) return icon;
  }
  return "food-variant";
}

const FIRM_SUFFIXES =
  /\b(inc|llc|l\.l\.c|ltd|co|corp|corporation|company|companies|foods?|industries|international|usa|us|lp|gp|group|holdings|the)\b\.?/gi;

/**
 * The product-name part of an FDA description: before any ingredient list or
 * packaging detail. Brand words in ingredients ("…Oreo cookie pieces…") belong
 * to a different company and must never name the recall.
 */
export function productNameSegment(description: string, maxLength = 80): string {
  const cut = description.split(/ingredients?\s*:|;|,\s*packaged|\bpackaged\b/i)[0] ?? "";
  return cut.slice(0, maxLength);
}

/** "TODD'S SEEDS" → "Todd's Seeds"; short all-caps words stay acronyms (A&P, WFM). */
function tidyCase(name: string): string {
  const trimmed = name.trim();
  if (trimmed !== trimmed.toUpperCase()) return trimmed;
  return trimmed
    .split(" ")
    .map((word) => {
      const letters = word.replace(/[^\p{L}]/gu, "");
      if (letters.length <= 4) return word;
      return word.charAt(0) + word.slice(1).toLowerCase();
    })
    .join(" ");
}

/** Legal suffixes only — "Gias Food", "Elegant Foods" keep the words that are the name. */
const LEGAL_SUFFIXES = /\b(inc|llc|l\.l\.c|ltd|co|corp|corporation|company|lp|l\.p|gp)\b\.?/gi;

/** Purchasing/holding firms whose consumer-facing name differs. */
const FIRM_ALIASES: [RegExp, string][] = [[/^wfm\b/i, "Whole Foods Market"]];

function cleanFirmName(firm: string): string {
  for (const [pattern, name] of FIRM_ALIASES) if (pattern.test(firm.trim())) return name;
  return tidyCase(
    firm
      .replace(LEGAL_SUFFIXES, " ")
      .replace(/^\s*the\s+/i, "")
      .replace(/\s*,\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[,.&\s]+$/, ""),
  );
}

/**
 * Who a recall belongs to, strictly: the brand the FDA text names ("Lior brand
 * …"), else a known brand in the product name itself ("28 oz. Gatorade …"),
 * else the recalling company. Unlike BrandReport.displayName this never takes
 * a brand from the ingredient list.
 */
export function storyBrandName(report: BrandReport): string {
  const segment = productNameSegment(report.details.productDescription);
  const named = segment.match(/([\w'’&.-]+(?:\s+[\w'’&.-]+){0,2}?)\s+brand(?:ed)?\b/i)?.[1];
  if (named && /[a-z]/i.test(named)) return tidyCase(named);
  const famous = popularBrandLabel(segment) ?? extractFamousBrandLabel(segment);
  if (famous) return famous;
  // Use the brand map only when it renames the firm ("Pepsico Inc" → "PepsiCo");
  // otherwise clean the raw name so acronyms like A&P survive its title-casing.
  const letters = (v: string) => v.toLowerCase().replace(/[^a-z]/g, "");
  // "Optimus Inc. d/b/a/ Markys Caviar" trades as Markys Caviar.
  const dba = report.firmName.split(/\bd\.?\s?\/?b\.?\s?\/?a\b\.?\/?/i)[1]?.trim();
  if (dba) return cleanFirmName(dba);
  const mapped = resolveConsumerBrandName(report.firmName);
  const renamed = !letters(report.firmName).includes(letters(mapped));
  return (renamed ? mapped : cleanFirmName(report.firmName)) || report.firmName;
}

/** Words that identify the brand, e.g. "Gatorade", "Coco G's" → ["coco", "g's"]. */
function brandTokens(brand: string): string[] {
  const label = brand.replace(FIRM_SUFFIXES, " ");
  return label
    .toLowerCase()
    .split(/[^a-z0-9']+/)
    .filter((t) => t.length >= 4);
}

/**
 * Whether the user's products mention this brand. `corpus` is lower-cased
 * product names/brands from scans and trips. Every distinctive brand word must
 * appear as a whole word, so "Sprouts" alone can't match a sprout recall.
 */
export function matchesUserProducts(brand: string, corpus: string): boolean {
  const tokens = brandTokens(brand);
  if (tokens.length === 0 || !corpus) return false;
  return tokens.every((t) => new RegExp(`\\b${t.replace(/[^a-z0-9']/g, "")}\\b`).test(corpus));
}

const DAY_MS = 24 * 60 * 60 * 1000;
const SEVERITY_ORDER: Record<RecallSeverity, number> = { serious: 0, moderate: 1, minor: 2 };

/** Your brands first, then unseen by severity and recency, then seen. */
/** Stories cover recalls the FDA reported within this many days. */
export const RECALL_WINDOW_DAYS = 30;
const POPULAR_MIN_SCORE = 70;

/**
 * Unseen before seen (Instagram-style); within each, your brands, then popular US brands,
 * then the most serious, then the newest. Anything reported more than
 * RECALL_WINDOW_DAYS ago is dropped here too, so a stale cached list never
 * shows old recalls.
 */
export function buildRecallStories(
  reports: BrandReport[],
  corpus: string,
  seenIds: ReadonlySet<string>,
  now = Date.now(),
  limit = Number.POSITIVE_INFINITY,
): RecallStory[] {
  const cutoff = now - RECALL_WINDOW_DAYS * DAY_MS;
  const recent = reports.filter((r) => {
    const reported = Date.parse(r.details.reportDate || r.initiatedDate);
    return Number.isFinite(reported) && reported >= cutoff;
  });
  const stories = recent.map((report): RecallStory => {
    const reported = Date.parse(report.details.reportDate || report.initiatedDate);
    const brand = storyBrandName(report);
    const nameText = `${brand} ${productNameSegment(report.details.productDescription)} ${report.firmName}`;
    return {
      report,
      brand,
      popular: popularBrandScore(nameText) >= POPULAR_MIN_SCORE,
      severity: recallSeverity(report.classification),
      icon: recallIcon(report),
      photoCategory: recallPhotoCategory(report),
      matchesUser: matchesUserProducts(brand, corpus),
      seen: seenIds.has(storyId(report)),
      isNew: Number.isFinite(reported) && now - reported <= 7 * DAY_MS,
    };
  });
  stories.sort((a, b) => {
    // Like Instagram: anything already viewed goes to the end, even your brands.
    if (a.seen !== b.seen) return a.seen ? 1 : -1;
    if (a.matchesUser !== b.matchesUser) return a.matchesUser ? -1 : 1;
    if (a.popular !== b.popular) return a.popular ? -1 : 1;
    const sev = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sev !== 0) return sev;
    return (b.report.details.reportDate || "").localeCompare(a.report.details.reportDate || "");
  });
  return stories.slice(0, limit);
}

export function storyId(report: BrandReport): string {
  return report.recallNumber || `${report.id}-${report.initiatedDate}`;
}

/**
 * The FDA reason as a capitalized one-liner. Uses the full reason, not
 * reasonSnippet: that cuts at the first period, so "E. coli" became "E".
 */
export function storyHeadline(report: BrandReport): string {
  const raw = (report.details.reason || report.reasonSnippet || "Recalled by the FDA").trim();
  const clean = raw.replace(/\s+/g, " ").replace(/\.$/, "");
  const capped = clean.charAt(0).toUpperCase() + clean.slice(1);
  return capped.length > 110 ? `${capped.slice(0, 107).trimEnd()}…` : capped;
}

const SEEN_KEY = "recall-stories-seen:v1";
const MAX_SEEN = 300;

export async function loadSeenRecallIds(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(SEEN_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

export async function markRecallSeen(id: string): Promise<void> {
  const seen = await loadSeenRecallIds();
  if (seen.has(id)) return;
  const next = [id, ...seen].slice(0, MAX_SEEN);
  await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(next));
}

/**
 * The list the viewer pages through, frozen when it opens so marking a story
 * seen (which re-sorts the Home row) doesn't shuffle the stories mid-view.
 */
let openStories: RecallStory[] = [];

export function setOpenRecallStories(stories: RecallStory[]): void {
  openStories = stories;
}

export function getOpenRecallStories(): RecallStory[] {
  return openStories;
}

/** "28 oz. Gatorade Lemon Lime, …" → "Gatorade Lemon Lime" — a short product line for story art. */
export function shortProductName(report: BrandReport): string {
  const head = productNameSegment(report.details.productDescription, 160).split(/,|\s-\s|\(/)[0] ?? "";
  // A sentence ends at ". " after a real word, not after an initial ("J. Higgs") or "oz.".
  const stop = head.search(/[a-z]{3}\.\s/i);
  const name = (stop >= 0 ? head.slice(0, stop + 3) : head)
    .replace(/^\s*[\d./]+\s*(?:fl\.?\s*)?(?:oz|lb|lbs|g|kg|ml|l|ct)\.?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const tidy = name === name.toUpperCase() ? name.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : name;
  return tidy.length > 48 ? `${tidy.slice(0, 46).trimEnd()}…` : tidy;
}
