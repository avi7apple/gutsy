/**
 * Cross-language food ingredient detection and translation helpers.
 * Covers common EU label languages found in Open Food Facts data.
 */

/** Accented / language-specific characters common on food labels. */
const NON_ENGLISH_CHAR_RE = /[àâäáãåæçèéêëìíîïñòóôõöøùúûüýÿœßąćęłńóśźż]/i;

/**
 * Foreign food words still present after deterministic token translation.
 * Used to decide when LLM normalization is required.
 */
export const FOREIGN_INGREDIENT_WORD_RE =
  /\b(chocolat|cioccolato|schokolade|kakaomasse|kakaobutter|cacaomassa|cacaoboter|pâte de cacao|pasta di cacao|pasta de cacao|beurre de cacao|burro di cacao|manteca de cacao|manteiga de cacau|sucre|zucker|azúcar|zucchero|suiker|açúcar|cukier|lécithine|lecitina|lecithine|émulsifiant|emulgator|emulsionante|emulgator|vanille|vaniglia|vanillezucker|arôme|aroma|aromi|aromat|lait|milch|latte|leche|melk|noisette|haselnuss|nocciola|avellana|amande|mandel|mandorla|almendra|beurre|burro|mantequilla|boter|huile|öl|olio|aceite|olej|farine|mehl|harina|mąka|sel|salz|sale|sal|zout|woda|eau|wasser|acqua|agua|água|konserwant|conservateur|konservierungsmittel|conservante|konserveermiddel|barwnik|farbstoff|colorante|kleurstof|składnik|zutaten|ingredienser|ingrédients|ingredientes|ingredienti|składniki)\b/i;

/** Extra deterministic replacements beyond the core map (chocolate, dairy, bakery). */
export const EXTENDED_FOREIGN_REPLACEMENTS: Array<{ pattern: RegExp; english: string }> = [
  // French — chocolate & confectionery
  { pattern: /\bchocolat\b/i, english: "chocolate" },
  { pattern: /\bpâte de cacao\b/i, english: "cocoa mass" },
  { pattern: /\bbeurre de cacao\b/i, english: "cocoa butter" },
  { pattern: /\blécithines?\b/i, english: "lecithin" },
  { pattern: /\bémulsifiants?\b/i, english: "emulsifiers" },
  { pattern: /\bvanille\b/i, english: "vanilla" },
  { pattern: /\barômes?\b/i, english: "flavoring" },
  { pattern: /\bmatière grasse\b/i, english: "fat" },
  { pattern: /\blait\b/i, english: "milk" },
  { pattern: /\bpoudre de lait\b/i, english: "milk powder" },
  { pattern: /\bnoisettes?\b/i, english: "hazelnuts" },
  { pattern: /\bamandes?\b/i, english: "almonds" },
  { pattern: /\bfruits à coque\b/i, english: "tree nuts" },
  { pattern: /\bextrait de vanille\b/i, english: "vanilla extract" },
  { pattern: /\bfèves de cacao\b/i, english: "cocoa beans" },
  { pattern: /\bcacao\b/i, english: "cocoa" },
  { pattern: /\bgraisse végétale\b/i, english: "vegetable fat" },
  { pattern: /\bbeurre concentré\b/i, english: "concentrated butter" },
  // German
  { pattern: /\bschokolade\b/i, english: "chocolate" },
  { pattern: /\bzartbitter(?:schokolade)?\b/i, english: "dark chocolate" },
  { pattern: /\bvollmilchschokolade\b/i, english: "milk chocolate" },
  { pattern: /\bkakaomasse\b/i, english: "cocoa mass" },
  { pattern: /\bkakaobutter\b/i, english: "cocoa butter" },
  { pattern: /\bkakaopulver\b/i, english: "cocoa powder" },
  { pattern: /\bmagermilchpulver\b/i, english: "skim milk powder" },
  { pattern: /\bvollmilchpulver\b/i, english: "whole milk powder" },
  { pattern: /\bmilchzucker\b/i, english: "lactose" },
  { pattern: /\bhaselnüsse\b|\bhaselnuss\b/i, english: "hazelnuts" },
  { pattern: /\bmandeln\b|\bmandel\b/i, english: "almonds" },
  { pattern: /\bvanillin\b/i, english: "vanillin" },
  { pattern: /\bnatürliches vanillearoma\b/i, english: "natural vanilla flavor" },
  { pattern: /\bpflanzenfett\b/i, english: "vegetable fat" },
  { pattern: /\bmilchfett\b/i, english: "milk fat" },
  // Italian
  { pattern: /\bcioccolato\b/i, english: "chocolate" },
  { pattern: /\bcioccolato fondente\b/i, english: "dark chocolate" },
  { pattern: /\bcioccolato al latte\b/i, english: "milk chocolate" },
  { pattern: /\bpasta di cacao\b/i, english: "cocoa mass" },
  { pattern: /\bburro di cacao\b/i, english: "cocoa butter" },
  { pattern: /\bpolvere di latte\b/i, english: "milk powder" },
  { pattern: /\bgrassi del latte\b/i, english: "milk fat" },
  { pattern: /\bnocciole\b/i, english: "hazelnuts" },
  { pattern: /\bmandorle\b/i, english: "almonds" },
  { pattern: /\baromi\b/i, english: "flavoring" },
  // Spanish / Portuguese
  { pattern: /\bpasta de cacao\b/i, english: "cocoa mass" },
  { pattern: /\bmanteca de cacao\b/i, english: "cocoa butter" },
  { pattern: /\bmanteiga de cacau\b/i, english: "cocoa butter" },
  { pattern: /\bcacau\b/i, english: "cocoa" },
  { pattern: /\bchocolate negro\b/i, english: "dark chocolate" },
  { pattern: /\bchocolate con leche\b/i, english: "milk chocolate" },
  { pattern: /\bchocolate de leite\b/i, english: "milk chocolate" },
  { pattern: /\bleche en polvo\b/i, english: "milk powder" },
  { pattern: /\bavellanas?\b/i, english: "hazelnuts" },
  { pattern: /\balmendras?\b/i, english: "almonds" },
  { pattern: /\baçúcar\b/i, english: "sugar" },
  { pattern: /\baroma\b/i, english: "flavoring" },
  // Dutch
  { pattern: /\bchocolade\b/i, english: "chocolate" },
  { pattern: /\bpure chocolade\b/i, english: "dark chocolate" },
  { pattern: /\bmelkchocolade\b/i, english: "milk chocolate" },
  { pattern: /\bcacaomassa\b/i, english: "cocoa mass" },
  { pattern: /\bcacaoboter\b/i, english: "cocoa butter" },
  { pattern: /\bcacaopoeder\b/i, english: "cocoa powder" },
  { pattern: /\bmelkpoeder\b/i, english: "milk powder" },
  { pattern: /\bvanille\b/i, english: "vanilla" },
  { pattern: /\bhazelnoten\b/i, english: "hazelnuts" },
  { pattern: /\bamandelen\b/i, english: "almonds" },
  { pattern: /\bplantaardig vet\b/i, english: "vegetable fat" },
  // Nordic (extra)
  { pattern: /\bmörk choklad\b/i, english: "dark chocolate" },
  { pattern: /\bmjölkchoklad\b/i, english: "milk chocolate" },
  { pattern: /\bkakaomassa\b/i, english: "cocoa mass" },
  { pattern: /\bkakaosmör\b/i, english: "cocoa butter" },
  { pattern: /\bmjölkpulver\b/i, english: "milk powder" },
  { pattern: /\bhasselnötter\b/i, english: "hazelnuts" },
  { pattern: /\bmandel\b/i, english: "almonds" },
];

