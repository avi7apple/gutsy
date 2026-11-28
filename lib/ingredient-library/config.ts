/**
 * Where barcode scans get their ingredient card text.
 *
 * - "library": Gutsy's rules rate each ingredient and the bundled, reviewed
 *   ingredient library writes the card. No AI calls for ingredients.
 * - "ai": the previous path (the "ingredients" and "ingredient_details" AI calls).
 *
 * To switch back without a code change, build with
 * EXPO_PUBLIC_INGREDIENT_TEXT_SOURCE=ai.
 */
export type IngredientTextSource = "library" | "ai";

export const INGREDIENT_TEXT_SOURCE: IngredientTextSource =
  process.env.EXPO_PUBLIC_INGREDIENT_TEXT_SOURCE === "ai" ? "ai" : "library";
