/**
 * Extract the best available ingredient list from an Open Food Facts product payload.
 */

import { englishRank, languageOf, type TextLanguage } from "@/lib/english-text";
import { stripIngredientMarkup } from "@/lib/ingredient-normalize";

type OffIngredientNode = {
  text?: string;
  id?: string;
  percent?: number | string;
  percent_estimate?: number;
  ingredients?: OffIngredientNode[];
};

function flattenOffIngredientsArray(nodes: OffIngredientNode[] | undefined, depth = 0): string {
  if (!Array.isArray(nodes) || nodes.length === 0) return "";

  const parts: string[] = [];
  for (const node of nodes) {
    const text = stripIngredientMarkup((node.text ?? node.id ?? "").trim());
    if (!text) continue;

    const pct = node.percent_estimate ?? node.percent;
    const pctLabel =
      typeof pct === "number" && Number.isFinite(pct)
        ? ` (${Math.round(pct)}%)`
        : typeof pct === "string" && pct.trim()
          ? ` (${pct.trim()}%)`
          : "";

    if (Array.isArray(node.ingredients) && node.ingredients.length > 0 && depth < 2) {
      const nested = flattenOffIngredientsArray(node.ingredients, depth + 1);
      if (nested) {
        parts.push(`${text}${pctLabel} (${nested})`);
        continue;
      }
    }

    parts.push(`${text}${pctLabel}`);
  }

  return parts.join(", ");
}

function countIngredientTokens(raw: string): number {
  return raw.split(/[,;]+/).map((t) => t.trim()).filter((t) => t.length > 1).length;
}

function scoreIngredientText(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;

  let score = Math.min(trimmed.length, 800) / 10;
  score += countIngredientTokens(trimmed) * 8;

  const lower = trimmed.toLowerCase();
  const englishHits = [
    "wheat",
    "flour",
    "sugar",
    "salt",
    "oil",
    "water",
    "milk",
    "soy",
    "starch",
    "preservative",
    "emulsif",
    "cocoa",
    "chocolate",
    "lecithin",
    "vanilla",
    "butter",
  ].filter((w) => lower.includes(w)).length;
  score += englishHits * 6;

  if (/ingredients_text_en/.test(lower)) score += 5;
  if (/_en\b|_en_/.test(lower)) score += 4;
  if (/\b(hvetemel|palmeolje|zutaten|ingredienser|chocolat|cioccolato|schokolade|kakaomasse|beurre de cacao|pâte de cacao)\b/i.test(trimmed)) {
    score -= 12;
  }

  return score;
}

function collectOffIngredientTextFields(product: Record<string, unknown>): string[] {
  const out: string[] = [];
  const priorityKeys = [
    "ingredients_text_en",
    "ingredients_text_en_imported",
    "ingredients_text_fr",
    "ingredients_text_de",
    "ingredients_text_it",
    "ingredients_text_es",
    "ingredients_text_nl",
    "ingredients_text",
    "ingredients_text_with_allergens_en",
    "ingredients_text_with_allergens",
  ];

  for (const key of priorityKeys) {
    const val = product[key];
    if (typeof val === "string" && val.trim()) out.push(stripIngredientMarkup(val.trim()));
  }

  for (const [key, val] of Object.entries(product)) {
    if (!key.startsWith("ingredients_text")) continue;
    if (priorityKeys.includes(key)) continue;
    if (typeof val === "string" && val.trim()) out.push(stripIngredientMarkup(val.trim()));
  }

  return out;
}

export type OffIngredients = { text: string; language: TextLanguage };

/**
 * Pick the best ingredient list from an OFF product object, English first.
 *
 * A record can carry the list in several languages, and its `_en` field is not
 * always English (we have seen Italian filed there). So each candidate is
 * checked, and a verified-English list wins even over a longer foreign one;
 * only when no list is English do we fall back to the best of what exists.
 */
export function extractOffIngredientsWithLanguage(
  product: Record<string, unknown>,
): OffIngredients | undefined {
  const fromArray = flattenOffIngredientsArray(
    product.ingredients as OffIngredientNode[] | undefined,
  );

  const candidates = [...collectOffIngredientTextFields(product), fromArray]
    .map((text) => stripIngredientMarkup((text ?? "").trim()))
    .filter(Boolean);
  if (candidates.length === 0) return undefined;

  let best: OffIngredients | undefined;
  let bestRank = -1;
  let bestScore = -Infinity;
  for (const text of candidates) {
    const language = languageOf(text);
    const rank = englishRank(language);
    const score = scoreIngredientText(text);
    if (rank > bestRank || (rank === bestRank && score > bestScore)) {
      best = { text, language };
      bestRank = rank;
      bestScore = score;
    }
  }
  return best;
}

/** Pick the best ingredient string from an OFF product object. */
export function extractOffIngredients(product: Record<string, unknown>): string | undefined {
  return extractOffIngredientsWithLanguage(product)?.text || undefined;
}

export function scoreIngredientListQuality(raw?: string): number {
  if (!raw?.trim()) return 0;
  return scoreIngredientText(raw);
}
