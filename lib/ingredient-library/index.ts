/**
 * The bundled ingredient library: reviewed card text for the most common US
 * ingredients, so scans can fill ingredient cards without an AI call.
 *
 * Lookup is by printed label text. A token is cleaned (case, accents, "organic",
 * percentages, "contains 2% or less of"), then matched whole, then by the name
 * before any bracket. The rating always stays with Gutsy's rules; the library
 * only supplies the words.
 */
import type { IngredientLibraryEntry, IngredientLibraryFile } from "./types";

export type { IngredientLibraryEntry } from "./types";

let aliasIndex: Map<string, IngredientLibraryEntry> | null = null;
/** Alias keys bucketed by first letter, for the typo-tolerant pass. */
let fuzzyBuckets: Map<string, string[]> | null = null;
let eNumberIndex: Map<string, IngredientLibraryEntry> | null = null;

function load(): void {
  if (aliasIndex) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const file = require("./library.json") as IngredientLibraryFile;
  aliasIndex = new Map();
  eNumberIndex = new Map();
  for (const e of file.entries) {
    if (e.review === "rejected") continue;
    for (const a of e.aliases) {
      const key = normalizeLabelText(a);
      if (key && !aliasIndex.has(key)) aliasIndex.set(key, e);
    }
    const nameKey = normalizeLabelText(e.name);
    if (nameKey && !aliasIndex.has(nameKey)) aliasIndex.set(nameKey, e);
    if (e.eNumber) eNumberIndex.set(e.eNumber.toLowerCase(), e);
  }
  fuzzyBuckets = new Map();
  for (const key of aliasIndex.keys()) {
    if (key.length < 6) continue;
    const bucket = fuzzyBuckets.get(key[0]) ?? [];
    bucket.push(key);
    fuzzyBuckets.set(key[0], bucket);
  }
}

/** Edit distance with an early exit once it passes `max`. */
function withinEdits(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row.push(v);
      if (v < best) best = v;
    }
    if (best > max) return false;
    prev = row;
  }
  return prev[b.length] <= max;
}

/** Label typos ("cyanocobalmin", "setvia leaf extract"): one edit, two for long names. */
function byTypo(key: string): IngredientLibraryEntry | null {
  // "Vitamin b" is one letter from B1, B2, B3…: guessing would name the wrong vitamin.
  if (key.length < 6 || /^vitamin\b/.test(key)) return null;
  const max = key.length >= 10 ? 2 : 1;
  for (const cand of fuzzyBuckets!.get(key[0]) ?? []) {
    if (withinEdits(key, cand, max)) return aliasIndex!.get(cand) ?? null;
  }
  return null;
}

const QUALIFIERS =
  /\b(?:organic|certified|non gmo|natural(?=\s+\w+\s+(?:oil|sugar|flour))|pure|fresh|dried|ground|cultured|filtered(?=\s+\w)|pasteuri[sz]ed(?=\s+\w)|grade a|lowfat|low fat|whole grain(?=\s+\w)|rolled|cracked|roasted|toasted|unbleached|unbromated|expeller pressed|cold pressed|gluten free)\b/g;

