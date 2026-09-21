/**
 * Data-driven Better Alternatives profiles for generic 2-tier leaves.
 * Legacy multi-tier leaves (soda, cereals, yogurt, chips, cookies, ice cream)
 * stay in alternative-archetypes.ts.
 */

import type { FoodCategoryKey } from "@/lib/food-categories";
import { FOOD_CATEGORIES } from "@/lib/food-categories";

export type ArchetypeProductInput = {
  name: string;
  brand?: string;
  barcode?: string;
  ingredients?: string;
  categories?: string;
  nutrition?: {
    sugar_g?: number;
    fiber_g?: number;
    calories?: number;
  };
};

export const LEGACY_LEAF_KEYS = new Set<FoodCategoryKey>([
  "cereals",
  "cereal",
  "soda",
  "yogurt",
  "chips",
  "cookies",
  "iceCream",
]);

/** All leaves using `{leaf}_conventional` / `{leaf}_better_for_you` archetypes. */
export const GENERIC_LEAF_KEYS = [
  "oatmeal",
  "pancakeMix",
  "popcorn",
  "pretzels",
  "nuts",
  "crackers",
  "candy",
  "chocolate",
  "granolaBars",
  "fruitSnacks",
  "bars",
  "driedFruit",
  "energyDrinks",
  "sportsDrinks",
  "juice",
  "tea",
  "coffee",
  "water",
  "meltDrinks",
  "kombucha",
  "kefir",
  "milk",
  "plantMilk",
  "cheese",
  "butter",
  "instantNoodles",
  "pasta",
  "macAndCheese",
  "bread",
  "bagels",
  "tortillas",
  "muffins",
  "pastries",
  "frozenPizza",
  "frozenMeals",
  "frozenFries",
  "frozenVegetables",
  "ketchup",
  "mustard",
  "mayonnaise",
  "salsa",
  "hotSauce",
  "bbqSauce",
  "soySauce",
  "pastaSauce",
  "saladDressing",
  "peanutButter",
  "jam",
  "hummus",
  "cannedSoup",
  "cannedBeans",
  "cannedTuna",
  "cannedVegetables",
  "bacon",
  "sausage",
  "hotDogs",
  "deli",
  "proteinBars",
  "proteinPowder",
  "rice",
  "quinoa",
  "bakingMix",
  "flour",
  "oils",
  "honey",
  "sweeteners",
  "seasoning",
  "pickles",
  "olives",
  "plantMeat",
  "tofu",
  "eggs",
  "babyFood",
  "petFood",
  "wine",
  "beer",
  "seltzer",
  "spirits",
] as const satisfies readonly FoodCategoryKey[];

export type GenericLeafKey = (typeof GENERIC_LEAF_KEYS)[number];
export type GenericLeafArchetypeId =
  | `${GenericLeafKey}_conventional`
  | `${GenericLeafKey}_better_for_you`;

export type LeafAlternativeProfile = {
  leafKey: GenericLeafKey;
  conventionalArchetype: GenericLeafArchetypeId;
  betterArchetype: GenericLeafArchetypeId;
  betterBrandPatterns: RegExp[];
  conventionalBrandPatterns?: RegExp[];
  betterMaxSugarG?: number;
  offTermsConventional: string[];
  offTermsBetter: string[];
};

export const SHARED_BETTER_BRAND_PATTERNS: RegExp[] = [
  /\b(organic|simple mills|annie'?s|amy'?s|dave'?s killer|rxbar|kind\b|siete|primal kitchen|applegate|lakanto|sprouted|bragg|bob'?s red mill|wild earth|blue buffalo|happy baby|plum organics|earth'?s best|banza|barilla whole wheat|nature'?s own|stonyfield|horizon organic)\b/i,
];

export const SHARED_BETTER_NAME_PATTERNS =
  /\b(organic|whole grain|unsweetened|no sugar added|low sodium|light|natural|sprouted|grass.?fed|pasture.?raised|no artificial|non.?gmo)\b/i;

function archetypeFor(leaf: GenericLeafKey, tier: "conventional" | "better_for_you"): GenericLeafArchetypeId {
  return `${leaf}_${tier}` as GenericLeafArchetypeId;
}

function defaultOffTerms(leaf: GenericLeafKey): { conventional: string[]; better: string[] } {
  const def = FOOD_CATEGORIES[leaf];
  const base = def?.searchTerms?.length ? def.searchTerms.slice(0, 3) : [leaf];
  return {
    conventional: base,
    better: [...base, "organic", "better for you"],
  };
}

type ProfileOverride = Partial<
  Pick<
    LeafAlternativeProfile,
    | "betterBrandPatterns"
    | "conventionalBrandPatterns"
    | "betterMaxSugarG"
    | "offTermsConventional"
    | "offTermsBetter"
  >
>;

