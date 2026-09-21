/**
 * Quality tiers within Discover leaves for Better Alternatives matching.
 * Alternatives-only — Discover browse still uses leaf subcategories.
 */

import {
  detectGenericLeafArchetype,
  GENERIC_LEAF_KEYS,
  getGenericArchetypeOffSearchTerms,
  getGenericRelatedArchetypes,
  getLeafAlternativeProfile,
  isGenericArchetype,
  isLegacyLeafKey,
  type ArchetypeProductInput,
  type GenericLeafArchetypeId,
  type GenericLeafKey,
} from "@/lib/alternative-leaf-profiles";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import type { FoodCategoryKey } from "@/lib/food-categories";
import { normalizeLeafKey } from "@/lib/food-categories";
import type { ProductInfo } from "@/lib/product-lookup";

export type { ArchetypeProductInput };

export const MIN_GUT_DELTA = 15;
export const CROSS_TIER_MIN_GUT_DELTA = 15;
/** Minimum gut delta for same-tier peer picks when strict +15 yields zero (top-tier only). */
export const PEER_GUT_MIN_DELTA = 0;
/** Display tiers for category-leader alternatives. */
export const ALTERNATIVE_GREEN_MIN = 70;
export const ALTERNATIVE_MEDIUM_HIGH_MIN = 65;
export const ALTERNATIVE_CATEGORY_LEADER_MIN = 58;
/** Minimum Gutsy score before showing "already one of the better choices" empty copy. */
export const ALREADY_BEST_IN_CATEGORY_MIN_SCORE = 80;
/** Scans at or below this score always attempt category-leader fallback picks. */
export const ALTERNATIVES_FALLBACK_MAX_SCORE = 75;

const ALREADY_BEST_MESSAGE = "Already one of the better choices in this category.";
const PEER_EMPTY_MESSAGE = "Explore other top picks in this category.";
const BUILDING_PICKS_MESSAGE = "We're still building top picks for this category.";

export function shouldUseAlternativesFallback(currentScore?: number): boolean {
  return typeof currentScore === "number" && currentScore <= ALTERNATIVES_FALLBACK_MAX_SCORE;
}

export function getAlternativesEmptyMessage(currentScore?: number): string {
  if (
    typeof currentScore === "number" &&
    currentScore >= ALREADY_BEST_IN_CATEGORY_MIN_SCORE
  ) {
    return ALREADY_BEST_MESSAGE;
  }
  if (
    typeof currentScore === "number" &&
    currentScore > ALTERNATIVES_FALLBACK_MAX_SCORE &&
    currentScore < ALREADY_BEST_IN_CATEGORY_MIN_SCORE
  ) {
    return PEER_EMPTY_MESSAGE;
  }
  return BUILDING_PICKS_MESSAGE;
}

export type LegacyArchetypeId =
  | "standard"
  | "conventional_soda"
  | "diet_zero_soda"
  | "functional_soda"
  | "sweet_cereal"
  | "plain_cereal"
  | "flavored_yogurt"
  | "plain_greek_yogurt"
  | "fried_chips"
  | "baked_air_popped"
  | "conventional_cookie"
  | "better_for_you_cookie"
  | "indulgent_ice_cream"
  | "better_for_you_ice_cream";

export type AlternativeArchetypeId = LegacyArchetypeId | GenericLeafArchetypeId;

export { GENERIC_LEAF_KEYS, type GenericLeafKey, type GenericLeafArchetypeId };

/** Known US functional / wellness soda barcodes (Olipop, Poppi, Zevia, etc.), canonical 12-digit form. */
const FUNCTIONAL_SODA_BARCODES = new Set([
  "850027702889",
  "850027702896",
  "850027702919",
  "850027702193",
  "860003223307",
  "860003223390",
  "810063710309",
  "810063711054",
  "810063710071",
  "810063710323",
  "810063710880",
  "849429003410",
  "849429003380",
  "849429003304",
]);

/** Higher rank = healthier / more premium tier within a leaf. */
const LEGACY_ARCHETYPE_TIER_RANK: Record<LegacyArchetypeId, number> = {
  standard: 0,
  conventional_soda: 1,
  conventional_cookie: 1,
  fried_chips: 1,
  sweet_cereal: 1,
  flavored_yogurt: 1,
  indulgent_ice_cream: 1,
  diet_zero_soda: 2,
  baked_air_popped: 2,
  better_for_you_cookie: 2,
  better_for_you_ice_cream: 2,
  plain_cereal: 3,
  plain_greek_yogurt: 3,
  functional_soda: 3,
};

