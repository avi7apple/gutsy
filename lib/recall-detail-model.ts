/**
 * Pure helpers behind the recall detail page: reading the FDA's free-text fields (lot codes,
 * distribution, product lists) into structured pieces, matching a user's lot code, and writing
 * the plain-language headline. No React Native, so it can be tested in Node.
 *
 * Everything here is cautious on purpose. The FDA's text is free-form and sometimes vague, so
 * each helper says "unknown" rather than guessing, and a lot code is only ever reported as
 * "not on the list", never as "safe".
 */

// ---------------------------------------------------------------------------
// Lot codes
// ---------------------------------------------------------------------------

export type RecallLot = {
  /** The code as printed, e.g. "091026 DL". */
  code: string;
  /** What the FDA wrote next to it (usually a best-by date), shown as written. */
  note?: string;
};

export type ParsedLots = {
  lots: RecallLot[];
  /** False when the text is vague ("all lots", "N/A") or no code could be read out of it. */
  reliable: boolean;
};

const VAGUE_CODES = /\b(all|any)\s+(lots?|codes?|products?|units?)\b|n\/a|not applicable|various|see (the )?(website|attached|notice)|^\s*none\s*$/i;

/** Uppercase letters and digits only: "091026 dl" and "091026-DL" compare equal. */
export function normalizeCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function looksLikeCode(code: string): boolean {
  const n = normalizeCode(code);
  return n.length >= 3 && n.length <= 30 && /\d/.test(n);
}

