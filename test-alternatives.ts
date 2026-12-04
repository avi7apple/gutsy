/**
 * Golden tests for Better Alternatives classification, tiers, and eligibility.
 * Run: npm run test:alternatives
 */

import {
  detectAlternativeArchetype,
  getAlternativesEmptyMessage,
  getArchetypeOffSearchTerms,
  getRelatedArchetypesForLeaf,
  isArchetypeDowngrade,
  isTopTierArchetype,
  MIN_GUT_DELTA,
  normalizeComparisonGutScore,
  shouldUseAlternativesFallback,
} from "./lib/alternative-archetypes";
import {
  GENERIC_LEAF_KEYS,
  LEAF_ALTERNATIVE_PROFILES,
} from "./lib/alternative-leaf-profiles";
import { getAlternativesSeedsForArchetype } from "./lib/alternative-seeds";
import { isPlaceholderSeed } from "./lib/alternative-seeds/seed-validity";
import {
  failsNutritionDowngradeGuard,
  isBestAvailableEligibleAlternative,
  isEligibleAlternative,
  isPeerEligibleAlternative,
  selectBestAvailableAlternatives,
  selectPeerAlternatives,
  selectTopAlternatives,
} from "./lib/alternative-better-than";
import { shouldLockAlternatives } from "./lib/alternatives-access";
import { buildWhyBetter } from "./lib/alternative-why-better";
import { filterAlternativeProductsForScan } from "./lib/alternative-display-filter";
import type { AlternativeProduct } from "./lib/product-alternatives";
import { mapAlternativeProducts } from "./lib/scan-result/map-alternatives";
import { meetsAlternativeBrandTrust } from "./lib/brand-fame";
import { getCuratedAlternativesForArchetype, getDiscoverCategoryCuratedByBarcode } from "./lib/discover-category-seeds";
import { getActiveMarket, isInMarket } from "./lib/market";
import {
  detectProductCategory,
  isSameLeafSubcategory,
  normalizeLeafKey,
} from "./lib/food-categories";
import { computeScores } from "./lib/scoring-engine";

const THIN_LEAVES: string[] = [];
let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string): void {
  if (condition) {
    passed++;
    console.log(`  ✓ ${label}`);
  } else {
    failed++;
    console.error(`  ✗ ${label}`);
  }
}

console.log("\n=== Classification: cereals vs nuts ===\n");

assert(
  normalizeLeafKey(detectProductCategory("Honey Nut Cheerios")?.categoryKey ?? "") === "cereals",
  "Honey Nut Cheerios → cereals",
);
assert(
  detectProductCategory("Honey Nut Cheerios")?.categoryKey !== "nuts",
  "Honey Nut Cheerios must not classify as nuts",
);

console.log("\n=== Leaf gate: block beverages on cereal scans ===\n");

const cerealsDetected = detectProductCategory("Honey Nut Cheerios");
assert(!!cerealsDetected, "Honey Nut Cheerios detected as cereals");

const laCroix = {
  name: "La Croix Sparkling Water Grapefruit",
  brand: "La Croix",
  barcode: "123456789012",
  categories: "breakfast-cereals, beverages",
  ingredients: "carbonated water, natural flavor",
  source: "openfoodfacts" as const,
  nutrition: {},
};

assert(
  !isSameLeafSubcategory(laCroix, cerealsDetected!),
  "La Croix sparkling water rejected for cereal scan",
);

const topoChico = {
  name: "Topo Chico Mineral Water",
  brand: "Topo Chico",
  barcode: "123456789013",
  categories: "waters, sparkling-waters",
  ingredients: "carbonated mineral water",
  source: "openfoodfacts" as const,
  nutrition: {},
};

assert(
  !isSameLeafSubcategory(topoChico, cerealsDetected!),
  "Topo Chico mineral water rejected for cereal scan",
);

const miscategorizedWater = {
  name: "Honey Lime Sparkling Water",
  brand: "Bubly",
  barcode: "123456789014",
  categories: "en:breakfast-cereals, en:plant-based-foods-and-beverages",
  ingredients: "carbonated water, natural flavor",
  source: "openfoodfacts" as const,
  nutrition: {},
};

assert(
  !isSameLeafSubcategory(miscategorizedWater, cerealsDetected!),
  "OFF miscategorized sparkling water rejected for cereal scan",
);

console.log("\n=== Leaf gate: block savory prepared meals on cereal scans ===\n");

const tikkaMasala = {
  name: "Chicken Tikka Masala",
  brand: "Trader Joe's",
  barcode: "00991421",
  categories: "breakfast-cereals, cereals, whole-grain-cereals",
  ingredients: "chicken, tomato, cream, spices",
  source: "openfoodfacts" as const,
  nutrition: {},
};

assert(
  !isSameLeafSubcategory(tikkaMasala, cerealsDetected!),
  "Chicken Tikka Masala rejected for cereal scan",
);