const PROFILE_OVERRIDES: Partial<Record<GenericLeafKey, ProfileOverride>> = {
  instantNoodles: {
    offTermsConventional: ["ramen", "instant noodles", "noodle soup"],
    offTermsBetter: ["low sodium ramen", "organic ramen", "rice noodles"],
    conventionalBrandPatterns: [/\b(nissin|maruchan|shin ramyun|top ramen)\b/i],
    betterBrandPatterns: [/\b(lotus foods|annie chun|organic|low sodium)\b/i],
  },
  frozenMeals: {
    betterBrandPatterns: [/\b(amy'?s|evol|saffron road|luvo|healthy choice simply)\b/i],
    conventionalBrandPatterns: [/\b(stouffer|hungry.?man|banquet|marie callender)\b/i],
  },
  frozenPizza: {
    betterBrandPatterns: [/\b(amy'?s|caulipower|against the grain|organic)\b/i],
    conventionalBrandPatterns: [/\b(digiorno|red baron|totino)\b/i],
  },
  proteinBars: {
    betterBrandPatterns: [/\b(rxbar|kind|larabar|perfect bar|rise bar)\b/i, ...SHARED_BETTER_BRAND_PATTERNS],
    betterMaxSugarG: 8,
  },
  candy: {
    betterBrandPatterns: [/\b(unreal|smart sweets|lily'?s|hu kitchen|yumearth)\b/i],
    betterMaxSugarG: 6,
  },
  chocolate: {
    betterBrandPatterns: [/\b(lily'?s|hu kitchen|alter eco|endangered species|green.?black)\b/i],
    betterMaxSugarG: 8,
  },
  energyDrinks: {
    betterBrandPatterns: [/\b(celsius|clean cause|guayaki|runa|yerba mate)\b/i],
    conventionalBrandPatterns: [/\b(red bull|monster|rockstar|bang)\b/i],
    betterMaxSugarG: 3,
  },
  sportsDrinks: {
    betterBrandPatterns: [/\b(bodyarmor lyte|nooma|lmnt|propel)\b/i],
    conventionalBrandPatterns: [/\b(gatorade|powerade)\b/i],
    betterMaxSugarG: 2,
  },
  popcorn: {
    betterBrandPatterns: [/\b(skinny pop|boom chicka pop|lesserevil|quinn)\b/i],
    conventionalBrandPatterns: [/\b(ormville|act ii|jolly time)\b/i],
  },
  crackers: {
    betterBrandPatterns: [/\b(simple mills|mary'?s gone crackers|triscuit|wasa)\b/i],
    conventionalBrandPatterns: [/\b(ritz|cheez.?it|town house)\b/i],
  },
  oatmeal: {
    betterBrandPatterns: [/\b(bob'?s red mill|one degree|nature'?s path|purely elizabeth)\b/i],
    conventionalBrandPatterns: [/\b(quaker|instant oatmeal)\b/i],
    betterMaxSugarG: 6,
  },
  juice: {
    betterBrandPatterns: [/\b(applegate|lakewood|uncle matt|suja|evolution fresh)\b/i],
    offTermsBetter: ["cold pressed juice", "no sugar added juice", "organic juice"],
    betterMaxSugarG: 12,
  },
  babyFood: {
    betterBrandPatterns: [/\b(organic|happy baby|plum organics|earth'?s best|once upon a farm|serenity kids)\b/i],
    conventionalBrandPatterns: [/\bgerber\b/i],
  },
  petFood: {
    betterBrandPatterns: [/\b(blue buffalo|wellness|orijen|instinct|open farm|the honest kitchen)\b/i],
    conventionalBrandPatterns: [/\b(purina|pedigree|meow mix|beneful|friskies)\b/i],
  },
  wine: {
    betterBrandPatterns: [/\b(organic wine|biodynamic|natural wine|low sulfite)\b/i],
  },
  beer: {
    betterBrandPatterns: [/\b(michelob ultra|organic beer|low carb beer|corona premier)\b/i],
  },
  seltzer: {
    betterBrandPatterns: [/\b(spindrift|topo chico|polar|liquid death|waterloo)\b/i],
    conventionalBrandPatterns: [/\b(la croix|bubly|aha)\b/i],
  },
  spirits: {
    betterBrandPatterns: [/\b(organic vodka|clean spirit|low calorie)\b/i],
  },
  plantMilk: {
    betterBrandPatterns: [/\b(califia|malk|elmhurst|three trees|forager)\b/i],
    betterMaxSugarG: 4,
  },
  kombucha: {
    betterBrandPatterns: [/\b(gt'?s|health.?ade|humm|brew dr)\b/i],
    betterMaxSugarG: 8,
  },
  macAndCheese: {
    betterBrandPatterns: [/\b(annie'?s|banza|goodles)\b/i],
    conventionalBrandPatterns: [/\b(kraft|velveeta|cheetos mac)\b/i],
  },
  bread: {
    betterBrandPatterns: [/\b(dave'?s killer|ezekiel|sprouted|whole grain)\b/i],
    conventionalBrandPatterns: [/\b(wonder|sunbeam|white bread)\b/i],
  },
  pasta: {
    betterBrandPatterns: [/\b(banza|whole wheat|chickpea|lentil pasta)\b/i],
  },
  peanutButter: {
    betterBrandPatterns: [/\b(natural peanut butter|just peanuts|once again|cb'?s nuts)\b/i],
    conventionalBrandPatterns: [/\b(jif|skippy|peter pan)\b/i],
  },
  plantMeat: {
    betterBrandPatterns: [/\b(beyond meat|impossible|dr\.? praeger|lightlife)\b/i],
  },
};

function buildProfile(leaf: GenericLeafKey): LeafAlternativeProfile {
  const off = defaultOffTerms(leaf);
  const override = PROFILE_OVERRIDES[leaf] ?? {};
  return {
    leafKey: leaf,
    conventionalArchetype: archetypeFor(leaf, "conventional"),
    betterArchetype: archetypeFor(leaf, "better_for_you"),
    betterBrandPatterns: override.betterBrandPatterns ?? [...SHARED_BETTER_BRAND_PATTERNS],
    conventionalBrandPatterns: override.conventionalBrandPatterns,
    betterMaxSugarG: override.betterMaxSugarG,
    offTermsConventional: override.offTermsConventional ?? off.conventional,
    offTermsBetter: override.offTermsBetter ?? off.better,
  };
}

export const LEAF_ALTERNATIVE_PROFILES: Record<GenericLeafKey, LeafAlternativeProfile> =
  Object.fromEntries(GENERIC_LEAF_KEYS.map((leaf) => [leaf, buildProfile(leaf)])) as Record<
    GenericLeafKey,
    LeafAlternativeProfile
  >;

export function isLegacyLeafKey(leafKey: string): boolean {
  return LEGACY_LEAF_KEYS.has(leafKey as FoodCategoryKey);
}

export function isGenericLeafKey(leafKey: string): leafKey is GenericLeafKey {
  return (GENERIC_LEAF_KEYS as readonly string[]).includes(leafKey);
}

export function getLeafAlternativeProfile(leafKey: string): LeafAlternativeProfile | null {
  if (!isGenericLeafKey(leafKey)) return null;
  return LEAF_ALTERNATIVE_PROFILES[leafKey];
}

export function parseGenericArchetype(
  archetype: string,
): { leafKey: GenericLeafKey; tier: "conventional" | "better_for_you" } | null {
  if (archetype.endsWith("_better_for_you")) {
    const leafKey = archetype.slice(0, -"_better_for_you".length);
    if (isGenericLeafKey(leafKey)) return { leafKey, tier: "better_for_you" };
  }
  if (archetype.endsWith("_conventional")) {
    const leafKey = archetype.slice(0, -"_conventional".length);
    if (isGenericLeafKey(leafKey)) return { leafKey, tier: "conventional" };
  }
  return null;
}

export function isGenericArchetype(archetype: string): archetype is GenericLeafArchetypeId {
  return parseGenericArchetype(archetype) != null;
}

function productText(p: ArchetypeProductInput): string {
  return `${p.name} ${p.brand ?? ""} ${p.ingredients ?? ""} ${p.categories ?? ""}`.toLowerCase();
}

/** Generic 2-tier detection: conventional vs better_for_you within a leaf. */
export function detectGenericLeafArchetype(
  profile: LeafAlternativeProfile,
  product: ArchetypeProductInput,
): GenericLeafArchetypeId {
  const text = productText(product);
  const sugar = product.nutrition?.sugar_g ?? null;

  if (profile.betterBrandPatterns.some((p) => p.test(text))) {
    return profile.betterArchetype;
  }
  if (profile.conventionalBrandPatterns?.some((p) => p.test(text))) {
    return profile.conventionalArchetype;
  }
  if (profile.betterMaxSugarG != null && sugar != null && sugar <= profile.betterMaxSugarG) {
    if (SHARED_BETTER_NAME_PATTERNS.test(text)) return profile.betterArchetype;
  }
  if (SHARED_BETTER_NAME_PATTERNS.test(text)) return profile.betterArchetype;

  return profile.conventionalArchetype;
}

export function getGenericArchetypeOffSearchTerms(archetype: GenericLeafArchetypeId): string[] {
  const parsed = parseGenericArchetype(archetype);
  if (!parsed) return [];
  const profile = LEAF_ALTERNATIVE_PROFILES[parsed.leafKey];
  return parsed.tier === "better_for_you"
    ? profile.offTermsBetter
    : profile.offTermsConventional;
}

export function getGenericRelatedArchetypes(
  leafKey: string,
  primaryArchetype: string,
): GenericLeafArchetypeId[] {
  const profile = getLeafAlternativeProfile(leafKey);
  if (!profile) return [];
  const tiers: GenericLeafArchetypeId[] = [
    profile.conventionalArchetype,
    profile.betterArchetype,
  ];
  const primaryRank = primaryArchetype.endsWith("_better_for_you") ? 2 : 1;
  return tiers.filter((a) => {
    if (a === primaryArchetype) return false;
    const rank = a.endsWith("_better_for_you") ? 2 : 1;
    return rank > primaryRank;
  }) as GenericLeafArchetypeId[];
}

/** OFF category hint from food-categories offCategoryTags. */
export function getLeafOffCategoryHint(leafKey: string): string {
  const def = FOOD_CATEGORIES[leafKey as FoodCategoryKey];
  if (!def?.offCategoryTags?.length) return "";
  return def.offCategoryTags.slice(0, 3).join(", ");
}