const FUNCTIONAL_SODA_BRANDS =
  /\b(olipop|poppi|zevia|culture pop|culture\s*pop|virgil'?s|health-ade|health ade|spindrift)\b/i;

const DIET_ZERO_PATTERNS =
  /\b(diet|zero sugar|sugar free|sugar-free|no sugar|naturally sweetened with stevia)\b/i;

const PREBIOTIC_SODA_INGREDIENTS =
  /\b(prebiotic|inulin|chicory root|olismart|jerusalem artichoke|cassava root fiber)\b/i;

const PLAIN_CEREAL_PATTERNS =
  /\b(shredded wheat|plain bran|bran flakes|100% whole grain oats|old fashioned oats|steel cut|unfrosted|plain cheerios|original cheerios)\b/i;

const SWEET_CEREAL_PATTERNS =
  /\b(frosted|honey nut|froot loops|lucky charms|cinnamon toast|cap'?n crunch|trix|sugar|sweet|chocolate|cocoa puffs|fruity|marshmallow)\b/i;

const PLAIN_GREEK_YOGURT =
  /\b(plain|unsweetened|nonfat greek|0% greek|whole milk greek)\b.*\b(yogurt|yoghurt|skyr)\b|\b(yogurt|yoghurt|skyr)\b.*\b(plain|unsweetened)\b/i;

const BAKED_CHIP_PATTERNS =
  /\b(baked|popped|air popped|air-popped|popchips|veggie straws|sensible portions)\b/i;

const BETTER_COOKIE_PATTERNS =
  /\b(simple mills|partake|highkey|lenny|l[e']?onard|back to nature|nana's|madegood)\b/i;

const BETTER_ICE_CREAM_PATTERNS =
  /\b(halo top|enlightened|yasso|rebel ice|rebel\b|nick'?s|skinny cow|arctic zero|breyers carbsmart|carb smart|light ice cream|keto ice cream|protein ice cream|greek yogurt bar)\b/i;

const INDULGENT_ICE_CREAM_PATTERNS =
  /\b(ben\s*&?\s*jerry|haagen|häagen|talenti|magnum|breyers|friendly'?s|turkey hill premium|cold stone)\b/i;

function productText(p: ArchetypeProductInput): string {
  return `${p.name} ${p.brand ?? ""} ${p.ingredients ?? ""} ${p.categories ?? ""}`.toLowerCase();
}

function normalizeArchetypeBarcode(barcode?: string): string {
  return canonicalBarcodeKey(String(barcode ?? ""));
}

function detectSodaArchetype(p: ArchetypeProductInput): AlternativeArchetypeId {
  const text = productText(p);
  const sugar = p.nutrition?.sugar_g ?? null;
  const fiber = p.nutrition?.fiber_g ?? 0;
  const barcodeKey = normalizeArchetypeBarcode(p.barcode);

  if (barcodeKey && FUNCTIONAL_SODA_BARCODES.has(barcodeKey)) return "functional_soda";
  if (FUNCTIONAL_SODA_BRANDS.test(text)) return "functional_soda";
  if (PREBIOTIC_SODA_INGREDIENTS.test(text) && /\b(soda|cola|sparkling|tonic)\b/i.test(text)) {
    return "functional_soda";
  }
  if (fiber >= 5 && sugar != null && sugar <= 10) return "functional_soda";

  if (DIET_ZERO_PATTERNS.test(text)) return "diet_zero_soda";
  if (sugar != null && sugar <= 1 && /\b(cola|soda|sprite|pepsi|coke|dr pepper|root beer)\b/i.test(text)) {
    return "diet_zero_soda";
  }

  return "conventional_soda";
}

function detectCerealArchetype(p: ArchetypeProductInput): AlternativeArchetypeId {
  const text = productText(p);
  const sugar = p.nutrition?.sugar_g ?? null;

  if (PLAIN_CEREAL_PATTERNS.test(text)) return "plain_cereal";
  if (sugar != null && sugar <= 6 && !SWEET_CEREAL_PATTERNS.test(text)) return "plain_cereal";
  if (SWEET_CEREAL_PATTERNS.test(text)) return "sweet_cereal";
  if (sugar != null && sugar >= 10) return "sweet_cereal";
  return "sweet_cereal";
}

function detectYogurtArchetype(p: ArchetypeProductInput): AlternativeArchetypeId {
  const text = productText(p);
  if (PLAIN_GREEK_YOGURT.test(text)) return "plain_greek_yogurt";
  if (/\b(plain|unsweetened)\b/i.test(text) && /\b(yogurt|yoghurt|skyr)\b/i.test(text)) {
    return "plain_greek_yogurt";
  }
  return "flavored_yogurt";
}

function detectChipsArchetype(p: ArchetypeProductInput): AlternativeArchetypeId {
  const text = productText(p);
  if (BAKED_CHIP_PATTERNS.test(text)) return "baked_air_popped";
  return "fried_chips";
}

function detectCookieArchetype(p: ArchetypeProductInput): AlternativeArchetypeId {
  const text = productText(p);
  if (BETTER_COOKIE_PATTERNS.test(text)) return "better_for_you_cookie";
  return "conventional_cookie";
}

function detectIceCreamArchetype(p: ArchetypeProductInput): AlternativeArchetypeId {
  const text = productText(p);
  const sugar = p.nutrition?.sugar_g ?? null;
  const calories = p.nutrition?.calories ?? null;

  if (BETTER_ICE_CREAM_PATTERNS.test(text)) return "better_for_you_ice_cream";
  if (sugar != null && sugar <= 8 && /\b(light|low calorie|keto|protein|greek)\b/i.test(text)) {
    return "better_for_you_ice_cream";
  }
  if (INDULGENT_ICE_CREAM_PATTERNS.test(text)) return "indulgent_ice_cream";
  if (sugar != null && sugar >= 16) return "indulgent_ice_cream";
  if (calories != null && calories >= 260) return "indulgent_ice_cream";
  return "indulgent_ice_cream";
}

export function isLegacyArchetype(archetype: string): archetype is LegacyArchetypeId {
  return archetype in LEGACY_ARCHETYPE_TIER_RANK;
}

/** Detect quality tier for alternatives matching. */
export function detectAlternativeArchetype(
  leafKey: string,
  product: ArchetypeProductInput,
): AlternativeArchetypeId {
  const normalized = normalizeLeafKey(leafKey);
  switch (normalized as FoodCategoryKey) {
    case "soda":
      return detectSodaArchetype(product);
    case "cereals":
    case "cereal":
      return detectCerealArchetype(product);
    case "yogurt":
      return detectYogurtArchetype(product);
    case "chips":
      return detectChipsArchetype(product);
    case "cookies":
      return detectCookieArchetype(product);
    case "iceCream":
      return detectIceCreamArchetype(product);
    default: {
      const profile = getLeafAlternativeProfile(normalized);
      if (profile) return detectGenericLeafArchetype(profile, product);
      return "standard";
    }
  }
}

export function detectArchetypeFromProduct(
  leafKey: string,
  product: ProductInfo,
): AlternativeArchetypeId {
  return detectAlternativeArchetype(leafKey, {
    name: product.name,
    brand: product.brand,
    barcode: product.barcode,
    ingredients: product.ingredients,
    categories: product.categories,
    nutrition: product.nutrition,
  });
}

export function getArchetypeTierRank(archetype: AlternativeArchetypeId): number {
  if (isLegacyArchetype(archetype)) return LEGACY_ARCHETYPE_TIER_RANK[archetype];
  if (isGenericArchetype(archetype)) {
    return archetype.endsWith("_better_for_you") ? 2 : 1;
  }
  return 0;
}

/** True when candidate is a lower quality tier than current (e.g. functional → conventional). */
export function isArchetypeDowngrade(
  currentArchetype: AlternativeArchetypeId,
  candidateArchetype: AlternativeArchetypeId,
): boolean {
  if (currentArchetype === "standard" || candidateArchetype === "standard") return false;
  return getArchetypeTierRank(candidateArchetype) < getArchetypeTierRank(currentArchetype);
}

export type ArchetypeMatchPolicy = {
  sameTier: boolean;
  minDelta: number;
  crossTierAllowed: boolean;
};

export function archetypeMatchPolicy(
  currentArchetype: AlternativeArchetypeId,
  candidateArchetype: AlternativeArchetypeId,
): ArchetypeMatchPolicy {
  const sameTier = currentArchetype === candidateArchetype;
  return {
    sameTier,
    minDelta: sameTier ? MIN_GUT_DELTA : CROSS_TIER_MIN_GUT_DELTA,
    crossTierAllowed: !isArchetypeDowngrade(currentArchetype, candidateArchetype),
  };
}

/** OFF search terms keyed by archetype. */
export function getArchetypeOffSearchTerms(archetype: AlternativeArchetypeId): string[] {
  if (isGenericArchetype(archetype)) {
    return getGenericArchetypeOffSearchTerms(archetype);
  }

  switch (archetype) {
    case "functional_soda":
      return ["prebiotic soda", "olipop", "poppi soda", "functional soda"];
    case "diet_zero_soda":
      return ["diet cola", "zero sugar soda", "diet soda"];
    case "conventional_soda":
      return ["soft drinks", "cola", "carbonated drinks"];
    case "plain_cereal":
      return ["plain cereal", "shredded wheat", "bran cereal"];
    case "sweet_cereal":
      return ["breakfast cereals", "cereal"];
    case "plain_greek_yogurt":
      return ["plain greek yogurt", "unsweetened yogurt"];
    case "flavored_yogurt":
      return ["greek yogurt", "yogurt"];
    case "baked_air_popped":
      return ["baked chips", "popchips", "popped chips"];
    case "fried_chips":
      return ["potato chips", "tortilla chips"];
    case "better_for_you_cookie":
      return ["simple mills cookies", "better for you cookies"];
    case "conventional_cookie":
      return ["cookies", "sandwich cookies"];
    case "indulgent_ice_cream":
      return ["ice cream", "premium ice cream", "gelato"];
    case "better_for_you_ice_cream":
      return ["halo top", "light ice cream", "protein ice cream"];
    default:
      return [];
  }
}

/** All archetypes worth searching when same-tier pool is empty (same leaf). */
export function getRelatedArchetypesForLeaf(
  leafKey: string,
  primaryArchetype: AlternativeArchetypeId,
): AlternativeArchetypeId[] {
  const normalized = normalizeLeafKey(leafKey);
  if (isLegacyLeafKey(normalized)) {
    const byLeaf: Partial<Record<string, AlternativeArchetypeId[]>> = {
      soda: ["functional_soda", "diet_zero_soda", "conventional_soda"],
      cereals: ["plain_cereal", "sweet_cereal"],
      yogurt: ["plain_greek_yogurt", "flavored_yogurt"],
      chips: ["baked_air_popped", "fried_chips"],
      cookies: ["better_for_you_cookie", "conventional_cookie"],
      iceCream: ["better_for_you_ice_cream", "indulgent_ice_cream"],
    };
    const list = byLeaf[normalized] ?? [primaryArchetype];
    const currentRank = getArchetypeTierRank(primaryArchetype);
    return list.filter(
      (a) => a !== primaryArchetype && getArchetypeTierRank(a) > currentRank,
    );
  }

  return getGenericRelatedArchetypes(normalized, primaryArchetype);
}

/** True when no higher quality tier exists in this leaf (e.g. functional_soda). */
export function isTopTierArchetype(
  leafKey: string,
  archetype: AlternativeArchetypeId,
): boolean {
  return getRelatedArchetypesForLeaf(leafKey, archetype).length === 0;
}

/** Peer picks allow same-tier products at or above the normalized current score. */
export function meetsPeerGutDelta(currentGut: number, candidateGut: number): boolean {
  return Math.round(candidateGut) - Math.round(currentGut) >= PEER_GUT_MIN_DELTA;
}

/** Mirror beverage-tier gut floors from computeScores for fair delta comparison. */
export function normalizeComparisonGutScore(
  gut: number | undefined,
  archetype: AlternativeArchetypeId,
): number {
  const rounded = Math.round(gut ?? 0);
  switch (archetype) {
    case "functional_soda":
      return Math.max(rounded, 58);
    case "diet_zero_soda":
      return Math.max(rounded, 48);
    default:
      return rounded;
  }
}