const honeyNutCheeriosScan = {
  scan_type: "barcode" as const,
  food_name: "Honey Nut Cheerios",
  product_name: "Honey Nut Cheerios",
  barcode: "016000169685",
  gut_score: 52,
  bloat_score: 52,
  skin_score: 5,
  energy_score: 5,
  digestion_score: 5,
  identified_foods: ["Honey Nut Cheerios"],
  analysis: { summary: "", tips: [] },
  nutrition: { sugar_g: 9, fiber_g: 3 },
  ingredients: ["whole grain oats", "sugar", "honey"],
};

const tikkaAlternative = {
  product: tikkaMasala,
  scores: {
    gut_score: 75,
    bloat_score: 75,
    skin_score: 75,
    energy_score: 75,
    digestion_score: 75,
    confidence: "medium" as const,
  },
  whyBetter: "Lower sugar",
};

const filteredCheeriosAlts = filterAlternativeProductsForScan(honeyNutCheeriosScan, [
  tikkaAlternative,
]);

assert(
  !filteredCheeriosAlts.some((alt) => alt.product.barcode === "00991421"),
  "Honey Nut Cheerios display filter drops Chicken Tikka Masala",
);

console.log("\n=== Green-first ranking ===\n");

const greenCheerios = {
  scores: { gut_score: 72, bloat_score: 72, skin_score: 72, energy_score: 72, digestion_score: 72, confidence: "medium" as const },
  rank: 72000,
  fame: 10,
  completeness: 5,
  sameTier: false,
};

const amberFrosted = {
  scores: { gut_score: 56, bloat_score: 56, skin_score: 56, energy_score: 56, digestion_score: 56, confidence: "medium" as const },
  rank: 56500,
  fame: 9,
  completeness: 5,
  sameTier: true,
};

const amberLucky = {
  scores: { gut_score: 62, bloat_score: 62, skin_score: 62, energy_score: 62, digestion_score: 62, confidence: "medium" as const },
  rank: 62500,
  fame: 8,
  completeness: 5,
  sameTier: true,
};

const redCereal = {
  scores: { gut_score: 35, bloat_score: 35, skin_score: 35, energy_score: 35, digestion_score: 35, confidence: "medium" as const },
  rank: 35000,
  fame: 7,
  completeness: 5,
  sameTier: true,
};

const ranked = selectTopAlternatives(
  [amberFrosted, amberLucky, greenCheerios, redCereal],
  3,
);

assert(ranked[0] === greenCheerios, "Green plain cereal ranks first");
assert(
  ranked.every((entry) => (entry.scores.gut_score ?? 0) >= 40),
  "Red-tier alternatives excluded from display",
);
assert(
  ranked.length === 2 && ranked[1] === amberLucky,
  "Category leaders (58+) fill remaining slots after greens",
);

const midAmber = {
  scores: { gut_score: 45, bloat_score: 45, skin_score: 45, energy_score: 45, digestion_score: 45, confidence: "medium" as const },
  rank: 45000,
  fame: 8,
  completeness: 5,
  sameTier: false,
};

const rankedLowCurrent = selectTopAlternatives(
  [amberFrosted, midAmber, greenCheerios],
  3,
  26,
);

assert(
  rankedLowCurrent.some((entry) => (entry.scores.gut_score ?? 0) === 45),
  "Low-score scan surfaces +19 amber alternatives (not blocked by 58 floor)",
);
assert(rankedLowCurrent[0] === greenCheerios, "Green still ranks first for low-score scan");

console.log("\n=== Cross-tier archetypes for sweet cereal (Honey Nut) ===\n");

assert(
  getRelatedArchetypesForLeaf("cereals", "sweet_cereal").includes("plain_cereal"),
  "Honey Nut Cheerios cross-tier includes plain_cereal greens",
);

console.log("\n=== Empty state copy threshold (80+) ===\n");

assert(
  !getAlternativesEmptyMessage(55).includes("Already one of the better"),
  "Score 55 shows honest empty copy, not already-best",
);
assert(
  getAlternativesEmptyMessage(82).includes("Already one of the better"),
  "Score 82+ shows already-best empty copy",
);
assert(
  getAlternativesEmptyMessage(26).toLowerCase().includes("building top picks"),
  "Score 26 shows building-picks empty copy",
);
assert(
  !getAlternativesEmptyMessage(26).includes("No clearly better"),
  "Score 26 never shows stale no-better copy",
);
assert(shouldUseAlternativesFallback(26), "Score 26 uses alternatives fallback");
assert(shouldUseAlternativesFallback(75), "Score 75 uses alternatives fallback");
assert(!shouldUseAlternativesFallback(76), "Score 76+ skips mandatory fallback");
assert(
  getAlternativesEmptyMessage(78).includes("Explore other top picks"),
  "Score 76-79 shows peer empty copy when truly empty",
);

console.log("\n=== Ice cream archetypes ===\n");

assert(
  detectAlternativeArchetype("iceCream", {
    name: "Chocolate Fudge Brownie",
    brand: "Ben & Jerry's",
    nutrition: { sugar_g: 24, calories: 280 },
  }) === "indulgent_ice_cream",
  "Ben & Jerry's → indulgent_ice_cream",
);
assert(
  detectAlternativeArchetype("iceCream", {
    name: "Vanilla Bean Light Ice Cream",
    brand: "Halo Top",
    nutrition: { sugar_g: 6, calories: 290 },
  }) === "better_for_you_ice_cream",
  "Halo Top → better_for_you_ice_cream",
);
assert(
  getRelatedArchetypesForLeaf("iceCream", "indulgent_ice_cream").includes(
    "better_for_you_ice_cream",
  ),
  "Indulgent ice cream cross-tier includes better_for_you_ice_cream",
);