/** Label token → lookup key: lowercase, no accents, brackets, percentages or stock phrases. */
export function normalizeLabelText(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/<[^>]*>/g, " ")
    .replace(/_/g, " ")
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/^.*?\b(?:contains|less than)\b[^:]*:\s*/, "")
    .replace(/^(?:ingredients?|and|or|and\/or)\s*:?\s+/, "")
    .replace(/\b\d+(?:[.,]\d+)?\s*%/g, " ")
    .replace(/[*†‡®™.:]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .replace(QUALIFIERS, " ")
    .replace(/[^a-z0-9&'\- ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function byKey(key: string): IngredientLibraryEntry | null {
  if (!key) return null;
  const hit = aliasIndex!.get(key);
  if (hit) return hit;
  // Plural label forms: "almonds", "tomatoes", "cherries".
  if (key.endsWith("ies")) return aliasIndex!.get(`${key.slice(0, -3)}y`) ?? null;
  if (key.endsWith("oes")) return aliasIndex!.get(key.slice(0, -2)) ?? null;
  if (key.endsWith("s") && !key.endsWith("ss")) return aliasIndex!.get(key.slice(0, -1)) ?? null;
  return null;
}

/** "Contains wheat and soy", "may contain milk": allergen statements, not ingredients. */
export function isAllergenStatement(token: string): boolean {
  // "Contains 2% or less of wheat starch" introduces the next ingredient, not an allergen.
  if (/^\s*contains\s+(?:less than\b|(?:not more than\s+)?\d+(?:[.,]\d+)?\s*%)/i.test(token)) return false;
  return /^\s*(?:contains|may contain|allergens?|produced in a facility|made on equipment)\b(?![^:]*:)/i.test(token);
}

/** The library entry for one ingredient token as printed on a label, or null. */
export function lookupIngredient(token: string): IngredientLibraryEntry | null {
  load();
  const whole = byKey(normalizeLabelText(token));
  if (whole) return whole;
  const e = token.match(/\b[eE][- ]?(\d{3,4}[a-z]?)\b/);
  if (e) {
    const hit = eNumberIndex!.get(`e${e[1].toLowerCase()}`);
    if (hit) return hit;
  }
  // "Color (Red 40)" / "Vitamin B1 (Thiamin Mononitrate)": try the bracketed name too.
  // Not in a bracketed list: "enriched flour (niacin, vitamin B1 (thiamin))" isn't thiamin.
  const inner = token.match(/[([]([^()[\]]{2,60})[)\]]/)?.[1];
  if (inner && !/[([].*,.*[)\]]/.test(token)) {
    const hit = byKey(normalizeLabelText(inner));
    if (hit) return hit;
  }
  // "Vanilla / Vanillin", "Tapioca / Arrowroot Starch": the first option that matches.
  if (token.includes("/")) {
    for (const part of token.split("/")) {
      const hit = byKey(normalizeLabelText(part));
      if (hit) return hit;
    }
  }
  return byTypo(normalizeLabelText(token));
}

const NOT_INGREDIENT =
  /\b(?:recycl\w*|packed in|packaged in|however|facility|shared equipment|processed on|manufactured (?:in|on|by)|produced (?:in|on)|made (?:in|on) (?:a|equipment)|may contain|bioengineered|phenylketonurics|daily values?|% ?dv|amount ?\/ ?serving|not a significant source|calorie diet|calories a day|in rare cases|distributed by|distribuido|best by|keep refrigerated|equivalent to|trivial source|calorie\w*|calorias|llc|inc|ltd|corp|lane|street|bakeries|sales arm)\b/i;
const QUALIFIER_ONLY =
  /^(?:organic|non[- ]?gmo|natural|grass[- ]?fed|no calories|gluten[- ]free|vegan|kosher|certified|whole grains?|created|and|or|contains)\W*$/i;

/**
 * Text that isn't an ingredient but lands in ingredient lists: allergen and
 * facility statements, nutrition-panel text read by OCR, lone marketing words.
 * These should not become ingredient cards.
 */
export function isNotAnIngredient(token: string): boolean {
  const t = token.trim();
  if (t.length < 2) return true;
  if (isAllergenStatement(t) || NOT_INGREDIENT.test(t) || QUALIFIER_ONLY.test(t)) return true;
  // Nutrition-panel fragments: "Og Sugars Og Protein", "Sodium Omg", "% Dv".
  if (/\b\d*\s?o?m?g\b.*\b(?:sugars?|protein|sodium|fat|carb)/i.test(t) && /\b(?:og|omg|\d+\s?mg|\d+\s?g)\b/i.test(t)) return true;
  // Mostly symbols or digits: OCR noise. Percentages don't count ("salt (1%)"), and
  // short names that are partly digits ("red 40", "e129") are real ingredients.
  const body = t.replace(/\(?\s*\d+(?:[.,]\d+)?\s*%\s*\)?/g, "").trim();
  const letters = (body.match(/[a-z]/gi) ?? []).length;
  return letters < body.length * 0.6 && lookupIngredient(body) === null;
}

/** Library entries for the sub-ingredients inside a token's brackets, e.g. enriched flour (…). */
export function lookupSubIngredients(token: string): IngredientLibraryEntry[] {
  const inner = token.match(/[([](.+)[)\]]\s*$/)?.[1];
  if (!inner || !inner.includes(",")) return [];
  return inner
    .split(/[,;]/)
    .map((t) => lookupIngredient(t))
    .filter((e): e is IngredientLibraryEntry => e !== null);
}
