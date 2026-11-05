/** Text gates for the alternatives catalog build (scripts/build-alternative-catalog.ts). */

const FOREIGN_WORDS = /(?:^|[\s,(])(sucre|eau|farine|sel|lait|huile|zucker|wasser|mehl|salz|azúcar|agua|harina|leche|zucchero|farina|açúcar|óleo|suiker|meel|ingrédients|zutaten|ingredientes|batata|milho|girassol)(?=$|[\s,).:;])/i;
export const CHILD = /\b(baby|babies|toddlers?|infants?|yobaby|beb[eê]s?|kids?)\b|happy\s*baby|\b(gerber|beech[\s-]?nut|plum organics|earth'?s best|sprout organics?|once upon a farm|serenity kids|tiny sprouts|loco beb)/i;
export const BAKING_COCOA = /\b(cocoa|cacao)\b.*\b(unsweetened|powder|nibs|100%\s*cacao)\b|\b(unsweetened|baking)\s+(cocoa|cacao)\b/i;

/** Brands whose real capitalization title-casing gets wrong. */
const BRAND_CASE: Record<string, string> = {
  belgioioso: "BelGioioso",
  owyn: "OWYN",
  jumpstartmd: "JumpstartMD",
  hodo: "Hodo",
};

/**
 * OFF's brands_en column holds URL slugs ("toby-s", "let-s-do-organic").
 * Turns them back into display names ("Toby's", "Let's Do Organic").
 * Already-readable brands are returned unchanged.
 */
export function prettyBrand(brand: string): string {
  const b = brand.trim();
  if (BRAND_CASE[b]) return BRAND_CASE[b];
  // All-lowercase names ("365 whole foods market") get title case too.
  if (/^[a-z0-9 .&'’]+$/.test(b) && /[a-z]/.test(b) && b.includes(" ")) {
    return b.replace(/(^|\s)([a-z])/g, (_, sp: string, c: string) => sp + c.toUpperCase());
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b)) return b;
  return b
    .replace(/-s(?=-|$)/g, "'s")
    .split("-")
    .map((w) => (/^\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

export function words(text: string): string[] {
  return text.toLowerCase().match(/[a-z]{3,}/g) ?? [];
}

/**
 * Words seen on many distinct US labels. OCR garbage ("amuffin",
 * "wavegetable") and foreign labels are made of words that almost never recur.
 */
export function buildLexicon(texts: Iterable<string>, minProducts = 25): Set<string> {
  const counts = new Map<string, number>();
  for (const t of texts) for (const w of new Set(words(t))) counts.set(w, (counts.get(w) ?? 0) + 1);
  return new Set([...counts].filter(([, c]) => c >= minProducts).map(([w]) => w));
}

/** Rejects OCR garbage and non-English labels. */
export function isReadableEnglish(text: string, lexicon?: Set<string>): boolean {
  const t = text.trim();
  if (t.length < 3) return false;
  if (FOREIGN_WORDS.test(t)) return false;
  if ((t.match(/[àâäçéèêëîïôöùûüÿñãõßœ]/gi) ?? []).length > 2) return false; // jalapeño ok, French label not
  if (/[^\x00-\x7F]{3,}/.test(t)) return false;
  if (/\d{2}[./]\d{2}[./]\d{2,4}/.test(t)) return false; // dates / lot codes leaked into OCR
  const ws = words(t);
  if (ws.length === 0) return false;
  if (ws.filter((w) => !/[aeiouy]/.test(w)).length / ws.length > 0.15) return false;
  const letters = (t.match(/[a-z]/gi) ?? []).length;
  if (letters / t.length < 0.55) return false;
  if (lexicon) {
    const known = ws.filter((w) => lexicon.has(w)).length;
    if (known / ws.length < 0.9) return false;
  }
  return true;
}