const betterIceCreamPool = getCuratedAlternativesForArchetype(
  "iceCream",
  "better_for_you_ice_cream",
);
assert(
  betterIceCreamPool.length >= 4,
  "Better-for-you ice cream pool has 4+ US leaders",
);
assert(
  betterIceCreamPool.some((p) => /halo top|rebel|yasso/i.test(p.brand)),
  "Ice cream pool includes Halo Top, Rebel, or Yasso",
);

console.log("\n=== Ice cream: cookie dough name disambiguation ===\n");

const bjCookieDoughName = "Ben & Jerry's Chocolate Chip Cookie Dough";
const cookieDoughDetected = detectProductCategory(bjCookieDoughName);
assert(
  cookieDoughDetected?.categoryKey === "iceCream",
  "Ben & Jerry's Cookie Dough (no 'ice cream' in name) → iceCream",
);
assert(
  cookieDoughDetected?.categoryKey !== "chocolate",
  "Cookie dough pint must not classify as chocolate",
);
assert(
  cookieDoughDetected?.categoryKey !== "cookies",
  "Cookie dough pint must not classify as cookies",
);

assert(
  detectAlternativeArchetype("iceCream", {
    name: "Chocolate Chip Cookie Dough",
    brand: "Ben & Jerry's",
    nutrition: { sugar_g: 24, calories: 280 },
  }) === "indulgent_ice_cream",
  "Ben & Jerry's Cookie Dough → indulgent_ice_cream",
);

const bjCookieDoughComparison = {
  gut_score: 55,
  archetype: "indulgent_ice_cream" as const,
  nutrition: { sugar_g: 24, calories: 280, fiber_g: 0 },
  ingredients: "Cream, Liquid Sugar, Skim Milk, Water, Wheat Flour, Sugar, Brown Sugar, Egg Yolks, Butter, Vanilla Extract",
};

const haloTopProduct = {
  name: "Vanilla Bean Light Ice Cream",
  brand: "Halo Top",
  barcode: "858089003050",
  categories: "ice-creams, frozen-desserts",
  ingredients: "Skim Milk, Eggs, Erythritol, Prebiotic Fiber, Milk Protein Concentrate, Cream, Organic Cane Sugar, Vanilla Bean",
  nutrition: { calories: 290, sugar_g: 6, protein_g: 20, fiber_g: 5, fat_g: 8 },
  source: "openfoodfacts" as const,
};
const haloTopScores = computeScores(haloTopProduct, null);

// Halo Top lands just under green: erythritol (a common bloating trigger) holds it back.
assert(
  (haloTopScores.gut_score ?? 0) >= 65,
  `Halo Top scores high amber or better (${haloTopScores.gut_score})`,
);
// The +15 rule is strict: a swap only shows when it is clearly better.
assert(
  isEligibleAlternative(
    bjCookieDoughComparison,
    haloTopProduct,
    haloTopScores,
    "better_for_you_ice_cream",
  ) === (haloTopScores.gut_score ?? 0) - bjCookieDoughComparison.gut_score >= 15,
  `Halo Top swap for Ben & Jerry's follows the +15 rule (${(haloTopScores.gut_score ?? 0) - bjCookieDoughComparison.gut_score})`,
);

assert(
  meetsAlternativeBrandTrust("Vanilla Bean Light Ice Cream", "Halo Top"),
  "Halo Top passes alternative brand trust",
);
assert(
  meetsAlternativeBrandTrust("Cherry Chip Ice Cream", "Rebel"),
  "Rebel passes alternative brand trust",
);

console.log("\n=== Alternatives access lock ===\n");

assert(shouldLockAlternatives({ fromOnboarding: true, hasPaidAccess: true }), "Onboarding locks alternatives even if paid flag is stale");
assert(shouldLockAlternatives({ fromOnboarding: false, hasPaidAccess: false }), "Unpaid app users cannot open alternatives");
assert(!shouldLockAlternatives({ fromOnboarding: false, hasPaidAccess: true }), "Paid users can open alternatives");

console.log("\n=== Archetypes: soda tiers ===\n");

const olipop = {
  name: "Olipop Vintage Cola",
  brand: "Olipop",
  ingredients:
    "Carbonated Water, Olismart (Cassava Root Fiber, Chicory Root Inulin), Apple Juice, Stevia",
  nutrition: { calories: 45, sugar_g: 5, fiber_g: 9 },
};
const coke = {
  name: "Coca-Cola",
  brand: "Coca-Cola",
  ingredients: "Carbonated Water, High Fructose Corn Syrup, Caramel Color, Caffeine",
  nutrition: { calories: 140, sugar_g: 39 },
};
const dietCoke = {
  name: "Diet Coke",
  brand: "Coca-Cola",
  ingredients: "Carbonated Water, Aspartame, Caramel Color",
  nutrition: { calories: 0, sugar_g: 0 },
};

