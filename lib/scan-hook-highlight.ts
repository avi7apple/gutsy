import { lookupAdditiveProfile } from "@/lib/additive-profiles";
import type { ProductInsight } from "@/types/product-scan";

/** Common dye/additive aliases so an ad hook like "Red 40" matches the label. */
const ALIASES: Record<string, string[]> = {
  "red 40": ["allura red", "e129", "red dye 40", "fd&c red no. 40"],
  "yellow 5": ["tartrazine", "e102", "fd&c yellow no. 5"],
  "yellow 6": ["sunset yellow", "e110"],
  "blue 1": ["brilliant blue", "e133"],
  "red 3": ["erythrosine", "e127"],
  "titanium dioxide": ["e171"],
  "high fructose corn syrup": ["hfcs", "glucose-fructose syrup"],
  aspartame: ["e951"],
  "potassium bromate": ["e924"],
  bha: ["butylated hydroxyanisole", "e320"],
  bht: ["butylated hydroxytoluene", "e321"],
};

function candidatesFor(hook: string): string[] {
  const base = hook.trim().toLowerCase();
  if (!base) return [];
  const set = new Set<string>([base]);
  for (const alias of ALIASES[base] ?? []) set.add(alias);
  // Also map alias → canonical (e.g. user passes "allura red").
  for (const [canonical, aliases] of Object.entries(ALIASES)) {
    if (aliases.includes(base)) {
      set.add(canonical);
      for (const a of aliases) set.add(a);
    }
  }
  return Array.from(set);
}

function textMatches(haystack: string, needles: string[]): boolean {
  const lower = haystack.toLowerCase();
  return needles.some((n) => n.length > 1 && lower.includes(n));
}

export interface HookHighlight {
  /** Display name of the matched ingredient (label-cased hook). */
  name: string;
  /** One-sentence lead to prepend to the health summary. */
  sentence: string;
}

/**
 * If the ad hook ingredient appears in this product, return a short lead
 * sentence so the scan result opens by confirming exactly what the ad said.
 * Returns null when the hook doesn't apply (e.g. organic random scan).
 */
export function getHookHighlight(
  hookIngredient: string | undefined | null,
  insight: Pick<ProductInsight, "ingredients" | "atAGlance">,
): HookHighlight | null {
  if (!hookIngredient || !hookIngredient.trim()) return null;

  const needles = candidatesFor(hookIngredient);
  if (needles.length === 0) return null;

  const ingredientNames = (insight.ingredients ?? []).map((i) => i.name).join(" | ");
  const additiveNames = (insight.atAGlance?.additives ?? []).map((a) => a.name).join(" | ");

  const matched =
    textMatches(ingredientNames, needles) || textMatches(additiveNames, needles);
  if (!matched) return null;

  const displayName = hookIngredient.trim();
  const profile = lookupAdditiveProfile(displayName) ?? lookupAdditiveProfile(needles[0]);

  if (profile) {
    const firstSentence = profile.healthEffects
      .split(/(?<=[.!?])\s/)[0]
      ?.trim();
    if (firstSentence) {
      return { name: displayName, sentence: `Contains ${displayName}. ${firstSentence}` };
    }
  }

  return {
    name: displayName,
    sentence: `Contains ${displayName} — one of the ingredients flagged in this product.`,
  };
}
