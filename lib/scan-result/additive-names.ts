/**
 * Is this ingredient an additive? Decides the "Additive" tag on an ingredient row and
 * the "N additives" count above the rows, so the two always agree.
 *
 * Display only. The Gutsy score uses detectAdditives, whose list is deliberately
 * shorter; adding names there would move scores.
 */
import { lookupAdditiveProfile } from "@/lib/additive-profiles";
import { INGREDIENT_DB, matchIngredientDbEntry } from "@/lib/ingredient-db";
import { lookupIngredient } from "@/lib/ingredient-library";
import { stripIngredientMarkup } from "@/lib/ingredient-normalize";
import { BENIGN_ADDITIVE_CODES, isKnownAdditiveName } from "@/lib/scan-result/additive-detection";

/** "Preservatives (potassium sorbate, …)": names a kind of additive, not one. */
const CLASS_NAME =
  /^(?:acids?|acidity regulator|anti-?caking agent|antioxidant|colou?r(?:ing)?|emulsifier|firming agent|flavou?r enhancer|flour treatment agent|preservative|stabili[sz]er|sweetener|thickener)s?$/i;

export function isAdditiveClassName(name: string): boolean {
  return CLASS_NAME.test(name.trim());
}

/** Real additives our ingredient records hold no E-number for. */
const NAMED_ADDITIVE =
  /\bflavou?r(?:ing)?s?$|\bcolou?r(?:ing)?s?\b|\bmonk ?fruit extract\b|\bvanillin\b|\bgum$|sodium diphosphate$|^(?:l-)?cysteine\b|^citrates?$|guanylate$|^sodium gluconate$|succinate$|^succinic acid$/i;

/** Food (or a vitamin) even though some of these also have an E-number, e.g. gelatin or riboflavin. */
const FOOD_CATEGORIES = new Set(["whole_food", "protein", "fortificant", "inert", "oil"]);

/** Enzymes (E1100–1105) and plain caramel, which on a US label is usually the candy. */
const NOT_COUNTED_CODE = /^e(?:110\d|150)$/;

function countsAsAdditive(code: string): boolean {
  return !NOT_COUNTED_CODE.test(code) && !BENIGN_ADDITIVE_CODES.has(code.replace(/\D/g, ""));
}

/** Rows can carry a rule's group name ("Phosphate Salts"), which its own pattern doesn't match. */
const RULE_BY_NAME = new Map(INGREDIENT_DB.map((entry) => [entry.displayName.toLowerCase(), entry]));

export function isAdditiveName(name: string): boolean {
  const clean = stripIngredientMarkup(name).trim();
  const lower = clean.toLowerCase();
  if (!clean || lower === "starch") return false;
  if (isKnownAdditiveName(clean) || lookupAdditiveProfile(clean) || NAMED_ADDITIVE.test(clean) || CLASS_NAME.test(clean)) return true;

  const entry = lookupIngredient(clean);
  const rule = RULE_BY_NAME.get(lower) ?? matchIngredientDbEntry(lower);
  // The library first: it is matched on the whole name, the rules on any word in it.
  for (const { category, codes } of [
    { category: entry?.rating.category, codes: entry?.eNumber ? [entry.eNumber] : [] },
    { category: rule?.category, codes: rule?.eNumbers ?? [] },
  ]) {
    if (!category || FOOD_CATEGORIES.has(category)) continue;
    if (category === "color" && !/\bjuice\b/.test(lower)) return true;
    if (codes.some(countsAsAdditive)) return true;
  }
  return false;
}