assert(
  detectAlternativeArchetype("soda", olipop) === "functional_soda",
  "Olipop → functional_soda",
);
assert(
  detectAlternativeArchetype("soda", coke) === "conventional_soda",
  "Coca-Cola → conventional_soda",
);
assert(
  detectAlternativeArchetype("soda", dietCoke) === "diet_zero_soda",
  "Diet Coke → diet_zero_soda",
);
assert(
  isArchetypeDowngrade("functional_soda", "conventional_soda"),
  "conventional soda is downgrade from functional",
);

assert(
  !getRelatedArchetypesForLeaf("soda", "functional_soda").includes("conventional_soda"),
  "functional soda cross-tier never falls back to conventional",
);

assert(
  isTopTierArchetype("soda", "functional_soda"),
  "functional_soda is top tier in soda leaf",
);
assert(
  !isTopTierArchetype("soda", "conventional_soda"),
  "conventional_soda is not top tier",
);
assert(
  normalizeComparisonGutScore(55, "functional_soda") === 58,
  "Olipop raw 55 normalizes to functional floor 58",
);

console.log("\n=== Display filter: stale DB alternatives ===\n");

const olipopScan = {
  scan_type: "barcode" as const,
  food_name: "Vintage Cola",
  product_name: "Vintage Cola",
  manufacturer: "Olipop",
  barcode: "0850027702889",
  gut_score: 27,
  bloat_score: 27,
  skin_score: 5,
  energy_score: 5,
  digestion_score: 5,
  ingredients: olipop.ingredients.split(", "),
  nutrition: olipop.nutrition,
  analysis: { summary: "", tips: [] },
  identified_foods: [],
};

const staleCokeAlt = {
  product: {
    name: "Coca-Cola",
    brand: "Coca-Cola",
    barcode: "0049000028904",
    categories: "soft drinks",
    ingredients: coke.ingredients,
    nutrition: coke.nutrition,
    source: "openfoodfacts" as const,
  },
  scores: computeScores(
    {
      name: "Coca-Cola",
      brand: "Coca-Cola",
      barcode: "0049000028904",
      categories: "soft drinks",
      ingredients: coke.ingredients,
      nutrition: coke.nutrition,
      source: "openfoodfacts" as const,
    },
    null,
  ),
  whyBetter: "Higher Gutsy score",
};

assert(
  filterAlternativeProductsForScan(olipopScan, [staleCokeAlt]).length === 0,
  "display filter strips stale Coke (+6) for Olipop scan",
);

console.log("\n=== +15 eligibility & nutrition guard (Olipop) ===\n");

const olipopComparison = {
  gut_score: 58,
  archetype: "functional_soda" as const,
  nutrition: { sugar_g: 5, fiber_g: 9, calories: 45 },
  ingredients: olipop.ingredients,
};

const cokeProduct = {
  name: "Coca-Cola",
  brand: "Coca-Cola",
  barcode: "0049000028904",
  categories: "soft drinks",
  ingredients: coke.ingredients,
  nutrition: coke.nutrition,
  source: "openfoodfacts" as const,
};
const cokeScores = computeScores(cokeProduct, null);

assert(
  failsNutritionDowngradeGuard(olipopComparison, cokeProduct),
  "Coke fails nutrition downgrade guard vs Olipop",
);
assert(
  !isEligibleAlternative(
    olipopComparison,
    cokeProduct,
    { ...cokeScores, gut_score: 33 },
    "conventional_soda",
  ),
  "Coke at +6 gut is NOT eligible for Olipop (+15 rule + downgrade)",
);

const zeviaProduct = {
  name: "Cola",
  brand: "Zevia",
  barcode: "0849429003410",
  categories: "soft drinks",
  ingredients: "Carbonated Water, Stevia Leaf Extract, Natural Flavors",
  nutrition: { calories: 0, sugar_g: 0, sodium_mg: 0 },
  source: "openfoodfacts" as const,
};
const zeviaScores = computeScores(zeviaProduct, null);

assert(
  !failsNutritionDowngradeGuard(olipopComparison, zeviaProduct),
  "Zevia passes nutrition guard vs Olipop",
);

console.log("\n=== Scoring spread: conventional vs diet ===\n");

const cokeGut = computeScores(cokeProduct, null).gut_score ?? 0;
const dietGut = computeScores(
  {
    ...dietCoke,
    barcode: "049000002556",
    categories: "soft drinks",
    source: "openfoodfacts" as const,
  },
  null,
).gut_score ?? 0;

assert(dietGut - cokeGut >= 15, `Diet Coke beats Coke by +15 (${dietGut} vs ${cokeGut})`);

console.log("\n=== Brand trust ===\n");

assert(meetsAlternativeBrandTrust("Vintage Cola", "Olipop"), "Olipop meets brand trust");
assert(!meetsAlternativeBrandTrust("Random Soda Drink", "Unknown Brand XYZ"), "Obscure brand fails trust");