const ENGLISH_FOOD_STEM_RE =
  /\b(sugar|salt|water|oil|flour|milk|cream|butter|cocoa|chocolate|lecithin|vanilla|vanillin|starch|protein|whey|casein|hazelnut|almond|emulsifier|flavor|flavour|caffeine|citric|acid|syrup|honey|oat|rice|wheat|soy|corn|pea|fiber|fibre|preservative|antioxidant|color|colour|dextrose|fructose|glucose|sucrose|lactose|gum|extract|powder|concentrate)\b/i;

/** Accented food words US labels use in English ("jalapeño", "Tajín", "crème fraîche"). */
const ENGLISH_LOANWORD_RE =
  /\b(?:jalape[ñn]os?|taj[íi]n|cr[èe]me(?: fra[îi]che| br[ûu]l[ée]e)?|pur[ée]e|caf[ée]|a[çc]a[íi]|pi[ñn][oó]n|pi[ñn]a(?: colada)?|entr[ée]e|saut[ée]ed|flamb[ée]|frapp[ée]|ros[ée]|souffl[ée]|pat[ée]|consomm[ée]|na[ïi]ve|fondue|pr[ée]cis|chipotl[ée]|a[ñn]ejo|cotija|g[ée]nois[e]|dulce de leche|manch[ée]go|jalape[ñn]o)\b/giu;

export function tokenHasNonEnglishCharacters(token: string): boolean {
  return NON_ENGLISH_CHAR_RE.test(token.replace(ENGLISH_LOANWORD_RE, ""));
}

export function tokenMatchesForeignFoodWord(token: string): boolean {
  return FOREIGN_INGREDIENT_WORD_RE.test(token);
}

/** True when a token still doesn't look like a standard English ingredient name. */
export function tokenNeedsEnglishNormalization(token: string): boolean {
  const raw = token.trim();
  if (!raw) return false;
  if (tokenHasNonEnglishCharacters(raw)) return true;
  if (tokenMatchesForeignFoodWord(raw)) return true;

  const lower = raw.toLowerCase();
  if (/\be\d{3}[a-z]?\b/i.test(raw)) return false;
  if (ENGLISH_FOOD_STEM_RE.test(lower)) return false;

  // Short tokens like "sel", "sel", ambiguous — check foreign map hits only
  if (raw.length <= 4 && tokenMatchesForeignFoodWord(raw)) return true;

  return tokenMatchesForeignFoodWord(raw);
}

export function labelNeedsEnglishNormalization(raw: string): boolean {
  const text = raw.trim();
  if (!text) return false;
  if (tokenHasNonEnglishCharacters(text)) return true;
  if (tokenMatchesForeignFoodWord(text)) return true;

  const tokens = text.split(/[,;]+/).map((t) => t.trim()).filter(Boolean);
  if (tokens.some(tokenNeedsEnglishNormalization)) return true;

  const latinLetters = (text.match(/[a-zA-Zæøåäöüéèêàçñąćęłńóśźż]/gi) ?? []).length;
  const totalLetters = (text.match(/\p{L}/gu) ?? []).length;
  if (totalLetters > 0 && latinLetters / totalLetters < 0.9) return true;

  return false;
}