export function parseLots(codeInfo: string | undefined | null): ParsedLots {
  const text = (codeInfo ?? "").trim();
  if (!text || VAGUE_CODES.test(text)) return { lots: [], reliable: false };

  const lots: RecallLot[] = [];
  const seen = new Set<string>();
  const add = (code: string, note?: string) => {
    const clean = code.replace(/^(lots?|codes?|lot\s*(no|number|#))\b\.?:?\s*/i, "").trim();
    if (!looksLikeCode(clean)) return;
    const key = normalizeCode(clean);
    if (seen.has(key)) return;
    seen.add(key);
    lots.push({ code: clean, note: note?.trim() || undefined });
  };

  for (const segment of text.split(/;|\n|\r/)) {
    let seg = segment.trim();
    if (!seg) continue;
    // "614AAALB01 614ABALB01 Best before 4/2017": the trailing date phrase is a note, not a lot.
    let trailing = "";
    const dated = seg.match(/\s*\b(best\s*(?:before|by)|use\s*by|sell\s*by|exp(?:iration|ires|\.)?|packed)\b.*$/i);
    if (dated && dated.index !== undefined && dated.index > 0) {
      trailing = dated[0].trim();
      seg = seg.slice(0, dated.index).trim();
    }
    // "091026 DL - JUN 07 27": the part after a dash is the note.
    const dash = seg.split(/\s[-–—]\s/);
    const head = dash[0].trim();
    const note = [dash.slice(1).join(" - "), trailing].filter(Boolean).join(" · ");
    // Several codes in one segment are separated by runs of spaces or commas.
    const pieces = head.split(/\s{2,}|,/).map((p) => p.trim()).filter(Boolean);
    if (pieces.length > 1 && pieces.every(looksLikeCode)) pieces.forEach((p) => add(p, trailing));
    else add(head, note);
  }
  return { lots, reliable: lots.length > 0 };
}

export type LotCheck = "match" | "no-match" | "unknown" | "too-short";

/**
 * Checks a lot code the user typed against the recall's code list. "no-match" only means the code
 * is not on the FDA's list for this recall; it is never a safety guarantee.
 */
export function checkLot(input: string, codeInfo: string | undefined | null): LotCheck {
  const typed = normalizeCode(input);
  if (typed.length < 4) return "too-short";
  const { lots, reliable } = parseLots(codeInfo);
  if (!reliable) return "unknown";

  for (const lot of lots) {
    const known = normalizeCode(lot.code);
    if (known === typed) return "match";
    // Tolerate a missing or extra suffix ("091026" for "091026 DL"), but only for codes long enough
    // to be meaningful.
    if (known.length >= 5 && typed.length >= 5 && (known.includes(typed) || typed.includes(known))) return "match";
  }
  // The code may sit in text the parser did not split into a lot (a longer sentence).
  if (typed.length >= 5 && normalizeCode(codeInfo ?? "").includes(typed)) return "match";
  return "no-match";
}

// ---------------------------------------------------------------------------
// Where it was sold
// ---------------------------------------------------------------------------

export const US_STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
  CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas",
  KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts",
  MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico",
  NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma",
  OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota",
  TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington",
  WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

/** Two-letter codes that are also ordinary English words: only counted inside a clear list. */
const AMBIGUOUS_CODES = new Set(["IN", "OR", "ME", "OK", "HI", "ID", "AL", "OH", "DE", "AS", "LA"]);

export type Distribution = {
  nationwide: boolean;
  states: string[];
  international: boolean;
};

const NATIONWIDE = /nationwide|nation-wide|all\s+(50\s+)?states|throughout the (u\.?s\.?|united states)|u\.?s\.?a?\.?-?\s?wide/i;

export function parseDistribution(text: string | undefined | null): Distribution {
  const raw = (text ?? "").trim();
  const found = new Set<string>();

  // Full state names, longest first so "West Virginia" wins over "Virginia".
  const names = Object.entries(US_STATES).sort((a, b) => b[1].length - a[1].length);
  let remainder = raw;
  for (const [code, name] of names) {
    const re = new RegExp(`\\b${name.replace(/ /g, "\\s+")}\\b`, "i");
    if (re.test(remainder)) {
      found.add(code);
      remainder = remainder.replace(re, " ");
    }
  }

  // Abbreviations: "AK, AL, AR, …".
  for (const match of remainder.matchAll(/(?<![A-Za-z])([A-Z]{2})(?![A-Za-z])/g)) {
    const code = match[1];
    if (!(code in US_STATES)) continue;
    if (AMBIGUOUS_CODES.has(code)) {
      // Ordinary words too ("IN", "OR"): only a state when it sits as one item of a list,
      // with a comma, semicolon, "and" or the text edge on both sides.
      const at = match.index ?? 0;
      const leftOk = /(^|[,;]\s*|\band\s+)$/i.test(remainder.slice(0, at));
      const rightOk = /^\s*([,;.]|$|and\b)/i.test(remainder.slice(at + 2));
      if (!(leftOk && rightOk)) continue;
    }
    found.add(code);
  }

  return {
    nationwide: NATIONWIDE.test(raw),
    states: [...found].sort(),
    international: /foreign|international|canada|mexico|puerto rico|guam|export/i.test(raw),
  };
}

// ---------------------------------------------------------------------------
// Products and quantities
// ---------------------------------------------------------------------------

/**
 * The separate products named in a recall, when the FDA lists them as a short comma or
 * semicolon list ("Gatorade Lemon Lime, Gatorade Orange, and Gatorade Orange Zero"). Returns an
 * empty list when the description is one long product line, so the page shows it as text instead.
 */
export function splitProducts(description: string | undefined | null): string[] {
  const text = (description ?? "").trim().replace(/\s+/g, " ");
  if (!text) return [];
  // Some records open with the size ("28 oz. Gatorade …"); it belongs to the whole list.
  const unsized = text.replace(/^\d+(?:\.\d+)?\s?(?:oz|g|lb|fl|ml|l)\b\.?\s*/i, "");
  const parts = unsized
    .split(/;|,\s*(?:and\s+)?|\s+and\s+(?=[A-Z0-9])/)
    .map((p) => p.trim().replace(/[.\s]+$/, ""))
    .filter(Boolean);
  if (parts.length < 2 || parts.length > 8) return [];
  if (parts.some((p) => p.length > 60 || p.split(" ").length < 2)) return [];
  // A real list repeats the brand or product line: every item starts with the same word.
  const first = parts[0].split(" ")[0].toLowerCase();
  if (!parts.every((p) => p.split(" ")[0].toLowerCase() === first)) return [];
  return parts;
}

export type RecallQuantity = { value: string; unit: string };

export function parseQuantity(text: string | undefined | null): RecallQuantity | null {
  const m = (text ?? "").match(/(\d[\d,]*(?:\.\d+)?)\s*(cases?|units?|bottles?|pounds?|lbs?|packages?|cartons?|bags?|bars?|jars?|cans?|boxes|pieces?|gallons?)?/i);
  if (!m) return null;
  const value = m[1].replace(/,$/, "");
  if (!/\d/.test(value)) return null;
  return { value, unit: (m[2] ?? "units").toLowerCase().replace(/s$/, "") + (m[2] ? "s" : "") };
}

// ---------------------------------------------------------------------------
// Severity, wording and matching
// ---------------------------------------------------------------------------

export type RecallClass = 1 | 2 | 3;

export function classLevel(classification: string | undefined | null): RecallClass | null {
  const c = (classification ?? "").toUpperCase();
  if (/\bIII\b/.test(c)) return 3;
  if (/\bII\b/.test(c)) return 2;
  if (/\bI\b/.test(c)) return 1;
  return null;
}

export const CLASS_LABEL: Record<RecallClass, string> = { 1: "Serious", 2: "Moderate", 3: "Minor" };

export type ReasonKind = "dye" | "allergen" | "pathogen" | "foreign" | "other";

export function reasonKind(reason: string | undefined | null): ReasonKind {
  const r = reason ?? "";
  if (/yellow\s*(no\.?)?\s*[56]|red\s*(no\.?)?\s*40|blue\s*(no\.?)?\s*[12]|\bFD&C\b|\bdye\b|colou?r additive/i.test(r)) return "dye";
  if (/salmonella|listeria|e\.?\s*coli|escherichia|botul|norovirus|hepatitis|cronobacter|clostridium/i.test(r)) return "pathogen";
  if (/undeclared|allergen|allergy|peanut|tree nut|milk|egg|soy|wheat|sesame|fish|shellfish/i.test(r)) return "allergen";
  if (/foreign|metal|plastic|glass|bone|rubber/i.test(r)) return "foreign";
  return "other";
}

/** A one-line, plain-language statement of what is wrong, from the FDA's reason text. */
export function plainHeadline(reason: string | undefined | null): string {
  const text = (reason ?? "").trim().replace(/\s+/g, " ").replace(/\.$/, "");
  if (!text) return "The FDA has flagged this product.";

  const kind = reasonKind(text);
  const undeclared = text.match(/^undeclared\s+(.+)$/i);
  if (undeclared) {
    const what = undeclared[1].replace(/\s+and\/or\s+/gi, " or ").replace(/\bNo\.\s*/gi, "");
    return kind === "dye"
      ? `May contain ${what.replace(/\byellow\b/i, "Yellow")} dye that isn't listed on the label.`
      : `May contain ${what.toLowerCase()} that isn't listed on the label.`;
  }
  if (kind === "pathogen") {
    const name = text.match(/salmonella|listeria(?:\s+monocytogenes)?|e\.?\s*coli(?:\s*o\d+:?h?\d*)?|botulism|clostridium botulinum|cronobacter|norovirus|hepatitis a/i)?.[0];
    return name ? `May be contaminated with ${name.replace(/^\w/, (c) => c.toUpperCase())}.` : `Possible contamination: ${text}.`;
  }
  const potential = text.match(/^potential(?:ly)?\s+(?:for\s+)?(.+)$/i);
  if (potential) return `Possible ${potential[1]}.`;
  return text.charAt(0).toUpperCase() + text.slice(1) + ".";
}

const STOP = new Set(["the", "and", "with", "for", "from", "of", "by", "net", "wt", "oz", "brand", "product", "products", "original", "classic", "snack", "snacks", "food", "foods"]);

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP.has(t));
}

/** The product-name part of an FDA description, before the package details. */
function stripLeadingFirm(description: string, firm?: string | null): string {
  const f = (firm ?? "").replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();
  if (f.length < 4) return description;
  // "Mars Chocolate North America Milk Chocolate M&M's": the company name opens the description and
  // says nothing about which product it is. Drop it (also without the "Inc"/"LLC" ending).
  const bare = f.replace(/\s+(inc|llc|ltd|co|corp|corporation|company|lp)$/i, "");
  const re = new RegExp("^\\s*" + bare.split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s.,]+") + "[\\s.,]*", "i");
  return description.replace(re, "");
}

function cutAtFirm(description: string, firm?: string | null): string {
  const f = (firm ?? "").replace(/[.,]/g, " ").replace(/\s+/g, " ").trim().replace(/\s+(inc|llc|ltd|co|corp|corporation|company|lp)$/i, "");
  if (f.length < 4) return description;
  const re = new RegExp(f.split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s.,]+"), "i");
  const at = description.search(re);
  return at > 0 ? description.slice(0, at) : description;
}

function productPart(description: string): string {
  // Some records open with the size ("28 oz. Gatorade …"); drop it before cutting at package details.
  const named = description.replace(/^\s*\d+(?:\.\d+)?\s?(?:oz|g|lb|fl|ml|l)\b\.?\s*/i, "");
  const cut =
    named.split(
      /net\s*w(?:eigh)?t|\bupc\b|packaged|;|\(|\b(?:mfd|manufactured|distributed|produced|packed|d\/?b\/?a)\b|p\.?\s?o\.?\s?box|\d+(?:\.\d+)?\s?(?:oz|g|lb|fl|gal|gallons?|ml|l|ct|pk)\b/i,
    )[0] ?? named;
  // The product's name comes first; later words are makers' addresses ("Le Mars, IA") and boilerplate.
  return cut.split(/\s+/).slice(0, 14).join(" ");
}

export type ProductMatch = "same" | "different" | "unknown";

/**
 * Whether the product the user is looking at is the one this recall is about. The brand alone does
 * not count: a Mars bar is not a recalled Combos snack, even though both are made by Mars.
 */
export function compareProduct(
  scannedName: string | undefined | null,
  scannedBrand: string | undefined | null,
  recallDescription: string,
  recallingFirm?: string | null,
): ProductMatch {
  const name = (scannedName ?? "").trim();
  if (!name || !recallDescription.trim()) return "unknown";
  // Screens opened from a recall list pass the recall's own description (truncated) as the name.
  // A short scanned name ("Mars") can also prefix another product's text, so only long copies count.
  if (name.length >= 30 && recallDescription.trim().toLowerCase().startsWith(name.toLowerCase())) return "same";
  const recallTokens = new Set(tokens(productPart(cutAtFirm(stripLeadingFirm(recallDescription, recallingFirm), recallingFirm))));
  if (recallTokens.size === 0) return "unknown";

  const brand = new Set(tokens(scannedBrand ?? ""));
  let mine = tokens(name).filter((t) => !brand.has(t));
  if (mine.length === 0) mine = tokens(name);
  if (mine.length === 0) return "unknown";

  const overlap = mine.filter((t) => recallTokens.has(t)).length;
  return overlap >= Math.max(1, Math.ceil(mine.length / 2)) ? "same" : "different";
}

/** "COMBOS CHEDDAR CHEESE CRACKER" → "Combos cheddar cheese cracker"; mixed-case text is unchanged. */
export function sentenceCase(text: string): string {
  const letters = text.replace(/[^A-Za-z]/g, "");
  if (letters.length < 4 || letters !== letters.toUpperCase()) return text;
  const lower = text.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

// ---------------------------------------------------------------------------
// Companies
// ---------------------------------------------------------------------------

const FIRM_FILLER = new Set(["inc", "llc", "ltd", "co", "corp", "corporation", "company", "the", "and", "of", "usa", "foods", "food", "brands", "brand", "group", "holdings", "international"]);

function firmTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/&amp;/g, "&")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !FIRM_FILLER.has(w));
}

/** Whether two recalling-firm names are the same company ("Made Fresh Salads Inc" ≈ "Made Fresh Salads, LLC"). */
export function sameFirm(a: string | undefined | null, b: string | undefined | null): boolean {
  const ta = firmTokens(a ?? "");
  const tb = new Set(firmTokens(b ?? ""));
  if (ta.length === 0 || tb.size === 0) return false;
  const shared = ta.filter((w) => tb.has(w)).length;
  // Names with several words must share at least two, so a common word ("Fresh") is not enough.
  return shared >= Math.min(2, ta.length, tb.size);
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-09-25" or "20260925" → "Sep 25, 2026". Anything else is returned unchanged. */
export function formatRecallDate(value: string | undefined | null): string {
  const raw = (value ?? "").trim();
  const m = raw.match(/^(\d{4})-?(\d{2})-?(\d{2})$/);
  if (!m) return raw;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return raw;
  return `${MONTHS[month - 1]} ${Number(m[3])}, ${m[1]}`;
}