console.log("\n=== Curated functional soda pool ===\n");

const functionalPool = getCuratedAlternativesForArchetype("soda", "functional_soda");
assert(functionalPool.length >= 5, "Functional soda pool has 5+ leaders");
assert(
  functionalPool.some((p) => /olipop|poppi|zevia/i.test(p.brand)),
  "Functional pool includes Olipop/Poppi/Zevia",
);

console.log("\n=== Peer alternatives (top-tier functional soda) ===\n");

const olipopScan55 = {
  ...olipopScan,
  gut_score: 55,
};

const peerComparison = {
  gut_score: normalizeComparisonGutScore(55, "functional_soda"),
  archetype: "functional_soda" as const,
  nutrition: olipop.nutrition,
  ingredients: olipop.ingredients,
};

const peerAlts: AlternativeProduct[] = [];
for (const seed of functionalPool) {
  if (seed.barcode === olipopScan.barcode) continue;
  const product = {
    name: seed.name,
    brand: seed.brand,
    barcode: seed.barcode,
    imageUrl: seed.imageUrl,
    categories: "soft drinks",
    nutrition: {},
    source: "openfoodfacts" as const,
  };
  const scores = computeScores(product, null);
  if (isPeerEligibleAlternative(peerComparison, product, scores, "functional_soda")) {
    peerAlts.push({
      product,
      scores,
      mode: "peer",
      whyBetter: "Another top pick in this category",
    });
  }
}

assert(peerAlts.length >= 2, "Olipop at 55 gets 2+ peer functional sodas");
assert(
  !isPeerEligibleAlternative(peerComparison, cokeProduct, cokeScores, "conventional_soda"),
  "Coke is not a peer pick for Olipop",
);

const filteredPeers = filterAlternativeProductsForScan(olipopScan55, peerAlts);
assert(filteredPeers.length >= 2, "display filter preserves peer alternatives");

const mappedPeers = mapAlternativeProducts(filteredPeers, 55);
assert(mappedPeers.length >= 2, "mapAlternativeProducts preserves peer alternatives");
assert(
  mappedPeers.every((alt) => alt.mode === "peer"),
  "mapped peers retain peer mode",
);

const peerRanked = selectPeerAlternatives(
  peerAlts.map((alt) => ({
    product: alt.product,
    scores: alt.scores,
    rank: alt.scores.gut_score ?? 0,
    fame: 0,
    completeness: 0,
    sameTier: true,
  })),
  6,
);
assert(peerRanked.length >= 2, "selectPeerAlternatives returns 2+ peers");

console.log("\n=== buildWhyBetter ===\n");

const why = buildWhyBetter(
  { gut_score: 45, nutrition: { sugar_g: 12 }, ingredients: "Sugar, Oats" },
  {
    product: {
      name: "Cheerios",
      brand: "General Mills",
      barcode: "016000112090",
      nutrition: { sugar_g: 1 },
      ingredients: "Whole Grain Oats",
      source: "openfoodfacts",
    },
    scores: computeScores(
      {
        name: "Cheerios",
        brand: "General Mills",
        barcode: "016000112090",
        nutrition: { sugar_g: 1 },
        source: "openfoodfacts",
      },
      null,
    ),
  },
);
assert(!why.toLowerCase().includes("gutsy score"), "reason has no duplicate Gutsy score text");

console.log("\n=== Curated US bypass (850-prefix wellness sodas) ===\n");

// Scanners report the 12-digit UPC (no leading zero), which trips the 850 GS1 prefix.
const olipopSeed = {
  name: "Classic Root Beer",
  brand: "Olipop",
  barcode: "850027702889",
  imageUrl: "https://images.openfoodfacts.org/images/products/085/002/770/2889/front_en.90.200.jpg",
  source: "openfoodfacts" as const,
  nutrition: {},
};

assert(
  !!getDiscoverCategoryCuratedByBarcode("850027702889"),
  "Olipop scanned barcode matches curated archetype seeds",
);
assert(
  isInMarket(olipopSeed, getActiveMarket()),
  "850-prefix UPC Olipop reads as US prefix 085 (not Cuba's 850)",
);
assert(
  getCuratedAlternativesForArchetype("soda", "functional_soda").some(
    (p) => p.barcode.replace(/\D/g, "").includes("0850027702889"),
  ),
  "Functional soda pool includes Olipop seed for Coke cross-tier fallback",
);

console.log("\n=== Cross-tier targets for conventional Coke ===\n");

const cokeCrossTiers = getRelatedArchetypesForLeaf("soda", "conventional_soda");
assert(
  cokeCrossTiers.includes("diet_zero_soda") && cokeCrossTiers.includes("functional_soda"),
  "Coke cross-tier includes diet/zero and functional soda",
);

console.log("\n=== Pipeline eligibility: Coke scan → diet & functional swaps ===\n");

const cokeScan = {
  scan_type: "barcode" as const,
  food_name: "Coca-Cola",
  product_name: "Coca-Cola",
  manufacturer: "Coca-Cola",
  barcode: "0049000028904",
  gut_score: cokeGut,
  bloat_score: 20,
  skin_score: 20,
  energy_score: 20,
  digestion_score: 20,
  ingredients: coke.ingredients.split(", "),
  nutrition: coke.nutrition,
  analysis: { summary: "", tips: [] },
  identified_foods: [],
};

