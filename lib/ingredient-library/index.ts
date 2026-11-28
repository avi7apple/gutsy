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
  const inner = token.match(/\(([^()]{2,60})\)/)?.[1];
  if (inner && !inner.includes(",")) return byKey(normalizeLabelText(inner));
  return null;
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
