/**
 * Cleans and normalizes raw ingredient label text before parsing and analysis.
 * Handles foreign-language terms, OFF section headers, messy formatting, and HTML markup.
 */

import { hasPotassiumBromate } from "@/lib/bromate";
import {
  EXTENDED_FOREIGN_REPLACEMENTS,
  FOREIGN_INGREDIENT_WORD_RE,
  labelNeedsEnglishNormalization,
  tokenNeedsEnglishNormalization,
} from "@/lib/ingredient-foreign-lexicon";

/** Remove HTML tags and common entities from OFF / database ingredient strings. */
export function stripIngredientMarkup(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

const FOREIGN_TERM_REPLACEMENTS: Array<{ pattern: RegExp; english: string }> = [
  // Norwegian / Scandinavian
  { pattern: /\bhvetemel\b/i, english: "wheat flour" },
  { pattern: /\bpotetstivelse\b/i, english: "potato starch" },
  { pattern: /\bpalmeolje\b/i, english: "palm oil" },
  { pattern: /\brapsolje\b/i, english: "rapeseed oil" },
  { pattern: /\bsoyamel\b|\bsojamel\b/i, english: "soy flour" },
  { pattern: /\bsurhetsregulerende middel(?:er)?\b/i, english: "acidity regulators" },
  { pattern: /\bantioksidant(?:middel)?(?:er)?\b/i, english: "antioxidants" },
  { pattern: /\bemulsifiants?\b/i, english: "emulsifiers" },
  { pattern: /\bkonserveringsmiddel(?:er)?\b/i, english: "preservatives" },
  { pattern: /\bfargestoff(?:er)?\b/i, english: "colorants" },
  { pattern: /\baroma(?:er)?\b/i, english: "flavoring" },
  { pattern: /\bsukker\b/i, english: "sugar" },
  { pattern: /\bsalt\b/i, english: "salt" },
  { pattern: /\bkanel\b/i, english: "cinnamon" },
  { pattern: /\bnudler\b/i, english: "noodles" },
  { pattern: /\bvegetabilsk olje\b/i, english: "vegetable oil" },
  { pattern: /\bfullkornshvetemel\b/i, english: "whole wheat flour" },
  { pattern: /\bmel\b/i, english: "flour" },
  { pattern: /\bolje\b/i, english: "oil" },
  // German
  { pattern: /\bweizenmehl\b/i, english: "wheat flour" },
  { pattern: /\bzucker\b/i, english: "sugar" },
  { pattern: /\bpalmöl\b|\bpalmenöl\b/i, english: "palm oil" },
  { pattern: /\brapsöl\b/i, english: "rapeseed oil" },
  { pattern: /\bsonnenblumenöl\b/i, english: "sunflower oil" },
  { pattern: /\bkonservierungsmittel\b/i, english: "preservatives" },
  { pattern: /\bemulgator(?:en)?\b/i, english: "emulsifiers" },
  { pattern: /\bfarbstoff(?:e)?\b/i, english: "colorants" },
  { pattern: /\baroma\b/i, english: "flavoring" },
  { pattern: /\bantioxidationsmittel\b/i, english: "antioxidants" },
  { pattern: /\bsäureregulator(?:en)?\b/i, english: "acidity regulators" },
  { pattern: /\bkartoffelstärke\b/i, english: "potato starch" },
  { pattern: /\broggenmehl\b/i, english: "rye flour" },
  // French
  { pattern: /\bfarine de blé\b/i, english: "wheat flour" },
  { pattern: /\bsucre\b/i, english: "sugar" },
  { pattern: /\bhuile de palme\b/i, english: "palm oil" },
  { pattern: /\bhuile de colza\b/i, english: "rapeseed oil" },
  { pattern: /\bhuile de tournesol\b/i, english: "sunflower oil" },
  { pattern: /\bconservateurs?\b/i, english: "preservatives" },
  { pattern: /\bémulsifiants?\b/i, english: "emulsifiers" },
  { pattern: /\barôme(?:s)?\b/i, english: "flavoring" },
  { pattern: /\bcolorants?\b/i, english: "colorants" },
  { pattern: /\bamidon de pomme de terre\b/i, english: "potato starch" },
  // Spanish / Italian (common)
  { pattern: /\bharina de trigo\b/i, english: "wheat flour" },
  { pattern: /\bazúcar\b/i, english: "sugar" },
  { pattern: /\baceite de palma\b/i, english: "palm oil" },
  { pattern: /\bfarina di frumento\b/i, english: "wheat flour" },
  { pattern: /\bzucchero\b/i, english: "sugar" },
  { pattern: /\bolio di palma\b/i, english: "palm oil" },
  // Beverages / energy drinks (NO / DE / FR / ES)
  { pattern: /\bkoffein\b|\bcaféine\b|\bcafeina\b|\bcaffeina\b/i, english: "caffeine" },
  { pattern: /\beau gazeuse\b|\beau gazéifiée\b|\bkohlensäurehaltiges wasser\b|\bágua gaseificada\b|\bagua carbonatada\b/i, english: "carbonated water" },
  { pattern: /\bacide citrique\b|\bzitronensäure\b|\bácido cítrico\b|\bacido citrico\b/i, english: "citric acid" },
  { pattern: /\bacide phosphorique\b|\bphosphorsäure\b|\bácido fosfórico\b/i, english: "phosphoric acid" },
  { pattern: /\barômes?\s+naturels?\b/i, english: "natural flavors" },
  { pattern: /\barômes?\b|\baromi\b|\baromas?\b/i, english: "flavoring" },
  { pattern: /\bglucose\b|\bglucosa\b|\bglukose\b/i, english: "glucose" },
  { pattern: /\bcitrate de sodium\b|\bnatriumsitrat\b|\bcitrato de sodio\b/i, english: "sodium citrate" },
  { pattern: /\bextrait de ginseng\b|\bginsengextrakt\b/i, english: "ginseng extract" },
  { pattern: /\bconservateur\b|\bkonservierungsmittel\b|\bconservante\b/i, english: "preservatives" },
  // Polish
  { pattern: /\bwoda\b/i, english: "water" },
  { pattern: /\bdwutlenek\s+w[eę]gla\b/i, english: "carbon dioxide" },
  { pattern: /\bkwas\s+cytrynowy\b/i, english: "citric acid" },
  { pattern: /\bkwas\s+fosforowy\b/i, english: "phosphoric acid" },
  { pattern: /\bkwas\s+(?:askorbinowy|mlekowy|jabłkowy)\b/i, english: "food acid" },
  { pattern: /\bcukier\b/i, english: "sugar" },
  { pattern: /\bglukoza\b/i, english: "glucose" },
  { pattern: /\bsacharoza\b/i, english: "sucrose" },
  { pattern: /\bfruktoza\b/i, english: "fructose" },
  { pattern: /\btauryna\b/i, english: "taurine" },
  { pattern: /\bkofeina\b/i, english: "caffeine" },
  { pattern: /\baromat(?:y)?\b/i, english: "flavoring" },
  { pattern: /\baromat(?:y)?\s+naturalne\b/i, english: "natural flavors" },
  { pattern: /\bbarwnik(?:i)?\b/i, english: "colorants" },
  { pattern: /\bkonserwant(?:y)?\b/i, english: "preservatives" },
  { pattern: /\bemulgator(?:y)?\b/i, english: "emulsifiers" },
  { pattern: /\bcytrynian\s+sodu\b/i, english: "sodium citrate" },
  { pattern: /\bcytryniany\b/i, english: "citrates" },
  { pattern: /\bregulator(?:y)?\s+kwasowości\b/i, english: "acidity regulators" },
  { pattern: /\bantyoksydant(?:y)?\b/i, english: "antioxidants" },
  { pattern: /\bmąka\s+pszenna\b/i, english: "wheat flour" },
  { pattern: /\bolej\s+palmowy\b/i, english: "palm oil" },
  { pattern: /\bolej\s+słonecznikowy\b/i, english: "sunflower oil" },
  { pattern: /\bsól\b/i, english: "salt" },
  { pattern: /\bekstrakt\s+z\s+ginsengu\b/i, english: "ginseng extract" },
  { pattern: /\bniacyna\b/i, english: "niacin" },
  { pattern: /\bwęglowodany\b/i, english: "carbohydrates" },
  // Dutch / other EU
  { pattern: /\bwater\b/i, english: "water" },
  { pattern: /\bkoolzuur\b/i, english: "carbon dioxide" },
  { pattern: /\bgecarboniseerd\s+water\b/i, english: "carbonated water" },
  { pattern: /\bsuiker\b/i, english: "sugar" },
  { pattern: /\bcitroenzuur\b/i, english: "citric acid" },
  ...EXTENDED_FOREIGN_REPLACEMENTS,
];

/** Strip label section headers like "noodles 89%:" or "Ingredienser:" */
export function preprocessIngredientLabel(raw: string): string {
  let text = stripIngredientMarkup(raw).replace(/\r\n?/g, "\n").trim();
  if (!text) return "";

  text = text
    .replace(/(?:^|[\n;])\s*[^,;\n]{0,60}?\d+(?:[.,]\d+)?\s*%\s*:\s*/gi, " ")
    .replace(
      /^(?:ingredi(?:ents?|enser)|zutaten|ingrédients|ingredientes|ingredienti|składniki|skladniki|ingrediënten|ingredientes|composição|composicion|contains|may contain|zutatenverzeichnis)\s*:\s*/i,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

/** Remove accents so JS word-boundary patterns work on EU labels (é, ü, ñ, …). */
function stripDiacritics(input: string): string {
  return input.normalize("NFD").replace(/\p{M}/gu, "");
}

/** Apply foreign-term → English replacements within a single ingredient token. */
export function translateIngredientToken(token: string): string {
  let out = stripIngredientMarkup(token);
  if (!out) return out;

  const applyReplacements = (text: string): string => {
    let next = text;
    for (const { pattern, english } of FOREIGN_TERM_REPLACEMENTS) {
      next = next.replace(pattern, english);
    }
    return next;
  };

  out = applyReplacements(out);
  out = applyReplacements(stripDiacritics(out));

  return out.replace(/\s+/g, " ").trim();
}

export function translateIngredientList(tokens: string[]): string[] {
  return tokens.map(translateIngredientToken).filter(Boolean);
}

/** True when a token still looks non-English after deterministic translation. */
export function ingredientTokenNeedsEnglishNormalization(token: string): boolean {
  const translated = translateIngredientToken(token);
  return tokenNeedsEnglishNormalization(translated) || tokenNeedsEnglishNormalization(token);
}

/** Heuristic: label likely needs translation/normalization beyond deterministic map. */
export function ingredientLabelNeedsLlmNormalize(raw: string): boolean {
  const text = raw.trim();
  if (!text) return false;
  if (labelNeedsEnglishNormalization(text)) return true;

  // A map entry only counts when the label's word really differs from its English:
  // the map also lists English spellings ("water" → "water", "glucose" → "glucose"),
  // and counting those sent almost every US label to the AI for "translation".
  return (
    FOREIGN_TERM_REPLACEMENTS.some((r) => isForeignHit(r, text)) ||
    EXTENDED_FOREIGN_REPLACEMENTS.some((r) => isForeignHit(r, text)) ||
    FOREIGN_INGREDIENT_WORD_RE.test(text) ||
    /<[^>]+>/.test(raw)
  );
}

function isForeignHit({ pattern, english }: { pattern: RegExp; english: string }, text: string): boolean {
  const hit = text.match(pattern)?.[0];
  return Boolean(hit) && stripDiacritics(hit!).toLowerCase().replace(/\s+/g, " ") !== english.toLowerCase();
}

export function normalizeIngredientLabelString(raw: string): string {
  const preprocessed = preprocessIngredientLabel(raw);
  if (!preprocessed) return "";

  const roughTokens = preprocessed.split(/[,;]+/).map((t) => t.trim()).filter(Boolean);
  if (roughTokens.length === 0) return preprocessed;

  return translateIngredientList(roughTokens).join(", ");
}

/** Split an ingredient label on commas/semicolons/newlines while keeping bracketed sub-ingredients intact. */
export function splitIngredientsRespectingParens(raw: string): string[] {
  // Normalize CRLF / multiple spaces
  const normalized = raw.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").trim();
  if (!normalized) return [];

  const parts: string[] = [];
  let depth = 0; // bracket nesting depth (handles both () and [])
  let current = "";

  for (let i = 0; i < normalized.length; i++) {
    const c = normalized[i];

    // Track bracket depth — both () and []
    if (c === "(" || c === "[") {
      depth++;
      current += c;
      continue;
    }
    if (c === ")" || c === "]") {
      depth = Math.max(0, depth - 1); // guard against unbalanced brackets
      current += c;
      continue;
    }

    // Inside brackets — everything stays together
    if (depth > 0) {
      current += c;
      continue;
    }

    // Period separator: only when NOT preceded by a digit (avoids "1." numbered lists)
    const isPeriodSep =
      c === "." &&
      (i + 1 >= normalized.length || " \t\n".includes(normalized[i + 1])) &&
      !(i > 0 && /\d/.test(normalized[i - 1])) &&
      // Genus abbreviations in cultures: "L. acidophilus", "S. thermophilus", "B. lactis".
      // A lone letter before the period (a genus initial), not a vitamin letter ("Vitamin D. Sugar" still splits).
      !(/(?:^|[\s(,])[A-Za-z]$/.test(current) && !/vitamin\s+[A-Za-z]$/i.test(current) && /[A-Za-z]/.test(normalized[i + 2] ?? ""));

    if (c === "," || c === ";" || c === "\n" || isPeriodSep) {
      const trimmed = current.trim();
      if (trimmed) parts.push(trimmed);
      current = "";
      // Skip whitespace after separator
      while (i + 1 < normalized.length && (normalized[i + 1] === " " || normalized[i + 1] === "\t")) i++;
    } else {
      current += c;
    }
  }

  // Push final segment
  const trimmed = current.trim();
  if (trimmed) parts.push(trimmed);

  // Post-process: strip numbered prefixes like "1.", "2)", "3 -", etc.
  return parts
    .map((p) => p.replace(/^\d+[\.\)\-:]\s*/, "").trim())
    .filter(Boolean);
}

export function normalizeIngredientKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/\b(and|or)\b/g, " ")
    .replace(/[^a-z0-9%\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function dedupeIngredientList(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const key = normalizeIngredientKey(item);
    if (!key) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.trim());
  }
  return out;
}

export function parseProductIngredientList(raw?: string): string[] | undefined {
  if (!raw?.trim()) return undefined;
  // "Enriched flour, (bromated wheat flour, …)": a stray comma makes the bracket its own
  // item, which is then dropped. Keep it with the flour so the bromate isn't lost.
  const label = hasPotassiumBromate(raw) ? raw.replace(/,\s*(?=[([])/g, " ") : raw;
  const preprocessed = preprocessIngredientLabel(label);
  const normalized = normalizeIngredientLabelString(preprocessed || label);
  const source = normalized || preprocessed || raw.trim();
  const split = splitIngredientsRespectingParens(source);
  const list = split.length > 0 ? split : [source];
  const deduped = dedupeIngredientList(list);
  return deduped.length > 0 ? deduped : undefined;
}

/**
 * Rewrite a product's ingredients string through the same parse/normalize
 * pipeline the scan-result pipeline uses. Every surface that scores a product
 * for display MUST run this first so card scores match the scan result page.
 */
export function normalizeProductForScoring<T extends { ingredients?: string }>(product: T): T {
  if (!product.ingredients?.trim()) return product;
  const parsed = parseProductIngredientList(product.ingredients);
  const normalizedString = parsed?.join(", ") ?? normalizeIngredientLabelString(product.ingredients);
  return {
    ...product,
    ingredients: normalizedString || product.ingredients,
  };
}