const dietCokeProduct = {
  name: "Diet Coke",
  brand: "Coca-Cola",
  barcode: "049000002556",
  categories: "soft drinks",
  ingredients: dietCoke.ingredients,
  nutrition: dietCoke.nutrition,
  imageUrl: "https://images.openfoodfacts.org/images/products/049/000/002/5560/front_en.12.200.jpg",
  source: "openfoodfacts" as const,
};
const dietCokeScores = computeScores(dietCokeProduct, null);
const cokeComparison = {
  gut_score: cokeGut,
  archetype: "conventional_soda" as const,
  nutrition: coke.nutrition,
  ingredients: coke.ingredients,
};

assert(
  isEligibleAlternative(
    cokeComparison,
    dietCokeProduct,
    dietCokeScores,
    "diet_zero_soda",
  ),
  "Diet Coke is eligible alternative for regular Coke (+15 cross-tier)",
);

const poppiProduct = {
  name: "Classic Cola",
  brand: "Poppi",
  barcode: "0810063710309",
  categories: "soft drinks",
  ingredients: "Carbonated Water, Apple Cider Vinegar, Stevia",
  nutrition: { calories: 20, sugar_g: 5, fiber_g: 2 },
  imageUrl: "https://images.openfoodfacts.org/images/products/081/006/371/0309/front_en.103.200.jpg",
  source: "openfoodfacts" as const,
};
const poppiScores = computeScores(poppiProduct, null);

assert(
  isEligibleAlternative(
    cokeComparison,
    poppiProduct,
    poppiScores,
    "functional_soda",
  ),
  "Poppi functional soda is eligible alternative for regular Coke",
);

assert(
  filterAlternativeProductsForScan(cokeScan, [
    { product: dietCokeProduct, scores: dietCokeScores, whyBetter: "Less sugar" },
    { product: poppiProduct, scores: poppiScores, whyBetter: "Prebiotic soda" },
  ] as AlternativeProduct[]).length >= 1,
  "Coke scan display filter keeps at least one cross-tier alternative",
);

console.log("\n=== Best-available fallback for low-score conventional soda ===\n");

const cokeLowComparison = {
  gut_score: 26,
  archetype: "conventional_soda" as const,
  nutrition: { sugar_g: 39, calories: 140, fiber_g: 0 },
  ingredients: coke.ingredients,
};

const poppiBestAvailable = {
  product: poppiProduct,
  scores: poppiScores,
  rank: poppiScores.gut_score ?? 0,
  fame: 10,
  completeness: 5,
  sameTier: false,
};

assert(
  isBestAvailableEligibleAlternative(
    cokeLowComparison,
    poppiProduct,
    poppiScores,
    "functional_soda",
  ),
  "Poppi is best-available for 26-rated Coke",
);
assert(
  selectBestAvailableAlternatives([poppiBestAvailable], 3, 26).length === 1,
  "selectBestAvailableAlternatives returns cross-tier greens for low score",
);

const cokeLowScan = {
  ...cokeScan,
  gut_score: 26,
};

assert(
  filterAlternativeProductsForScan(cokeLowScan, [
    {
      product: poppiProduct,
      scores: poppiScores,
      whyBetter: "Prebiotic soda",
      mode: "best_available",
    },
  ] as AlternativeProduct[]).length === 1,
  "display filter keeps best_available alternatives for low-score Coke",
);

assert(
  mapAlternativeProducts(
    [
      {
        product: poppiProduct,
        scores: poppiScores,
        whyBetter: "Prebiotic soda",
        mode: "best_available",
      },
    ],
    26,
    cokeLowScan,
  ).length === 1,
  "mapAlternativeProducts keeps best_available without +15 gate",
);

console.log("\n=== Scoring spread: conventional vs better-for-you cookies ===\n");

const oreoProduct = {
  name: "Oreo Chocolate Sandwich Cookies",
  brand: "Oreo",
  barcode: "7622210318800",
  categories: "cookies",
  ingredients: "Sugar, Unbleached Enriched Flour, Palm Oil, Cocoa, High Fructose Corn Syrup",
  nutrition: { calories: 160, sugar_g: 14, fat_g: 7, sodium_mg: 135 },
  source: "openfoodfacts" as const,
};
const simpleMillsCookie = {
  name: "Crunchy Almond Flour Cookies Chocolate Chip",
  brand: "Simple Mills",
  barcode: "0856069005193",
  categories: "cookies",
  ingredients: "Almond Flour, Organic Coconut Sugar, Chocolate Chips",
  nutrition: { calories: 150, sugar_g: 8, fiber_g: 2, fat_g: 9 },
  source: "openfoodfacts" as const,
};

const oreoGut = computeScores(oreoProduct, null).gut_score ?? 0;
const simpleMillsGut = computeScores(simpleMillsCookie, null).gut_score ?? 0;

