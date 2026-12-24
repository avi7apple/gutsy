/**
 * Does a product fit this person's diet and allergies?
 *
 * Scores already drop for allergies and sensitivities, but a lower score alone doesn't
 * keep an allergen out of a list of suggestions, and diet isn't part of the score at all.
 * Everything Gutsy suggests (swaps, Discover's personal picks) goes through here.
 */
import { normalizeProductForScoring } from "@/lib/ingredient-normalize";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { ProductInfo } from "@/lib/product-lookup";
import { getUserAdjustments } from "@/lib/scoring-engine";

const DAIRY = /milk|whey|casein|cream|butter|cheese|yogurt|lactose|\bghee\b/;
const MEAT_AND_FISH =
  /gelatin|collagen|\bbeef|\bpork|\bbacon\b|\bham\b|\blard\b|\btallow\b|chicken|\bturkey\b|\blamb\b|\bveal\b|fish|anchov|\btuna\b|salmon|sardine|\bcod\b|shrimp|prawn|\bcrab\b|lobster|\bclams?\b|oyster sauce|\bcarmine\b/;
const EGGS_AND_HONEY = /\beggs?\b|\bhoney\b/;
const GLUTEN = /wheat|barley|\brye\b|\bmalt(?:ed)?\b|\bspelt\b|semolina|\bfarro\b|triticale|\bdurum\b/;

/** By the start of the saved diet label ("Dairy-free", "Keto / low-carb"). */
const DIET_EXCLUDES: Record<string, RegExp[]> = {
  vegan: [DAIRY, MEAT_AND_FISH, EGGS_AND_HONEY],
  vegetarian: [MEAT_AND_FISH],
  "dairy-free": [DAIRY],
  "gluten-free": [GLUTEN],
};

/**
 * Ingredients that only sound like something excluded ("sunflower seed butter",
 * "oat milk", "buckwheat"). Removed first, so good options aren't turned away for them.
 */
const LOOKALIKES =
  /\b(?:sunflower|pumpkin|sesame|hemp|seed|nut|peanut|almond|cashew|hazelnut|pecan|walnut|pistachio|macadamia|cocoa|cacao|shea|coconut|soy|oat|rice)(?:\s+seed)?\s+(?:butter|milk|cream)s?\b|\bcream of tartar\b|\bbutternut\b|\bbutter (?:beans?|lettuce)\b|\bmilk thistle\b|\bbuckwheat\b|\bgluten[- ]free\b|\b(?:dairy|milk|lactose)[- ]free\b/g;

export function fitsDiet(product: ProductInfo, diet: string | null | undefined): boolean {
  const key = (diet ?? "").toLowerCase();
  if (key.startsWith("keto")) return (product.nutrition?.sugar_g ?? 100) <= 10;
  const excludes = Object.entries(DIET_EXCLUDES).find(([k]) => key.startsWith(k))?.[1];
  if (!excludes) return true;
  const ingredients = (product.ingredients ?? "").toLowerCase().replace(LOOKALIKES, " ");
  return !excludes.some((re) => re.test(ingredients));
}

const hasRestrictions = (profile: OnboardingProfile): boolean =>
  (profile.allergies ?? []).some((a) => a !== "none") || Boolean(profile.diet && !/^no preference/i.test(profile.diet));

/**
 * Safe to suggest: fits the diet and holds none of their allergens. Without an
 * ingredient list there's no way to know, so it isn't suggested to someone who has either.
 */
export function fitsProfile(product: ProductInfo, profile: OnboardingProfile | null | undefined): boolean {
  if (!profile || !hasRestrictions(profile)) return true;
  if (!product.ingredients?.trim()) return false;
  return (
    fitsDiet(product, profile.diet) &&
    !getUserAdjustments(normalizeProductForScoring(product), profile).some((a) => a.kind === "allergy")
  );
}

/** Stricter, for picks we volunteer: nothing on their sensitivity list either. */
export function clearOfWatchList(product: ProductInfo, profile: OnboardingProfile | null | undefined): boolean {
  if (!profile) return true;
  return fitsProfile(product, profile) && getUserAdjustments(normalizeProductForScoring(product), profile).length === 0;
}
