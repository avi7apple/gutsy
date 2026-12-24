/**
 * Ingredient database — ~420 pattern entries with graded risk levels.
 *
 * Concatenation order matters: the matcher does a linear first-match scan, so
 * more specific / higher-signal groups come first. In particular:
 *   - potassium bromate and bromated flour before every other flour
 *   - multilingual staples before English generics
 *   - processed derivatives (oils, emulsifiers, starches) before whole foods
 *     ("chicken fat" must match oils, not the whole-food "chicken")
 *   - "carbonated water" (flavor-acids) before inert "water"
 *   - inert entries last — neutral must be earned, never defaulted
 *
 * This module must stay React-Native-import-free: it is bundled by the
 * scripts/*.mjs esbuild pipeline for offline score generation.
 */

import { COLOR_ENTRIES } from "@/lib/ingredient-db/colors";
import { EMULSIFIER_ENTRIES } from "@/lib/ingredient-db/emulsifiers";
import { FLAVOR_ACID_ENTRIES } from "@/lib/ingredient-db/flavor-acids";
import { FLOUR_TREATMENT_ENTRIES } from "@/lib/ingredient-db/flour-treatment";
import { FORTIFICANT_ENTRIES } from "@/lib/ingredient-db/fortificants";
import { GUM_THICKENER_ENTRIES } from "@/lib/ingredient-db/gums-thickeners";
import { INERT_ENTRIES } from "@/lib/ingredient-db/inert";
import { MULTILINGUAL_ENTRIES } from "@/lib/ingredient-db/multilingual";
import { OIL_FAT_ENTRIES } from "@/lib/ingredient-db/oils-fats";
import { PRESERVATIVE_ENTRIES } from "@/lib/ingredient-db/preservatives";
import { PROTEIN_DAIRY_ENTRIES } from "@/lib/ingredient-db/proteins-dairy";
import { SWEETENER_ENTRIES } from "@/lib/ingredient-db/sweeteners";
import { WHOLE_FOOD_ENTRIES } from "@/lib/ingredient-db/whole-foods";
import type { IngredientDbEntry, RiskLevel } from "@/lib/ingredient-db/types";

export type {
  IngredientCategory,
  IngredientDbEntry,
  IngredientImpact,
  IngredientTier,
  RiskLevel,
} from "@/lib/ingredient-db/types";
export { isKnownInert } from "@/lib/ingredient-db/inert";

export const INGREDIENT_DB: IngredientDbEntry[] = [
  ...FLOUR_TREATMENT_ENTRIES,
  ...MULTILINGUAL_ENTRIES,
  ...SWEETENER_ENTRIES,
  ...OIL_FAT_ENTRIES,
  ...EMULSIFIER_ENTRIES,
  ...GUM_THICKENER_ENTRIES,
  ...PRESERVATIVE_ENTRIES,
  ...COLOR_ENTRIES,
  ...FLAVOR_ACID_ENTRIES,
  ...PROTEIN_DAIRY_ENTRIES,
  ...WHOLE_FOOD_ENTRIES,
  ...FORTIFICANT_ENTRIES,
  ...INERT_ENTRIES,
];

const E_NUMBER_TOKEN_RE = /\b(?:e|ins)[\s.-]?(\d{3,4}[a-z]?)\b/gi;

/** Extract normalized E-number tokens ("e472a") from a raw ingredient string. */
export function extractENumbers(text: string): string[] {
  const found: string[] = [];
  let match: RegExpExecArray | null;
  E_NUMBER_TOKEN_RE.lastIndex = 0;
  while ((match = E_NUMBER_TOKEN_RE.exec(text)) !== null) {
    found.push(`e${match[1].toLowerCase()}`);
  }
  return found;
}

/**
 * Match a cleaned, lowercased ingredient token against the DB.
 * Tries regex patterns first (specific-first order), then E-number aliases so
 * "E 472a" / "E-472a" / "INS 472a" resolve to their named entries.
 */
export function matchIngredientDbEntry(matchText: string): IngredientDbEntry | null {
  for (const entry of INGREDIENT_DB) {
    if (entry.pattern.test(matchText)) return entry;
  }
  const eNumbers = extractENumbers(matchText);
  if (eNumbers.length > 0) {
    for (const entry of INGREDIENT_DB) {
      if (entry.eNumbers?.some((e) => eNumbers.includes(e))) return entry;
    }
  }
  return null;
}

/** Scoring weight for one matched ingredient at a given risk level. */
export function riskWeightForLevel(level: RiskLevel): number {
  switch (level) {
    case 4: return 5.5;
    case 3: return 3.2;
    case 2: return 1.6;
    case 1: return 0.6;
    default: return 0;
  }
}