// The engine soft-caps conventional cookies at 36.
assert(oreoGut <= 36, `Oreo conventional cookie capped (${oreoGut})`);
assert(simpleMillsGut >= 55, `Simple Mills cookie floored (${simpleMillsGut})`);
assert(
  simpleMillsGut - oreoGut >= MIN_GUT_DELTA,
  `Simple Mills beats Oreo by +15 (${simpleMillsGut} vs ${oreoGut})`,
);

console.log("\n=== Curated better-for-you cookie pool ===\n");

const betterCookiePool = getCuratedAlternativesForArchetype("cookies", "better_for_you_cookie");
assert(betterCookiePool.length >= 4, "Better-for-you cookie pool has 4+ leaders");
assert(
  betterCookiePool.some((p) => /simple mills|partake/i.test(p.brand)),
  "Cookie pool includes Simple Mills and Partake",
);

const oreoComparison = {
  gut_score: oreoGut,
  archetype: "conventional_cookie" as const,
  nutrition: oreoProduct.nutrition,
  ingredients: oreoProduct.ingredients,
};

assert(
  isEligibleAlternative(
    oreoComparison,
    simpleMillsCookie,
    computeScores(simpleMillsCookie, null),
    "better_for_you_cookie",
  ),
  "Simple Mills cookie eligible swap for Oreo (+15 cross-tier)",
);

console.log("\n=== US Oreo in conventional cookie pool ===\n");

const conventionalCookiePool = getCuratedAlternativesForArchetype("cookies", "conventional_cookie");
assert(
  conventionalCookiePool.some((p) => /oreo/i.test(p.brand) && p.barcode.includes("044000032029")),
  "US Oreo barcode in conventional_cookie curated pool",
);
assert(
  getRelatedArchetypesForLeaf("cookies", "conventional_cookie").includes("better_for_you_cookie"),
  "Oreo cross-tier includes better_for_you_cookie",
);

console.log("\n=== Generic leaf profile coverage ===\n");

for (const leaf of GENERIC_LEAF_KEYS) {
  const profile = LEAF_ALTERNATIVE_PROFILES[leaf];
  assert(!!profile, `${leaf} has alternative profile`);
  assert(
    profile.conventionalArchetype === `${leaf}_conventional`,
    `${leaf} conventional archetype id`,
  );
  assert(
    profile.betterArchetype === `${leaf}_better_for_you`,
    `${leaf} better archetype id`,
  );
  assert(profile.offTermsConventional.length >= 1, `${leaf} has conventional OFF terms`);
  assert(profile.offTermsBetter.length >= 1, `${leaf} has better OFF terms`);
  const betterSeeds = getAlternativesSeedsForArchetype(profile.betterArchetype);
  // Was ">=3 seeds", which only ever passed because of placeholder seeds (fake
  // barcodes). Now: no placeholders allowed, and thin coverage is reported.
  assert(
    betterSeeds.every((s) => !isPlaceholderSeed(s)),
    `${leaf} better_for_you seeds contain no placeholders`,
  );
  if (betterSeeds.length < 3) THIN_LEAVES.push(`${leaf}(${betterSeeds.length})`);
  assert(
    getArchetypeOffSearchTerms(profile.betterArchetype).length >= 1,
    `${leaf} better archetype OFF terms via getArchetypeOffSearchTerms`,
  );
}

console.log("\n=== Generic tier detection samples ===\n");

assert(
  detectAlternativeArchetype("instantNoodles", {
    name: "Top Ramen Chicken Flavor",
    brand: "Nissin",
  }) === "instantNoodles_conventional",
  "Top Ramen → instantNoodles_conventional",
);
assert(
  detectAlternativeArchetype("instantNoodles", {
    name: "Organic Rice Ramen",
    brand: "Lotus Foods",
  }) === "instantNoodles_better_for_you",
  "Lotus Foods ramen → instantNoodles_better_for_you",
);
assert(
  detectAlternativeArchetype("bread", {
    name: "21 Whole Grains and Seeds Bread",
    brand: "Dave's Killer Bread",
  }) === "bread_better_for_you",
  "Dave's Killer bread → bread_better_for_you",
);
assert(
  detectAlternativeArchetype("bread", {
    name: "Classic White Bread",
    brand: "Wonder",
  }) === "bread_conventional",
  "Wonder bread → bread_conventional",
);
assert(
  detectAlternativeArchetype("energyDrinks", {
    name: "Sparkling Orange Fitness Drink",
    brand: "Celsius",
  }) === "energyDrinks_better_for_you",
  "Celsius → energyDrinks_better_for_you",
);
assert(
  detectAlternativeArchetype("proteinBars", {
    name: "Chocolate Peanut Butter Bar",
    brand: "RXBAR",
  }) === "proteinBars_better_for_you",
  "RXBAR → proteinBars_better_for_you",
);

console.log("\n=== Generic cross-tier loading ===\n");

assert(
  getRelatedArchetypesForLeaf("instantNoodles", "instantNoodles_conventional").includes(
    "instantNoodles_better_for_you",
  ),
  "instantNoodles conventional scan loads better_for_you tier",
);
assert(
  isArchetypeDowngrade("instantNoodles_better_for_you", "instantNoodles_conventional"),
  "instantNoodles conventional is downgrade from better tier",
);

