/**
 * Ingredient database types.
 *
 * Every entry carries both a UI impact (color) and a numeric riskLevel that
 * feeds the scoring engine's ingredient-quality pillar.
 *
 * Consistency rule (enforced by test-ingredient-db.ts):
 *   riskLevel 0 → impact "neutral"   (genuinely inert: water, nitrogen)
 *   riskLevel 1 → impact "positive" or "moderate"
 *   riskLevel 2 → impact "moderate"
 *   riskLevel 3 → impact "negative"  (elevated concern: carrageenan, polysorbates, artificial colors)
 *   riskLevel 4 → impact "negative"  (high concern: trans fat, TBHQ/BHA, nitrites, HFCS)
 */

export type IngredientImpact = "negative" | "moderate" | "positive" | "neutral";
export type IngredientTier = "main" | "supporting" | "micro";

export type RiskLevel = 0 | 1 | 2 | 3 | 4;

export type IngredientCategory =
  | "sweetener"
  | "emulsifier"
  | "gum"
  | "preservative"
  | "color"
  | "flavor"
  | "oil"
  | "protein"
  | "whole_food"
  | "fortificant"
  | "inert"
  | "other";

export interface IngredientDbEntry {
  pattern: RegExp;
  displayName: string;
  impact: IngredientImpact;
  riskLevel: RiskLevel;
  tier: IngredientTier;
  category?: IngredientCategory;
  /** Lowercase normalized E-number aliases, e.g. ["e472a"]. Matched against
   * "E 472a" / "E-472a" / "INS 472a" token forms. */
  eNumbers?: string[];
  why: string;
}