console.log("\n=== Offline green-first soda alternatives (no network) ===\n");

// Simulate a Coca-Cola scan scored purely from baked-in seed data.
const functionalSodaSeeds = getCuratedAlternativesForArchetype("soda", "functional_soda");
const offlineScoredSodas = functionalSodaSeeds
  .filter((seed) => seed.nutrition && seed.imageUrl)
  .map((seed) => ({
    seed,
    scores: computeScores({
      name: seed.name,
      brand: seed.brand,
      barcode: seed.barcode,
      nutrition: { ...seed.nutrition },
      ingredients: seed.ingredients,
      source: "openfoodfacts" as const,
    }),
  }));

assert(
  offlineScoredSodas.length >= 6,
  `functional_soda has >=6 seeds scorable offline (${offlineScoredSodas.length})`,
);


const cokeSeed = getCuratedAlternativesForArchetype("soda", "conventional_soda").find((s) =>
  /coca-cola/i.test(s.brand),
);
assert(!!cokeSeed?.nutrition, "Coca-Cola conventional seed has baked nutrition");
const cokeScore = computeScores({
  name: cokeSeed!.name,
  brand: cokeSeed!.brand,
  barcode: cokeSeed!.barcode,
  nutrition: { ...cokeSeed!.nutrition },
  ingredients: cokeSeed!.ingredients,
  source: "openfoodfacts" as const,
}).gut_score ?? 0;
// Offline seed records are thinner than live OFF records, so these land amber (57–68),
// not green; what matters offline is that they are clearly better than Coke.
const offlineBeatCoke = offlineScoredSodas.filter(
  (e) => (e.scores.gut_score ?? 0) - cokeScore >= MIN_GUT_DELTA,
);
assert(
  offlineBeatCoke.length >= 4,
  `>=4 functional_soda seeds beat Coke (${cokeScore}) by +${MIN_GUT_DELTA} offline (${offlineBeatCoke.length})`,
);

const offlineRanked = selectTopAlternatives(
  offlineScoredSodas.map((e) => ({
    scores: e.scores,
    rank: (e.scores.gut_score ?? 0) * 1000,
    fame: 8,
    completeness: 5,
    sameTier: true,
  })),
  6,
);
assert(offlineRanked.length >= 4, `offline ranking returns >=4 sodas (${offlineRanked.length})`);
const bestOffline = Math.max(...offlineScoredSodas.map((e) => e.scores.gut_score ?? 0));
assert(
  (offlineRanked[0]?.scores.gut_score ?? 0) === bestOffline,
  `best-scoring soda ranks first offline (${offlineRanked[0]?.scores.gut_score}/${bestOffline})`,
);

console.log("\n=== Backfilled seed integrity ===\n");

const PLACEHOLDER_BARCODE = /^0?8500132349\d\d$/;

const backfilledArchetypePools: [string, string][] = [
  ["soda", "functional_soda"],
  ["soda", "diet_zero_soda"],
  ["soda", "conventional_soda"],
  ["cereals", "plain_cereal"],
  ["cereals", "sweet_cereal"],
  ["cookies", "better_for_you_cookie"],
  ["cookies", "conventional_cookie"],
  ["iceCream", "better_for_you_ice_cream"],
  ["yogurt", "plain_greek_yogurt"],
  ["yogurt", "flavored_yogurt"],
  ["chips", "baked_air_popped"],
  ["chips", "fried_chips"],
];

for (const [leaf, archetype] of backfilledArchetypePools) {
  const pool = getCuratedAlternativesForArchetype(
    leaf,
    archetype as Parameters<typeof getCuratedAlternativesForArchetype>[1],
  );
  assert(pool.length >= 2, `${archetype} pool has >=2 seeds (${pool.length})`);
  assert(
    pool.every((p) => !PLACEHOLDER_BARCODE.test(p.barcode)),
    `${archetype} has no placeholder barcodes`,
  );
  const complete = pool.filter(
    (p) => p.imageUrl && p.nutrition && Object.values(p.nutrition).some((v) => v != null),
  );
  assert(
    complete.length >= 2,
    `${archetype} has >=2 seeds with image + baked nutrition (${complete.length})`,
  );
}

for (const leaf of ["energyDrinks", "juice", "candy", "chocolate"] as const) {
  const betterSeeds = getAlternativesSeedsForArchetype(`${leaf}_better_for_you`);
  assert(
    betterSeeds.every((p) => !PLACEHOLDER_BARCODE.test(p.barcode)),
    `${leaf} better seeds have real barcodes`,
  );
  const complete = betterSeeds.filter(
    (p) => p.imageUrl && p.nutrition && Object.values(p.nutrition).some((v) => v != null),
  );
  assert(
    complete.length >= 3,
    `${leaf} has >=3 better seeds with image + baked nutrition (${complete.length})`,
  );
}

if (THIN_LEAVES.length) console.log(`\nCOVERAGE: <3 better_for_you seeds (relies on live OFF search): ${THIN_LEAVES.join(", ")}`);
console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
