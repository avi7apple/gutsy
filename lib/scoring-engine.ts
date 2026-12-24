/**
 * Scoring Engine v5 — overall product health (Gutsy Score).
 *
 * Core design principles:
 * 1. Scores are per SERVING, not per 100 g (per-serving sources pass
 *    nutrition_basis: "per_serving" and skip rescaling).
 * 2. Gutsy Score (gut_score) is a weighted composite of five health pillars:
 *    ingredient quality (30%), processing (25%), nutrition (25%),
 *    positive signals (15%), gut personal hint (5%).
 * 3. All pillar math is CONTINUOUS: piecewise-linear nutrient curves,
 *    risk-weighted additive penalties from lib/ingredient-db, and soft
 *    (order-preserving) caps instead of hard min/max — so two different
 *    products essentially never collapse onto the same score.
 * 4. Missing data narrows the scoring basis and lowers confidence instead of
 *    collapsing to constants; name-only products score via category priors +
 *    name signals.
 * 5. Four impact chips (bloat, skin, energy, digestion) remain personalized 0–10 sub-scores.
 * 6. Profile triggers still meaningfully adjust the overall score after pillar blend.
 *
 * CALIBRATION BENCHMARKS (see test-scores.ts):
 *   Plain kefir 200 ml  → 85-92    Doritos 30 g bag   → 28-38
 *   Kimchi 50 g          → 84-90    Banana 1 medium    → 70-78
 *   Greek yogurt 150 g   → 83-90    Big Mac             → 15-25
 *   Coca-Cola 12 oz      → 18-28    EVOO 1 tbsp         → 88-95
 *   Wonder Bread         → 35-45    Oats 80 g           → 75-85
 *   Honey Nut Cheerios   → 45-58    Plain Greek yogurt  → 78-92
 *   Kind bar             → 40-55    Apple               → 85-95
 */

import { computeHealthSignals, type HealthSignals } from "@/lib/health-signals";
import { matchIngredientDbEntry, riskWeightForLevel } from "@/lib/ingredient-db";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import {
  classifyProduct,
  getSugarsPer100g,
  isUltraProcessedCategory,
  type ProductCategory,
} from "@/lib/product-taxonomy";
import { type AdditiveCategory } from "@/lib/scan-result/additive-detection";

// ═══════════════════════════════════════════════════════════════════════════
//  PUBLIC TYPES
// ═══════════════════════════════════════════════════════════════════════════

import type { ProductInfo } from "@/lib/product-lookup";

export interface ScoreBreakdown {
  ingredientQuality: number;
  processingLevel: number;
  nutritionalProfile: number;
  positiveSignals: number;
  gutHint: number;
}

export interface ComputedScores {
  bloat_score: number; // 0-10
  skin_score: number; // 0-10
  energy_score: number; // 0-10
  digestion_score: number; // 0-10
  gut_score: number; // 0-100
  confidence: "high" | "medium" | "low";
}

export interface ComputedScoresWithBreakdown extends ComputedScores {
  breakdown: ScoreBreakdown;
}

export type FoodCategory =
  | "probiotic"
  | "high_fiber"
  | "ultra_processed"
  | "high_sugar"
  | "anti_inflammatory"
  | "whole_food"
  | "refined_grain"
  | "restaurant_meal"
  | "general";

/** Sub-types within ultra_processed for differentiated scoring (name-based). */
export type UltraProcessedSubtype = "sugar_sweetened_beverage" | "instant_noodle" | "salty_snack" | "fast_food" | null;

// ═══════════════════════════════════════════════════════════════════════════
//  KEYWORD DICTIONARIES
// ═══════════════════════════════════════════════════════════════════════════

const PROBIOTIC_KEYWORDS = [
  "kefir",
  "yogurt",
  "yoghurt",
  "live cultures",
  "active cultures",
  "lactobacillus",
  "bifidobacterium",
  "kimchi",
  "sauerkraut",
  "kombucha",
  "miso",
  "tempeh",
  "fermented",
  "probiotic",
];

const PREBIOTIC_KEYWORDS = [
  "prebiotic",
  "inulin",
  "fos",
  "fructooligosaccharide",
  "galactooligosaccharide",
  "chicory root fiber",
];

const HIGH_FIBER_KEYWORDS = [
  "whole grain",
  "whole wheat",
  "oat",
  "oats",
  "barley",
  "quinoa",
  "legume",
  "lentil",
  "chickpea",
  "bean",
  "pea",
  "bran",
  "vegetable",
  "broccoli",
  "spinach",
  "kale",
  "sweet potato",
  "avocado",
  "chia",
  "flaxseed",
  "psyllium",
];

const ULTRA_PROCESSED_KEYWORDS = [
  "chip",
  "chips",
  "doritos",
  "cheetos",
  "fritos",
  "pringles",
  "cookie",
  "cookies",
  "oreo",
  "biscuit",
  "candy",
  "candy bar",
  "gummy",
  "gummies",
  "skittles",
  "m&m",
  "milk chocolate",
  "soda",
  "cola",
  "coke",
  "pepsi",
  "sprite",
  "fanta",
  "mountain dew",
  "7up",
  "dr pepper",
  "carbonated",
  "soft drink",
  "lemonade",
  "fruit punch",
  "energy drink",
  "red bull",
  "monster",
  "instant noodle",
  "ramen",
  "cup noodle",
  "buldak",
  "shin ramen",
  "shin ramyun",
  "maruchan",
  "nissin",
  "top ramen",
  "fast food",
  "burger",
  "big mac",
  "whopper",
  "mcnugget",
  "hot dog",
  "corn dog",
  "sugary cereal",
  "froot loops",
  "cocoa puffs",
  "cheerios",
  "cheerio",
  "honey nut",
  "frosted flakes",
  "lucky charms",
  "cinnamon toast",
  "cap'n crunch",
  "trix",
  "wheaties",
  "corn pops",
  "apple jacks",
  "cereal",
  "frozen pizza",
  "pizza roll",
];

const SUGAR_SWEETENED_BEVERAGE_KEYWORDS = [
  "cola",
  "coke",
  "pepsi",
  "sprite",
  "fanta",
  "7up",
  "mountain dew",
  "dr pepper",
  "soda",
  "carbonated",
  "soft drink",
  "lemonade",
  "fruit punch",
  "energy drink",
  "red bull",
  "monster",
];

/**
 * Generic drink words that only mean "soda" when the drink is sweetened.
 * "Carbonated water" alone is seltzer, and a flavor name ("Cherry Cola", "Root Beer")
 * on a prebiotic soda says nothing about what's in it. Brand names (coke, pepsi…)
 * and sugary drink types (lemonade, fruit punch) still count as before.
 * Only drinks are let off: "baking soda" in a cracker is not this rule's business.
 */
const GENERIC_DRINK_WORDS = new Set(["soda", "cola", "carbonated", "soft drink"]);

const DRINK_IDENTITY_RE =
  /\b(waters?|sodas?|beverages?|drinks?|seltzers?|sparkling|carbonated|pop|colas?|tonic|spritzer|mineral)\b/i;
const ALCOHOL_RE =
  /\b(alcohol|alcoholic|beers?|lager|hard cider|wines?|distilled spirits|vodka|whiske?y|bourbon|rum|tequila|hard seltzer|spiked|abv|white claw|truly hard|high noon|jack daniel'?s)\b/i;

/** Never alcoholic, whatever words they share with drinks (wine vinegar, root beer…). */
const NOT_ALCOHOL_RE =
  /\b(non-?alcoholic|alcohol[- ]free|zero[- ]proof|mocktail|0\.0 ?%|vinegar|ginger beers?|root beers?|birch beers?|kombucha|cooking wine|wine sauce|sugar alcohols?)\b/i;
/** Alcoholic whatever else the record says. */
const ALCOHOL_STRONG_RE =
  /\b(hard seltzers?|spiked|hard ciders?|hard lemonade|hard kombucha|hard tea|alcoholic beverages?|alcoholic drinks?|white claw|truly hard|high noon|\d+(?:\.\d+)? ?% ?(?:abv|alc|alcohol))\b/i;
/** Alcoholic when the product is a drink (not "rum raisin ice cream"). */
const ALCOHOL_DRINK_WORD_RE =
  /\b(beers?|lager|ipa|stout|pilsner|ale|wines?|rosé|rose wine|prosecco|champagne|vodka|whiske?y|bourbon|scotch|tequila|mezcal|rum|gin|cognac|brandy|liqueur|sake|seltzer cocktail|canned cocktail|margarita|sangria)\b/i;
const ALCOHOL_INGREDIENT_RE =
  /(^|,\s*)(alcohol\b(?! free)|alcohol from fermentation|neutral (grain )?spirits?|distilled spirits|hops\b)/i;

/** A drink that contains alcohol: beer, wine, spirits, hard seltzers and ready-to-drink cocktails. */
function isAlcoholicDrink(product: ProductInfo): boolean {
  const label = `${product.name} ${product.brand ?? ""} ${product.categories ?? ""}`;
  if (NOT_ALCOHOL_RE.test(label)) return false;
  if (ALCOHOL_STRONG_RE.test(label)) return true;
  const drink = isDrink(product) || /\b(beers?|wines?|spirits|liquors?|ciders?)\b/i.test(product.categories ?? "");
  if (!drink) return false;
  // Name and categories only: a brand like "Accent Wine & Spirits" also bottles water.
  return (
    ALCOHOL_DRINK_WORD_RE.test(`${product.name} ${product.categories ?? ""}`) ||
    ALCOHOL_INGREDIENT_RE.test(product.ingredients ?? "")
  );
}

/** Soda brands are sodas whatever their label says. */
const SODA_BRAND_RE = /\b(coca-?cola|coke|pepsi|sprite|fanta|7 ?up|mountain dew|dr\.? pepper|thums up|mirinda|schweppes|canada dry)\b/i;

const DRINK_SWEETENER_RE =
  /\b(sugar|syrup|fructose|glucose|dextrose|sucrose|honey|agave|nectar|sucralose|aspartame|acesulfame|saccharin|neotame|advantame|stevia|steviol|reb ?a|rebaudioside|monk ?fruit|luo han guo|erythritol|allulose)\b|\b(?:e|ins) ?9(?:5[0-5]|6[0-2])\b/i;

const FUNCTIONAL_SODA_RE = /\b(olipop|poppi|zevia|culture pop|virgil'?s|prebiotic soda)\b/i;

function isDrink(product: ProductInfo): boolean {
  return DRINK_IDENTITY_RE.test(`${product.name} ${product.categories ?? ""}`);
}

/** A drink whose soda-sounding words shouldn't count: prebiotic sodas, and unsweetened ones. */
function isUnsweetenedOrFunctionalDrink(product: ProductInfo): boolean {
  if (!isDrink(product)) return false;
  // Juice and soda brands keep their existing treatment.
  if (/\bjuice\b/i.test(product.name) || SODA_BRAND_RE.test(`${product.name} ${product.brand ?? ""}`)) return false;
  if (ALCOHOL_RE.test(`${product.name} ${product.brand ?? ""} ${product.categories ?? ""} ${product.ingredients ?? ""}`)) return false;
  const text = `${product.name} ${product.brand ?? ""} ${product.ingredients ?? ""} ${product.categories ?? ""}`;
  if (FUNCTIONAL_SODA_RE.test(text)) return true;
  if (/\b(prebiotic|inulin|chicory root|olismart)\b/i.test(text)) return true;
  const ingredients = product.ingredients?.trim();
  // An English ingredient list can show the drink is unsweetened; anything else falls to the sugar check.
  if (ingredients && /[a-z]{4}/i.test(ingredients)) return !DRINK_SWEETENER_RE.test(ingredients);
  // No readable ingredient list: only clear plain-sounding drinks whose label shows almost no sugar.
  if (/\b(diet|zero|sugar[- ]free|light)\b/i.test(product.name)) return false;
  const sugar = product.nutrition?.sugar_g;
  return sugar != null && sugar <= 1;
}

function isUnsweetenedDrinkWord(keyword: string, product: ProductInfo): boolean {
  return GENERIC_DRINK_WORDS.has(keyword) && isUnsweetenedOrFunctionalDrink(product);
}

/** Separates conventional, diet/zero, and functional sodas for scoring spread. */
type BeverageQualityTier = "conventional_ssb" | "diet_zero" | "functional";

function detectBeverageQualityTier(product: ProductInfo): BeverageQualityTier | null {
  const text =
    `${product.name} ${product.brand ?? ""} ${product.ingredients ?? ""} ${product.categories ?? ""}`.toLowerCase();
  const sugar = product.nutrition?.sugar_g;
  const fiber = product.nutrition?.fiber_g ?? 0;

  if (FUNCTIONAL_SODA_RE.test(text)) {
    return "functional";
  }
  if (/\b(prebiotic|inulin|chicory root|olismart)\b/i.test(text) && /\b(soda|cola|sparkling)\b/i.test(text)) {
    return "functional";
  }
  if (fiber >= 5 && sugar != null && sugar <= 10) return "functional";

  if (/\b(diet|zero sugar|sugar free|sugar-free|no sugar)\b/i.test(text)) return "diet_zero";
  if (sugar != null && sugar <= 1 && /\b(cola|soda|sprite|pepsi|coke|dr pepper)\b/i.test(text)) {
    return "diet_zero";
  }

  if (SUGAR_SWEETENED_BEVERAGE_KEYWORDS.some((k) => textHasKw(text, k) && !isUnsweetenedDrinkWord(k, product))) {
    return "conventional_ssb";
  }
  return null;
}

/** Separates conventional packaged cookies from better-for-you brands. */
type CookieQualityTier = "conventional_cookie" | "better_for_you_cookie";

const BETTER_FOR_YOU_COOKIE_PATTERNS =
  /\b(simple mills|partake|highkey|lenny|l[e']?onard|back to nature|nana's|madegood)\b/i;

function detectCookieQualityTier(product: ProductInfo): CookieQualityTier | null {
  const text =
    `${product.name} ${product.brand ?? ""} ${product.ingredients ?? ""} ${product.categories ?? ""}`.toLowerCase();
  if (!/\b(cookie|cookies|biscuit|oreo|chips\s*ahoy)\b/i.test(text)) return null;
  if (BETTER_FOR_YOU_COOKIE_PATTERNS.test(text)) return "better_for_you_cookie";
  return "conventional_cookie";
}

const INSTANT_NOODLE_KEYWORDS = [
  "ramen",
  "buldak",
  "shin ramen",
  "shin ramyun",
  "cup noodle",
  "instant noodle",
  "maruchan",
  "nissin",
  "top ramen",
];

const SALTY_SNACK_KEYWORDS = ["cheetos", "doritos", "fritos", "pringles", "chips", "crisps"];

const FAST_FOOD_KEYWORDS = [
  "fast food",
  "burger",
  "big mac",
  "whopper",
  "mcnugget",
  "mcnuggets",
  "hot dog",
  "corn dog",
  "french fries",
  "fried chicken",
];

const ANTI_INFLAMMATORY_KEYWORDS = [
  "omega-3",
  "omega 3",
  "fish oil",
  "salmon",
  "sardine",
  "mackerel",
  "flaxseed",
  "chia",
  "walnut",
  "walnuts",
  "turmeric",
  "ginger",
  "green tea",
  "matcha",
  "blueberry",
  "blueberries",
  "acai",
  "pomegranate",
  "olive oil",
  "extra virgin",
  "dark chocolate",
  "cacao",
  "cocoa powder",
];

const WHOLE_FOOD_KEYWORDS = [
  "banana",
  "apple",
  "orange",
  "grape",
  "strawberry",
  "mango",
  "carrot",
  "tomato",
  "cucumber",
  "lettuce",
  "celery",
  "brown rice",
  "quinoa",
  "sweet potato",
  "potato",
  "egg",
  "eggs",
  "chicken breast",
  "turkey",
  "almond",
  "almonds",
  "cashew",
  "cashews",
  "pistachio",
  "bone broth",
];

const REFINED_GRAIN_KEYWORDS = [
  "white rice",
  "white bread",
  "white flour",
  "enriched flour",
  "enriched wheat flour",
  "white pasta",
  "macaroni",
  "spaghetti",
  "all-purpose flour",
  "bleached flour",
];

// Negative ingredient signals
const ARTIFICIAL_SWEETENERS = [
  "sorbitol",
  "mannitol",
  "xylitol",
  "maltitol",
  "erythritol",
  "aspartame",
  "sucralose",
  "saccharin",
  "acesulfame",
  "neotame",
  "advantame",
];

const ARTIFICIAL_COLORS = [
  "red 40",
  "red 3",
  "yellow 5",
  "yellow 6",
  "blue 1",
  "blue 2",
  "green 3",
  "caramel color",
  "e102",
  "e110",
  "e122",
  "e124",
  "e129",
  "e131",
  "e132",
  "e133",
  "e150",
  "e151",
  "e155",
  "e171",
];

const PROCESSED_ADDITIVES = [
  "monosodium glutamate",
  "msg",
  "carrageenan",
  "polysorbate",
  "sodium benzoate",
  "potassium sorbate",
  "bha",
  "bht",
  "tbhq",
  "tertiary butylhydroquinone",
  "sodium nitrate",
  "sodium nitrite",
  "artificial flavor",
  "artificial flavour",
  "artificial color",
  "artificial colour",
  "modified starch",
  "modified food starch",
  "partially hydrogenated",
  "e211",
  "e220",
  "e250",
  "e251",
  "e252",
  "e320",
  "e321",
];

const INFLAMMATORY_INGREDIENTS = [
  "partially hydrogenated",
  "trans fat",
  "palm oil",
  "soybean oil",
  "corn oil",
  "cottonseed oil",
  "hydrogenated",
  "margarine",
  "shortening",
  "high fructose corn syrup",
  "hfcs",
  ...ARTIFICIAL_COLORS,
];

const SKIN_POSITIVE_KEYWORDS = [
  "omega-3",
  "omega 3",
  "fish oil",
  "flaxseed",
  "chia",
  "vitamin e",
  "vitamin c",
  "vitamin a",
  "zinc",
  "selenium",
  "green tea",
  "turmeric",
  "collagen",
  "aloe vera",
  "avocado",
  "blueberry",
  "blueberries",
  "sweet potato",
];

const GUT_IRRITANTS = ["carrageenan", "polysorbate", ...ARTIFICIAL_SWEETENERS, "xanthan gum", "cellulose gum"];

const FRIED_REFINED_SIGNALS = [
  "fried",
  "deep fried",
  "fried tortilla",
  "tortilla chips",
  "white flour",
  "maida",
  "refined flour",
  "shortening",
  "hydrogenated",
  "palm oil",
];

// ═══════════════════════════════════════════════════════════════════════════
//  UTILITIES
// ═══════════════════════════════════════════════════════════════════════════

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Piecewise-linear interpolation over sorted [value, score] breakpoints.
 * Clamps to the first/last score outside the range. The workhorse of v5's
 * continuous scoring — distinct inputs map to distinct outputs.
 */
function curve(value: number, points: Array<[number, number]>): number {
  if (points.length === 0) return 0;
  if (value <= points[0][0]) return points[0][1];
  const last = points[points.length - 1];
  if (value >= last[0]) return last[1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    if (value <= x2) {
      const t = (value - x1) / (x2 - x1);
      return y1 + t * (y2 - y1);
    }
  }
  return last[1];
}

/**
 * Order-preserving asymptotic cap: scores above `cap` are compressed toward
 * it (slope 0.25) instead of flattened onto it, so ranking survives.
 */
function softCap(score: number, cap: number, slope = 0.25): number {
  return score <= cap ? score : cap + (score - cap) * slope;
}

/** Order-preserving asymptotic floor — mirror of softCap. */
function softFloor(score: number, floor: number, slope = 0.25): number {
  return score >= floor ? score : floor - (floor - score) * slope;
}

/**
 * Deterministic tie-breaker for low-confidence (name-only) products: a stable
 * hash of the product identity mapped to [-3, +3]. Prevents walls of identical
 * fallback scores in category lists without introducing run-to-run randomness.
 */
function nameTieBreak(product: ProductInfo): number {
  const key = `${product.barcode || ""}|${product.brand || ""}|${product.name}`;
  let hash = 5381;
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) + hash + key.charCodeAt(i)) | 0;
  }
  return ((Math.abs(hash) % 61) - 30) / 10;
}

function ingredientsLower(ing?: string): string {
  return (ing ?? "").toLowerCase();
}

function splitOrdered(ing?: string): string[] {
  if (!ing?.trim()) return [];
  return ing
    .replace(/\r\n?/g, "\n")
    .trim()
    .split(/[,;]|\s+and\s+|\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);
}

// Word-boundary keyword matching. Plain substring matching caused real
// misclassifications: "chocolate".includes("cola") scored chocolate bars as
// sodas, "chipotle" hit "chip", etc.
const KW_REGEX_CACHE = new Map<string, RegExp>();

function kwRegex(k: string): RegExp {
  let re = KW_REGEX_CACHE.get(k);
  if (!re) {
    const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i");
    KW_REGEX_CACHE.set(k, re);
  }
  return re;
}

function textHasKw(text: string, k: string): boolean {
  return kwRegex(k).test(text);
}

function countKw(text: string, kws: string[]): number {
  let c = 0;
  for (const k of kws) if (textHasKw(text, k)) c++;
  return c;
}

/** Position-weighted count: early = high weight, late = low. */
function weightedCount(ordered: string[], kws: string[], direction: "bad" | "good"): number {
  let sum = 0;
  for (let i = 0; i < ordered.length; i++) {
    const ing = ordered[i].toLowerCase();
    const w =
      direction === "bad"
        ? i <= 2
          ? 1.0
          : i <= 5
            ? 0.7
            : i <= 9
              ? 0.4
              : 0.2
        : i <= 2
          ? 1.2
          : i <= 5
            ? 1.0
            : i <= 9
              ? 0.7
              : 0.4;
    for (const k of kws) {
      if (textHasKw(ing, k)) {
        sum += w;
        break;
      }
    }
  }
  return sum;
}

// ═══════════════════════════════════════════════════════════════════════════
//  1. SERVING-SIZE ESTIMATOR
// ═══════════════════════════════════════════════════════════════════════════

/** Estimate a realistic serving size in grams from name + categories. */
function estimateServingG(product: ProductInfo): number {
  const text = `${product.name} ${product.categories ?? ""} ${product.brand}`.toLowerCase();

  // Dairy drinks
  if (/kefir|yogurt drink|yoghurt drink|lassi|ayran/.test(text)) return 200;
  // Yogurt (spoonable)
  if (/yogurt|yoghurt|skyr/.test(text)) return 150;
  // Cheese
  if (/cheese|fromage/.test(text)) return 30;
  // Milk, plant milk
  if (/milk|oat milk|almond milk|soy milk/.test(text)) return 250;
  // Juice, soft drink
  if (/juice|\bsoda\b|\bcola\b|lemonade|energy drink|kombucha/.test(text)) return 250;
  // Bread
  if (/bread|toast|bagel|muffin|bun/.test(text)) return 70;
  // Oats / porridge (before generic cereal — oats products often categorized as cereals)
  if (/oats|oatmeal|porridge/.test(text)) return 80;
  // Cereal
  if (/cereal|granola|muesli/.test(text)) return 45;
  // Chips / crisps / snack
  if (/chips|crisps|doritos|cheetos|pringles|popcorn|pretzel|snack/.test(text)) return 30;
  // Chocolate / candy bar
  if (/chocolate|candy|bar|snickers|mars|twix|kit kat/.test(text)) return 45;
  // Cookie / biscuit
  if (/cookie|biscuit|cracker/.test(text)) return 35;
  // Nuts / seeds
  if (/nuts|almonds|cashews|pistachios|seeds|peanut butter|nut butter/.test(text)) return 30;
  // Ice cream
  if (/ice cream|gelato|frozen dessert/.test(text)) return 100;
  // Pasta / noodle
  if (/pasta|spaghetti|noodle|ramen|macaroni/.test(text)) return 80;
  // Rice
  if (/rice/.test(text)) return 100;
  // Soup / broth
  if (/soup|broth|stew/.test(text)) return 250;
  // Kimchi / sauerkraut / fermented veg
  if (/kimchi|sauerkraut|pickle/.test(text)) return 50;
  // Miso
  if (/miso/.test(text)) return 20;
  // Vegetables / salad
  if (/vegetable|salad|carrot|broccoli|spinach|kale|tomato|cucumber/.test(text)) return 90;
  // Fruit
  if (/banana|apple|orange|grape|strawberry|mango|fruit|berry/.test(text)) return 120;
  // Meat / fish
  if (/chicken|beef|pork|turkey|fish|salmon|tuna|lamb/.test(text)) return 120;
  // Egg
  if (/egg/.test(text)) return 60;
  // Protein bar / supplement
  if (/protein bar|supplement|whey/.test(text)) return 40;
  // Burger / fast food
  if (/burger|big mac|whopper|sandwich|wrap/.test(text)) return 200;
  // Pizza
  if (/pizza/.test(text)) return 150;
  // Sauce / condiment
  if (/sauce|ketchup|mayo|mustard|dressing/.test(text)) return 20;
  // Cooking oils
  if (/olive oil|avocado oil|coconut oil|sesame oil|grapeseed oil|oil\b/.test(text)) return 15;

  return 100; // default
}

/** Scale nutrition from "per 100 g" to estimated serving. */
interface ServingNutrition {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  sugar_g: number;
  sodium_mg: number;
  saturated_fat_g: number;
  servingG: number;
}

function toServing(product: ProductInfo): ServingNutrition {
  const n = product.nutrition;
  // Per-serving sources (chain menus, label-scanned servings) are already
  // absolute — rescaling them by estimateServingG would double-count.
  if (product.nutrition_basis === "per_serving") {
    return {
      calories: Math.round(n.calories ?? 0),
      protein_g: +(n.protein_g ?? 0).toFixed(1),
      carbs_g: +(n.carbs_g ?? 0).toFixed(1),
      fat_g: +(n.fat_g ?? 0).toFixed(1),
      fiber_g: +(n.fiber_g ?? 0).toFixed(1),
      sugar_g: +(n.sugar_g ?? 0).toFixed(1),
      sodium_mg: Math.round(n.sodium_mg ?? 0),
      saturated_fat_g: +(n.saturated_fat_g ?? 0).toFixed(1),
      servingG: product.serving_g ?? estimateServingG(product),
    };
  }
  const s = estimateServingG(product);
  const f = s / 100; // scale factor
  return {
    calories: Math.round((n.calories ?? 0) * f),
    protein_g: +((n.protein_g ?? 0) * f).toFixed(1),
    carbs_g: +((n.carbs_g ?? 0) * f).toFixed(1),
    fat_g: +((n.fat_g ?? 0) * f).toFixed(1),
    fiber_g: +((n.fiber_g ?? 0) * f).toFixed(1),
    sugar_g: +((n.sugar_g ?? 0) * f).toFixed(1),
    sodium_mg: Math.round((n.sodium_mg ?? 0) * f),
    saturated_fat_g: +((n.saturated_fat_g ?? 0) * f).toFixed(1),
    servingG: s,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
//  2. FOOD CATEGORY DETECTOR
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Packaged foods that contain a whole-food or anti-inflammatory ingredient but
 * are not themselves one: condiments and sauces (ketchup is mostly tomato),
 * boxed pasta mixes, and fruit snacks / confectionery (fruit purée + syrup).
 * Matched on name + categories only.
 */
const PROCESSED_LOOKALIKE_RE = new RegExp(
  [
    // Condiments & sauces ("applesauce" is one word, so it never matches "sauce")
    String.raw`\b(?:ketchup|catsup|mayo|mayonnaise|relish|condiments?|salad dressings?|dressings?|barbecue|bbq|sriracha)\b`,
    String.raw`\bmustard\b(?! greens)`,
    String.raw`(?<!apple )\bsauces?\b`,
    // Boxed pasta mixes
    String.raw`\bmac(?:aroni)?\s*(?:&|and|n'?)\s*cheese\b`,
    String.raw`\b(?:shells|spirals|pasta)\s*(?:&|and)\s*(?:white\s+)?(?:cheddar|cheese)\b`,
    String.raw`\bpasta\s+(?:dinner|mix|meal|side)s?\b`,
    String.raw`\b(?:hamburger helper|rice[- ]a[- ]roni|pasta[- ]roni)\b`,
    // Fruit snacks & confectionery
    String.raw`\bfruit\s+(?:snacks?|gumm(?:y|ies)|leathers?|rolls?|roll-ups?|strips?)\b`,
    String.raw`\bfruit by the foot\b`,
    String.raw`\b(?:confectioner(?:y|ies)|confections?|candies|gumm(?:y|ies))\b`,
  ].join("|"),
  "i",
);

/** Colour additives and flavour extracts ("turmeric (color)") are not food identity. */
const ADDITIVE_ITEM_RE = /\bcolou?r(?:s|ing)?\b|\bextracts?\b|\bfor colou?r\b/i;

/**
 * Text that says what a product *is*: name, categories, and its first few
 * ingredients (minus colourants). Trace spices and colours further down the
 * list must not turn mac & cheese into an anti-inflammatory food.
 */
function identityText(product: ProductInfo): string {
  const leading = splitOrdered(product.ingredients)
    .filter((i) => !ADDITIVE_ITEM_RE.test(i))
    .slice(0, 3)
    .join(", ");
  return `${product.name} ${product.categories ?? ""} ${leading}`.toLowerCase();
}

export function detectCategory(product: ProductInfo): FoodCategory {
  // Restaurant/chain items are prepared food — never let wholesome-sounding
  // component names ("Chicken Bowl") earn whole-food treatment, nor "Burger"
  // trigger packaged ultra-processed subtypes. They get their own context.
  if (product.source === "chain_menu" || product.categories === "chain_menu") {
    return "restaurant_meal";
  }

  const text = `${product.name} ${product.categories ?? ""} ${product.ingredients ?? ""}`.toLowerCase();
  const taxonomy = classifyProduct(product);
  const processedLookalike = PROCESSED_LOOKALIKE_RE.test(`${product.name} ${product.categories ?? ""}`);
  const identity = identityText(product);

  // Order matters — most specific first
  if (PROBIOTIC_KEYWORDS.some((k) => textHasKw(text, k))) return "probiotic";
  if (taxonomy === "sweet_breakfast_cereal") return "ultra_processed";
  if (taxonomy === "snack_bar") return "general";
  if (ULTRA_PROCESSED_KEYWORDS.some((k) => textHasKw(text, k) && !isUnsweetenedDrinkWord(k, product))) {
    return "ultra_processed";
  }
  if (!processedLookalike && ANTI_INFLAMMATORY_KEYWORDS.some((k) => textHasKw(identity, k))) {
    return "anti_inflammatory";
  }
  if (/\b(?:fruit )?juice\b/.test(text) && !/vegetable juice|lemon juice|lime juice/.test(text)) {
    return "high_sugar";
  }
  if (!processedLookalike && WHOLE_FOOD_KEYWORDS.some((k) => textHasKw(identity, k))) return "whole_food";
  if (REFINED_GRAIN_KEYWORDS.some((k) => textHasKw(text, k))) return "refined_grain";
  if (
    HIGH_FIBER_KEYWORDS.some((k) => {
      if (k === "bean") return /\bbeans?\b/.test(text) && !/soybean/.test(text);
      if (k === "pea") return /\bpeas?\b/.test(text) && !/chickpea/.test(text);
      if (k === "oat" || k === "oats") {
        return /\boats?\b/.test(text) && taxonomy === "plain_cereal";
      }
      return textHasKw(text, k);
    })
  ) {
    return "high_fiber";
  }
  return "general";
}

/** Name/categories-only sub-type for ultra_processed; call only when category is ultra_processed. */
function detectUltraProcessedSubtype(product: ProductInfo): UltraProcessedSubtype {
  const text = `${product.name} ${product.categories ?? ""}`.toLowerCase();
  if (SUGAR_SWEETENED_BEVERAGE_KEYWORDS.some((k) => textHasKw(text, k))) return "sugar_sweetened_beverage";
  if (INSTANT_NOODLE_KEYWORDS.some((k) => textHasKw(text, k))) return "instant_noodle";
  if (SALTY_SNACK_KEYWORDS.some((k) => textHasKw(text, k))) return "salty_snack";
  if (FAST_FOOD_KEYWORDS.some((k) => textHasKw(text, k))) return "fast_food";
  return null;
}

/** Effective sugar/sodium for penalty math when subtype suggests high value but data is missing. */
function effectiveSugarForPenalty(sn: ServingNutrition, subtype: UltraProcessedSubtype): number {
  const raw = sn.sugar_g ?? 0;
  if (raw > 0) return raw;
  if (subtype === "sugar_sweetened_beverage") return 26;
  return raw;
}

function effectiveSodiumForPenalty(sn: ServingNutrition, subtype: UltraProcessedSubtype): number {
  const raw = sn.sodium_mg ?? 0;
  if (raw > 0) return raw;
  if (subtype === "instant_noodle") return 1000;
  return raw;
}

// ═══════════════════════════════════════════════════════════════════════════
//  3. INGREDIENT-SIGNAL ANALYSIS
// ═══════════════════════════════════════════════════════════════════════════

interface IngredientSignals {
  liveCultures: boolean;
  wholeGrain: boolean;
  prebiotic: boolean;
  omega3: boolean;
  antioxidants: boolean;
  hfcs: boolean;
  partiallyHydro: boolean;
  artificialColorCount: number;
  modifiedStarchPrimary: boolean;
  additiveCount: number;
  inflammatoryCount: number;
  sweetenerCount: number;
  gutIrritantCount: number;
  friedRefinedCount: number;
}

/** One adjustment a chip score took: how much, and why (a code lib/chip-explanations.ts words). */
export type ChipReason = { delta: number; code: string };
export type ChipArea = "bloat" | "digestion" | "skin" | "energy";
type ChipNote = (delta: number, code: string) => void;
const noChipNote: ChipNote = () => {};

function analyzeIngredients(product: ProductInfo): IngredientSignals {
  const ing = ingredientsLower(product.ingredients);
  const ordered = splitOrdered(product.ingredients);

  const liveCultures =
    /live cultures|active cultures|live and active/.test(ing) ||
    PROBIOTIC_KEYWORDS.some((k) => k !== "fermented" && textHasKw(ing, k));
  const wholeGrain = /whole grain|whole wheat|100% whole/.test(ing);
  const prebiotic = PREBIOTIC_KEYWORDS.some((k) => textHasKw(ing, k));
  const omega3 = /omega.?3|fish oil|flaxseed oil|chia seed/.test(ing);
  const antioxidants = /vitamin c|vitamin e|polyphenol|antioxidant|green tea extract|turmeric/.test(ing);
  const hfcs = /high fructose corn syrup|hfcs/.test(ing);
  const partiallyHydro = /partially hydrogenated/.test(ing);

  const artificialColorCount = countKw(ing, ARTIFICIAL_COLORS);
  const modifiedStarchPrimary =
    ordered.length > 0 && ordered.slice(0, 3).some((s) => /modified (food )?starch/.test(s.toLowerCase()));

  const additiveCount =
    ordered.length > 0
      ? Math.round(weightedCount(ordered, PROCESSED_ADDITIVES, "bad"))
      : countKw(ing, PROCESSED_ADDITIVES);

  const inflammatoryCount =
    ordered.length > 0
      ? Math.round(weightedCount(ordered, INFLAMMATORY_INGREDIENTS, "bad"))
      : countKw(ing, INFLAMMATORY_INGREDIENTS);

  const sweetenerCount = countKw(ing, ARTIFICIAL_SWEETENERS);
  const gutIrritantCount =
    ordered.length > 0 ? Math.round(weightedCount(ordered, GUT_IRRITANTS, "bad")) : countKw(ing, GUT_IRRITANTS);
  const friedRefinedCount =
    ordered.length > 0
      ? Math.round(weightedCount(ordered, FRIED_REFINED_SIGNALS, "bad"))
      : countKw(ing, FRIED_REFINED_SIGNALS);

  return {
    liveCultures,
    wholeGrain,
    prebiotic,
    omega3,
    antioxidants,
    hfcs,
    partiallyHydro,
    artificialColorCount,
    modifiedStarchPrimary,
    additiveCount,
    inflammatoryCount,
    sweetenerCount,
    gutIrritantCount,
    friedRefinedCount,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
//  4. SUB-SCORE FUNCTIONS (all 0-10, higher = better)
// ═══════════════════════════════════════════════════════════════════════════

// ── BLOATING (0-10, higher = less bloating) ──────────────────────────────
//
// Every adjustment also calls `n(delta, code)` so the chip's explanation
// (lib/chip-explanations.ts) lists exactly what moved the score. `n` never
// changes the score.

function scoreBloating(
  sn: ServingNutrition,
  cat: FoodCategory,
  sig: IngredientSignals,
  product: ProductInfo,
  n: ChipNote = noChipNote,
): number {
  // Probiotic foods actively REDUCE bloating — start high (8 = user benchmark for kefir)
  if (cat === "probiotic") {
    let s = 8;
    n(2, "probiotic_food");
    if (sn.sodium_mg > 600) { s -= 1; n(-1, "sodium_high"); }
    if (sn.sugar_g > 15) { s -= 1; n(-1, "sugar_high"); }
    return clamp(Math.round(s), 0, 10);
  }

  // Ultra-processed: differentiate by sub-type (soda lowest, then ramen, then chips, then other)
  if (cat === "ultra_processed") {
    const subtype = detectUltraProcessedSubtype(product);
    let s =
      subtype === "sugar_sweetened_beverage"
        ? 2
        : subtype === "instant_noodle" || subtype === "salty_snack" || subtype === "fast_food"
          ? 3
          : 4;
    n(s - 6, `ultra_${subtype ?? "other"}`);
    const effSodium = effectiveSodiumForPenalty(sn, subtype);
    if (effSodium > 600) { s -= 1; n(-1, "sodium_high"); }
    if (sig.sweetenerCount > 0) { s -= 1; n(-1, "sweeteners"); }
    if (sn.fiber_g >= 2) { s += 1; n(1, "fiber_some"); }
    return clamp(Math.round(s), 0, 10);
  }

  // General baseline
  let s = 6;

  // Sodium per serving
  if (sn.sodium_mg > 800) { s -= 3; n(-3, "sodium_very_high"); }
  else if (sn.sodium_mg > 600) { s -= 2; n(-2, "sodium_high"); }
  else if (sn.sodium_mg > 400) { s -= 1; n(-1, "sodium_moderate"); }
  else if (sn.sodium_mg < 150) { s += 1; n(1, "sodium_low"); }

  // Sugar
  if (sn.sugar_g > 25) { s -= 2; n(-2, "sugar_very_high"); }
  else if (sn.sugar_g > 15) { s -= 1; n(-1, "sugar_high"); }
  else if (sn.sugar_g < 5) { s += 1; n(1, "sugar_low"); }

  // Fiber: moderate = helpful; very high (>10 g/serving) can cause gas
  if (sn.fiber_g >= 3 && sn.fiber_g <= 8) { s += 1; n(1, "fiber_good"); }
  else if (sn.fiber_g > 12) { s -= 1; n(-1, "fiber_very_high"); }

  // Sweeteners are a major bloating trigger
  if (sig.sweetenerCount >= 2) { s -= 2; n(-2, "sweeteners"); }
  else if (sig.sweetenerCount === 1) { s -= 1; n(-1, "sweeteners"); }

  // Carbonation
  const ing = ingredientsLower(product.ingredients);
  if (/carbonated|sparkling|soda/.test(ing)) { s -= 2; n(-2, "carbonation"); }

  // Probiotics / prebiotics help even in non-probiotic products
  if (sig.liveCultures) { s += 1; n(1, "live_cultures"); }
  if (sig.prebiotic) { s += 1; n(1, "prebiotic"); }

  // Gut irritants
  if (sig.gutIrritantCount >= 3) { s -= 2; n(-2, "gut_irritants"); }
  else if (sig.gutIrritantCount >= 1) { s -= 1; n(-1, "gut_irritants"); }
  if (sig.friedRefinedCount >= 2) { s -= 2; n(-2, "fried_refined"); }
  else if (sig.friedRefinedCount >= 1) { s -= 1; n(-1, "fried_refined"); }

  // Whole foods are gentler
  if (cat === "whole_food" || cat === "anti_inflammatory") { s += 1; n(1, "whole_food"); }

  return clamp(Math.round(s), 0, 10);
}

// ── DIGESTION (0-10) ─────────────────────────────────────────────────────

function scoreDigestion(
  sn: ServingNutrition,
  cat: FoodCategory,
  sig: IngredientSignals,
  product: ProductInfo,
  n: ChipNote = noChipNote,
): number {
  if (cat === "probiotic") {
    let s = 9;
    n(4, "probiotic_food");
    // liveCultures bonus baked into base 9 — don't double-count
    if (sig.additiveCount > 2) { s -= 1; n(-1, "additives_some"); }
    return clamp(Math.round(s), 0, 10);
  }

  if (cat === "ultra_processed") {
    const subtype = detectUltraProcessedSubtype(product);
    let s =
      subtype === "sugar_sweetened_beverage"
        ? 2
        : subtype === "instant_noodle" || subtype === "salty_snack" || subtype === "fast_food"
          ? 3
          : 4;
    n(s - 5, `ultra_${subtype ?? "other"}`);
    if (sn.fiber_g >= 3) { s += 1; n(1, "fiber_good"); }
    if (sig.additiveCount > 5) { s -= 1; n(-1, "additives_many"); }
    return clamp(Math.round(s), 0, 10);
  }

  let s = 5;

  // Fiber is king for digestion
  if (sn.fiber_g >= 5) { s += 1.5; n(1.5, "fiber_high"); }
  else if (sn.fiber_g >= 3) { s += 1; n(1, "fiber_good"); }
  // Very high fiber in single serving can overwhelm
  if (sn.fiber_g > 15) { s -= 1; n(-1, "fiber_very_high"); }

  // Live cultures / probiotics
  if (sig.liveCultures) { s += 2; n(2, "live_cultures"); }
  if (sig.prebiotic) { s += 1; n(1, "prebiotic"); }

  // Whole grain helps
  if (sig.wholeGrain) { s += 1; n(1, "whole_grain"); }

  // Irritants
  if (sig.gutIrritantCount >= 3) { s -= 2; n(-2, "gut_irritants"); }
  else if (sig.gutIrritantCount >= 1) { s -= 1; n(-1, "gut_irritants"); }

  // Additives
  if (sig.additiveCount > 5) { s -= 2; n(-2, "additives_many"); }
  else if (sig.additiveCount > 2) { s -= 1; n(-1, "additives_some"); }
  if (sig.friedRefinedCount >= 2) { s -= 1; n(-1, "fried_refined"); }

  // Very high fat slows digestion
  if (sn.fat_g > 20) { s -= 1; n(-1, "fat_high"); }

  return clamp(Math.round(s), 0, 10);
}

// ── SKIN (0-10) ──────────────────────────────────────────────────────────

function scoreSkin(
  sn: ServingNutrition,
  cat: FoodCategory,
  sig: IngredientSignals,
  product: ProductInfo,
  n: ChipNote = noChipNote,
): number {
  if (cat === "ultra_processed") {
    const subtype = detectUltraProcessedSubtype(product);
    let s =
      subtype === "sugar_sweetened_beverage"
        ? 1
        : subtype === "instant_noodle"
          ? 2
          : subtype === "salty_snack" || subtype === "fast_food"
            ? 2.5
            : 3;
    n(s - 5, `ultra_${subtype ?? "other"}`);
    const effSugar = effectiveSugarForPenalty(sn, subtype);
    if (effSugar > 15) { s -= 1; n(-1, "sugar_high"); }
    if (sig.artificialColorCount > 0) { s -= 1; n(-1, "artificial_colors"); }
    return clamp(Math.round(s), 0, 10);
  }

  let s = 5;

  // Sugar: inflammation and glycation
  if (sn.sugar_g > 25) { s -= 2; n(-2, "sugar_very_high"); }
  else if (sn.sugar_g > 15) { s -= 1.5; n(-1.5, "sugar_high"); }
  else if (sn.sugar_g > 8) { s -= 0.5; n(-0.5, "sugar_moderate"); }
  else if (sn.sugar_g < 3) { s += 0.5; n(0.5, "sugar_low"); }

  // Saturated fat
  if (sn.saturated_fat_g > 8) { s -= 1.5; n(-1.5, "sat_fat_high"); }
  else if (sn.saturated_fat_g > 5) { s -= 0.5; n(-0.5, "sat_fat_moderate"); }

  // Inflammatory ingredients
  if (sig.inflammatoryCount >= 4) { s -= 2; n(-2, "inflammatory"); }
  else if (sig.inflammatoryCount >= 2) { s -= 1; n(-1, "inflammatory"); }

  // Positive signals
  if (sig.omega3) { s += 2; n(2, "omega3"); }
  if (sig.antioxidants) { s += 1; n(1, "antioxidants"); }

  // Skin-positive ingredients (position weighted)
  const ordered = splitOrdered(product.ingredients);
  if (ordered.length > 0) {
    const posW = weightedCount(ordered, SKIN_POSITIVE_KEYWORDS, "good");
    const bonus = Math.min(posW * 0.8, 2);
    s += bonus;
    if (bonus > 0) n(bonus, "skin_positive");
  }

  // Artificial colors are directly linked to inflammation
  if (sig.artificialColorCount >= 3) { s -= 1.5; n(-1.5, "artificial_colors"); }
  else if (sig.artificialColorCount >= 1) { s -= 0.5; n(-0.5, "artificial_colors"); }
  if (sig.friedRefinedCount >= 2) { s -= 1.5; n(-1.5, "fried_refined"); }
  else if (sig.friedRefinedCount >= 1) { s -= 0.5; n(-0.5, "fried_refined"); }

  // Probiotic foods are good for skin (gut-skin axis)
  if (cat === "probiotic") { s += 1.5; n(1.5, "probiotic_food"); }
  if (cat === "anti_inflammatory") { s += 1.5; n(1.5, "anti_inflammatory"); }
  if (cat === "whole_food") { s += 0.5; n(0.5, "whole_food"); }

  // HFCS is particularly bad for skin
  if (sig.hfcs) { s -= 1; n(-1, "hfcs"); }

  return clamp(Math.round(s), 0, 10);
}

// ── ENERGY & MOOD (0-10) ─────────────────────────────────────────────────

function scoreEnergy(
  sn: ServingNutrition,
  cat: FoodCategory,
  sig: IngredientSignals,
  product: ProductInfo,
  n: ChipNote = noChipNote,
): number {
  // Ultra-processed sets the score outright (below), so notes wait until we know.
  const notes: [number, string][] = [];
  const m: ChipNote = (d, c) => notes.push([d, c]);
  let s = 5;

  // Protein sustains energy
  if (sn.protein_g >= 15) { s += 2; m(2, "protein_high"); }
  else if (sn.protein_g >= 8) { s += 1; m(1, "protein_some"); }

  // Fiber sustains energy (slow release)
  if (sn.fiber_g >= 5) { s += 1; m(1, "fiber_high"); }
  else if (sn.fiber_g >= 2) { s += 0.5; m(0.5, "fiber_some"); }

  // High sugar = spike then crash
  if (sn.sugar_g > 25) { s -= 2; m(-2, "sugar_very_high"); }
  else if (sn.sugar_g > 15) { s -= 1; m(-1, "sugar_high"); }

  // Very high fat = sluggish
  if (sn.fat_g > 25) { s -= 1; m(-1, "fat_high"); }

  // Complex carbs vs refined
  if (sig.wholeGrain) { s += 1; m(1, "whole_grain"); }
  if (cat === "refined_grain") { s -= 0.5; m(-0.5, "refined_grain"); }

  // B vitamins, caffeine
  const ing = ingredientsLower(product.ingredients);
  if (/vitamin b|thiamin|riboflavin|niacin|b12|b6/.test(ing)) { s += 0.5; m(0.5, "b_vitamins"); }
  if (/caffeine|coffee|guarana|green tea/.test(ing)) { s += 0.5; m(0.5, "caffeine"); }

  // Probiotic foods support gut-brain axis (moderate boost)
  if (cat === "probiotic") { s += 1; m(1, "probiotic_food"); }

  // Ultra-processed = energy crash; sub-type bases for differentiation
  if (cat === "ultra_processed") {
    const subtype = detectUltraProcessedSubtype(product);
    s =
      subtype === "sugar_sweetened_beverage"
        ? 2
        : subtype === "instant_noodle"
          ? 3
          : subtype === "salty_snack" || subtype === "fast_food"
            ? 3
            : 3.5;
    n(s - 5, `ultra_${subtype ?? "other"}`);
    return clamp(Math.round(s), 0, 10);
  }

  if (sig.friedRefinedCount >= 2) { s -= 2; m(-2, "fried_refined"); }
  else if (sig.friedRefinedCount >= 1) { s -= 1; m(-1, "fried_refined"); }

  // Anti-inflammatory = stable energy
  if (cat === "anti_inflammatory") { s += 1; m(1, "anti_inflammatory"); }

  // Whole food
  if (cat === "whole_food") { s += 0.5; m(0.5, "whole_food"); }

  for (const [d, c] of notes) n(d, c);
  return clamp(Math.round(s), 0, 10);
}

// ═══════════════════════════════════════════════════════════════════════════
//  5. GUTSY SCORE PILLARS (0–100 each, continuous)
// ═══════════════════════════════════════════════════════════════════════════

/** Calibration anchors per category. Used (a) in the missing-data proxy and
 * (b) as a 15% blend on each pillar — an anchor, never a funnel. */
const CATEGORY_PRIORS: Record<FoodCategory, { iq: number; proc: number; nut: number }> = {
  probiotic: { iq: 82, proc: 78, nut: 72 },
  high_fiber: { iq: 78, proc: 72, nut: 70 },
  ultra_processed: { iq: 35, proc: 28, nut: 35 },
  high_sugar: { iq: 40, proc: 40, nut: 35 },
  anti_inflammatory: { iq: 80, proc: 78, nut: 72 },
  whole_food: { iq: 82, proc: 82, nut: 74 },
  refined_grain: { iq: 55, proc: 48, nut: 52 },
  restaurant_meal: { iq: 55, proc: 38, nut: 48 },
  general: { iq: 62, proc: 60, nut: 58 },
};

const PRIOR_BLEND = 0.15;

function blendWithPrior(computed: number, prior: number): number {
  return (1 - PRIOR_BLEND) * computed + PRIOR_BLEND * prior;
}

// --- Nutrient curves (per estimated serving) --------------------------------

const SUGAR_POINTS: Array<[number, number]> = [
  [0, 100],
  [5, 82],
  [10, 64],
  [15, 48],
  [25, 26],
  [40, 10],
  [60, 0],
];
const FIBER_POINTS: Array<[number, number]> = [
  [0, 38],
  [2, 56],
  [4, 72],
  [6, 85],
  [10, 96],
  [15, 100],
  [20, 100],
  [30, 88],
];
const SODIUM_POINTS: Array<[number, number]> = [
  [0, 88],
  [140, 82],
  [300, 70],
  [500, 56],
  [800, 38],
  [1200, 20],
  [2000, 4],
];
const SATFAT_POINTS: Array<[number, number]> = [
  [0, 90],
  [2, 80],
  [5, 62],
  [8, 45],
  [12, 28],
  [20, 8],
];
const PROTEIN_POINTS: Array<[number, number]> = [
  [0, 42],
  [5, 60],
  [10, 76],
  [15, 88],
  [25, 100],
];
const CALORIE_POINTS: Array<[number, number]> = [
  [80, 90],
  [200, 76],
  [300, 62],
  [400, 48],
  [600, 24],
  [900, 8],
];
const SUGAR_DENSITY_POINTS: Array<[number, number]> = [
  [5, 95],
  [10, 72],
  [15, 55],
  [25, 32],
  [50, 8],
];
// realFoodRatio is expressed 0-100 by lib/real-food-classification.
const REAL_FOOD_POINTS: Array<[number, number]> = [
  [0, -10],
  [25, -5],
  [50, 2],
  [75, 8],
  [100, 12],
];

// --- Ingredient risk analysis (drives IQ + processing pillars) --------------

interface RiskAnalysis {
  /** Position-weighted sum of risk weights for moderate/negative DB matches
   *  plus a small caution load for unknown tokens. */
  riskLoad: number;
  /** Position-weighted load from positive (whole-food) DB matches. */
  positiveLoad: number;
  matchedCount: number;
}

function positionWeightBad(index: number): number {
  return index <= 2 ? 1.0 : index <= 5 ? 0.8 : index <= 9 ? 0.55 : 0.35;
}

function positionWeightGood(index: number): number {
  return index <= 2 ? 1.2 : index <= 5 ? 1.0 : index <= 9 ? 0.7 : 0.4;
}

function analyzeIngredientRisk(ordered: string[]): RiskAnalysis {
  let riskLoad = 0;
  let positiveLoad = 0;
  let matchedCount = 0;

  for (let i = 0; i < ordered.length; i++) {
    const token = ordered[i]
      .toLowerCase()
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!token) continue;
    const entry = matchIngredientDbEntry(token);
    if (!entry) {
      // Unknown ingredient: small caution load — never free.
      riskLoad += 0.4 * positionWeightBad(i);
      continue;
    }
    matchedCount++;
    if (entry.impact === "positive") {
      positiveLoad += positionWeightGood(i);
    } else if (entry.impact !== "neutral") {
      riskLoad += riskWeightForLevel(entry.riskLevel) * positionWeightBad(i);
    }
  }

  return { riskLoad, positiveLoad, matchedCount };
}

/** Continuous name-derived signal for products with little/no label data. */
function nameSignalScore(product: ProductInfo): number {
  const text = `${product.name} ${product.brand ?? ""} ${product.categories ?? ""}`.toLowerCase();
  const pos =
    countKw(text, PROBIOTIC_KEYWORDS) +
    countKw(text, WHOLE_FOOD_KEYWORDS) +
    countKw(text, ANTI_INFLAMMATORY_KEYWORDS) +
    countKw(text, HIGH_FIBER_KEYWORDS);
  const neg =
    countKw(text, ULTRA_PROCESSED_KEYWORDS) +
    countKw(text, REFINED_GRAIN_KEYWORDS) +
    countKw(text, SUGAR_SWEETENED_BEVERAGE_KEYWORDS);
  return clamp(52 + 6 * pos - 7 * neg, 20, 85);
}

function hasSeedOilInTopThree(items: string[], seedOil: string | null): boolean {
  if (!seedOil) return false;
  const top = items.slice(0, 3).join(" ").toLowerCase();
  return /soybean oil|canola|rapeseed|corn oil|sunflower|safflower|cottonseed|vegetable oil|grapeseed/.test(top);
}

function isPureOilProduct(product: ProductInfo, items: string[]): boolean {
  const text = `${product.name} ${product.ingredients ?? ""}`.toLowerCase();
  if (!/oil|olive|avocado|coconut|sesame/.test(text)) return false;
  if (items.length === 0) return /olive oil|extra virgin/.test(text);
  return items.length <= 2 && items.every((i) => /oil|olive|avocado|coconut|sesame/i.test(i));
}

/** Shared context computed once per product. */
interface PillarContext {
  product: ProductInfo;
  sn: ServingNutrition;
  cat: FoodCategory;
  sig: IngredientSignals;
  signals: HealthSignals;
  subtype: UltraProcessedSubtype;
  taxonomy: ProductCategory;
  risk: RiskAnalysis;
  bevTier: BeverageQualityTier | null;
  cookieTier: CookieQualityTier | null;
  hasIngredients: boolean;
  pureOil: boolean;
}

// --- Ingredient quality pillar ----------------------------------------------

function scoreIngredientQualityPillar(ctx: PillarContext): number {
  const { signals, subtype, taxonomy, bevTier, cookieTier, risk } = ctx;

  let score = 88;

  // Risk-weighted additive penalty with soft saturation: one high-risk
  // ingredient ≈ −22; a heavy Doritos-class load ≈ −45; asymptote −62.
  // Fermented dairy's base (milk, cream) is the food itself, not an additive
  // load — halve it so plain kefir/yogurt aren't penalized for containing milk.
  const effectiveRiskLoad = ctx.cat === "probiotic" ? risk.riskLoad * 0.5 : risk.riskLoad;
  score -= 62 * (1 - Math.exp(-effectiveRiskLoad / 9));

  // Multiple sugar aliases signal engineered sweetness.
  const aliases = signals.sugarAliasCount;
  if (aliases >= 2) score -= 10 * (1 - Math.exp(-(aliases - 1) / 2));

  // Seed oil prominence.
  if (hasSeedOilInTopThree(signals.ingredientItems, signals.seedOils)) score -= 8;
  else if (signals.seedOils) score -= 4;

  // Short, real ingredient lists earn back; whole-food content earns back.
  const itemCount = signals.ingredientItems.length;
  if (itemCount > 0)
    score += curve(itemCount, [
      [1, 8],
      [3, 5],
      [6, 2],
      [10, 0],
    ]);
  score += Math.min(12, risk.positiveLoad * 1.6);

  // Soft category coherence pulls (order-preserving, never funnels).
  if (subtype === "sugar_sweetened_beverage" || bevTier === "conventional_ssb") score = softCap(score, 34);
  if (bevTier === "diet_zero") score = softFloor(score, 50);
  if (bevTier === "functional") score = softFloor(score, 58);
  if (cookieTier === "better_for_you_cookie") score = softFloor(score, 55);
  if (cookieTier === "conventional_cookie") score = softCap(score, 38);
  if (subtype === "salty_snack") score = softCap(score, 36);
  if (subtype === "fast_food") score = softCap(score, 30);
  if (taxonomy === "sweet_breakfast_cereal") score = softCap(score, 55);
  if (signals.additiveResult.count >= 8) score = softCap(score, 20);
  else if (signals.additiveResult.count >= 5) score = softCap(score, 38);

  score = blendWithPrior(score, CATEGORY_PRIORS[ctx.cat].iq);
  return clamp(score, 3, 100);
}

// --- Nutrition pillar ---------------------------------------------------------

function scoreNutritionalPillar(ctx: PillarContext): number {
  const { product, sn, cat, signals, subtype, taxonomy, bevTier, cookieTier, pureOil } = ctx;
  const n = product.nutrition;

  const parts: Array<{ w: number; s: number }> = [];

  // Sugar (with SSB imputation when the label value is missing).
  const rawSugarPresent = n.sugar_g != null;
  const sugarVal = rawSugarPresent ? sn.sugar_g : subtype === "sugar_sweetened_beverage" ? 26 : null;
  if (sugarVal != null) {
    let s = curve(sugarVal, SUGAR_POINTS);
    // Intrinsic sugar (whole fruit, plain dairy ferments) is not added sugar.
    const intrinsic =
      (cat === "whole_food" || cat === "probiotic" || cat === "anti_inflammatory") && signals.sugarAliasCount === 0;
    if (intrinsic) s = Math.max(s, Math.min(100, 60 + sn.fiber_g * 3));
    parts.push({ w: 0.25, s });
  }

  // Fiber & protein are meaningless axes for pure oils — skip, renormalize.
  if (!pureOil && n.fiber_g != null) {
    parts.push({ w: 0.2, s: curve(sn.fiber_g, FIBER_POINTS) });
  }

  const rawSodiumPresent = n.sodium_mg != null;
  const sodiumVal = rawSodiumPresent ? sn.sodium_mg : subtype === "instant_noodle" ? 1000 : null;
  if (sodiumVal != null) parts.push({ w: 0.2, s: curve(sodiumVal, SODIUM_POINTS) });

  if (n.saturated_fat_g != null) parts.push({ w: 0.15, s: curve(sn.saturated_fat_g, SATFAT_POINTS) });

  if (!pureOil && n.protein_g != null) parts.push({ w: 0.1, s: curve(sn.protein_g, PROTEIN_POINTS) });

  if (n.calories != null) {
    let s = curve(sn.calories, CALORIE_POINTS);
    // Calorie-dense but protein-rich foods shouldn't score like empty calories.
    if (sn.protein_g >= 15) s = Math.max(s, 70);
    parts.push({ w: 0.1, s });
  }

  // Sugar density per 100 g (replaces the old hard cap) — skipped for
  // whole foods with purely intrinsic sugars.
  const sugar100 = getSugarsPer100g(product);
  const intrinsicOnly = (cat === "whole_food" || cat === "probiotic") && signals.sugarAliasCount === 0;
  if (sugar100 != null && !intrinsicOnly) {
    parts.push({ w: 0.1, s: curve(sugar100, SUGAR_DENSITY_POINTS) });
  }

  const prior = CATEGORY_PRIORS[cat].nut;
  if (parts.length === 0) {
    // No nutrition data at all: prior + name signal, never a constant.
    return clamp(0.6 * prior + 0.4 * nameSignalScore(product), 5, 95);
  }

  const totalW = parts.reduce((a, p) => a + p.w, 0);
  let score = parts.reduce((a, p) => a + p.w * p.s, 0) / totalW;

  if (cat === "probiotic") score += 12;
  if (cat === "whole_food" && signals.ingredientItems.length === 1) score = softFloor(score, 76);

  // Soft coherence pulls.
  if (subtype === "sugar_sweetened_beverage" || bevTier === "conventional_ssb") score = softCap(score, 22);
  if (bevTier === "diet_zero") score = softFloor(score, 55);
  if (bevTier === "functional") score = softFloor(score, 62);
  if (cookieTier === "better_for_you_cookie") score = softFloor(score, 58);
  if (cookieTier === "conventional_cookie") score = softCap(score, 32);
  if (subtype === "instant_noodle") score = softCap(score, 32);
  if (subtype === "salty_snack") score = softCap(score, 45);
  if (subtype === "fast_food") score = softCap(score, 36);
  if (cat === "restaurant_meal" && sn.sodium_mg >= 900) score = softCap(score, 42);
  if (taxonomy === "sweet_breakfast_cereal") {
    score = softCap(score, 55);
    score = softFloor(score, 48);
  }
  if (taxonomy === "snack_bar") {
    score = softCap(score, 55);
    score = softFloor(score, 38);
  }

  score = blendWithPrior(score, prior);
  return clamp(score, 3, 100);
}

// --- Processing pillar --------------------------------------------------------

function scoreProcessingPillar(ctx: PillarContext, nutScore: number, nameSig: number): number {
  const { cat, signals, subtype, taxonomy, bevTier, cookieTier, risk, hasIngredients } = ctx;
  const prior = CATEGORY_PRIORS[cat].proc;

  if (!hasIngredients) {
    // Empty text would read as NOVA 1 — use the prior/name/nutrition proxy.
    return clamp(0.55 * prior + 0.25 * nameSig + 0.2 * nutScore, 5, 95);
  }

  let novaLevel = signals.novaLevel;
  if (subtype === "sugar_sweetened_beverage" || isUltraProcessedCategory(taxonomy)) novaLevel = 4;

  const novaBase: Record<HealthSignals["novaLevel"], number> = {
    1: 90,
    2: 75,
    3: 55,
    4: 25,
  };

  let score = novaBase[novaLevel];

  // Additive density spreads products within the same NOVA class. Kept gentle
  // — ingredient quality already charges for the additives themselves.
  const density = risk.riskLoad / Math.max(1, signals.ingredientItems.length);
  score -= 10 * (1 - Math.exp(-density / 1.5));

  score += curve(signals.realFoodRatio, REAL_FOOD_POINTS);

  if (cat === "whole_food") score += 5;
  if (cat === "refined_grain") score -= 12;
  if (cat === "restaurant_meal") score -= 10;

  if (cat === "refined_grain" && signals.additiveResult.count >= 2) score = softCap(score, 42);
  if (subtype === "sugar_sweetened_beverage" || bevTier === "conventional_ssb") score = softCap(score, 22);
  if (bevTier === "diet_zero") score = softFloor(score, 48);
  if (bevTier === "functional") score = softFloor(score, 55);
  if (cookieTier === "better_for_you_cookie") score = softFloor(score, 50);
  if (cookieTier === "conventional_cookie") score = softCap(score, 28);
  if (subtype === "salty_snack") score = softCap(score, 28);
  if (subtype === "fast_food") score = softCap(score, 25);
  if (taxonomy === "snack_bar") score = softCap(score, 55);
  if (taxonomy === "sweet_breakfast_cereal") {
    score = softCap(score, 44);
    score = softFloor(score, 38);
  }

  score = blendWithPrior(score, prior);
  return clamp(score, 3, 100);
}

// --- Positive signals pillar ----------------------------------------------------

function scorePositiveSignalsPillar(ctx: PillarContext): number {
  const { cat, sig, signals, taxonomy, risk } = ctx;

  let posLoad = 0;
  if (cat === "probiotic") posLoad += 2.6;
  if (cat === "whole_food") posLoad += 1.5;
  if (cat === "whole_food" && signals.ingredientItems.length === 1) posLoad += 0.4;
  if (cat === "high_fiber") posLoad += 1.2;
  if (cat === "anti_inflammatory") posLoad += 1.2;
  if (sig.liveCultures) posLoad += 1.0;
  if (sig.wholeGrain) posLoad += 0.8;
  if (sig.omega3) posLoad += 0.8;
  if (sig.prebiotic) posLoad += 0.6;
  if (sig.antioxidants) posLoad += 0.4;
  if (ctx.pureOil && /olive|avocado/i.test(ctx.product.name)) posLoad += 0.6;
  if (cat === "restaurant_meal") {
    // Garnish earn-back is capped hard — lettuce on a burger is not a salad.
    posLoad += Math.min(1, risk.positiveLoad / 7);
  } else {
    posLoad += Math.min(2, risk.positiveLoad / 5);
  }

  let negLoad = 0;
  if (cat === "ultra_processed") negLoad += 1.5;
  if (cat === "refined_grain") negLoad += 1.2;
  if (cat === "high_sugar") negLoad += 1.0;
  if (cat === "restaurant_meal") negLoad += 1.5;
  if (ctx.subtype === "fast_food") negLoad += 1.0;
  if (taxonomy === "sweet_breakfast_cereal") negLoad += 1.0;
  if (taxonomy === "snack_bar") negLoad += 0.7;
  negLoad += Math.min(2.5, risk.riskLoad / 8);

  const score = 50 + 34 * (1 - Math.exp(-posLoad / 2.6)) - 28 * (1 - Math.exp(-negLoad / 1.8));
  return clamp(score, 0, 100);
}

function scoreGutHintPillar(bloat: number, digestion: number, skin: number, energy: number): number {
  const avg = (bloat + digestion + skin + energy) / 4;
  return clamp(avg * 10, 0, 100);
}

const RESTAURANT_INDULGENT_RE =
  /burger|big mac|whopper|fries|fried|crispy|nugget|tender|pizza|hot dog|corn dog|shake|mcflurry|blizzard|frosty|donut|doughnut|croissant|danish|brownie|sundae|ice cream/i;

function computeGutsyScoreFromPillars(breakdown: ScoreBreakdown): number {
  return (
    breakdown.ingredientQuality * 0.3 +
    breakdown.processingLevel * 0.25 +
    breakdown.nutritionalProfile * 0.25 +
    breakdown.positiveSignals * 0.15 +
    breakdown.gutHint * 0.05
  );
}

function buildScoreBreakdown(
  ctx: PillarContext,
  bloat: number,
  digestion: number,
  skin: number,
  energy: number,
): ScoreBreakdown {
  const { product, sn, cat, signals, hasIngredients } = ctx;

  const nut = scoreNutritionalPillar(ctx);
  const nameSig = nameSignalScore(product);

  let iq: number;
  if (hasIngredients) {
    iq = scoreIngredientQualityPillar(ctx);
  } else {
    // Missing ingredients: proxy from real per-product attributes — nutrition
    // spread + category anchor + name signal — never a constant.
    iq = clamp(0.5 * nut + 0.3 * CATEGORY_PRIORS[cat].iq + 0.2 * nameSig, 10, 90);
  }

  const proc = scoreProcessingPillar(ctx, nut, nameSig);
  const pos = scorePositiveSignalsPillar(ctx);

  const breakdown: ScoreBreakdown = {
    ingredientQuality: iq,
    processingLevel: proc,
    nutritionalProfile: nut,
    positiveSignals: pos,
    gutHint: scoreGutHintPillar(bloat, digestion, skin, energy),
  };

  const productText = `${product.name} ${product.categories ?? ""}`.toLowerCase();
  if (/oats|oatmeal|porridge/.test(productText) && signals.ingredientItems.length <= 2 && sn.calories > 260) {
    breakdown.nutritionalProfile = softCap(breakdown.nutritionalProfile, 66);
  }
  if (cat === "probiotic" && /kefir|yogurt|yoghurt/.test(productText)) {
    breakdown.positiveSignals = Math.min(100, breakdown.positiveSignals + 4);
    breakdown.nutritionalProfile = Math.min(100, breakdown.nutritionalProfile + 4);
  }

  return breakdown;
}

// ═══════════════════════════════════════════════════════════════════════════
//  6. CONFIDENCE INDICATOR
// ═══════════════════════════════════════════════════════════════════════════

function determineConfidence(product: ProductInfo): "high" | "medium" | "low" {
  const n = product.nutrition;
  const presentCount = [
    n.calories,
    n.protein_g,
    n.carbs_g,
    n.fat_g,
    n.fiber_g,
    n.sugar_g,
    n.sodium_mg,
    n.saturated_fat_g,
  ].filter((v) => v != null).length;
  const hasIngredients = !!product.ingredients?.trim();

  // Chain menus are aggregated recipe data, not a lab-verified label.
  if (product.source === "chain_menu") {
    return hasIngredients && presentCount >= 4 ? "medium" : "low";
  }

  if (hasIngredients && presentCount >= 6) return "high";
  if (hasIngredients || presentCount >= 4) return "medium";
  return "low";
}

// ═══════════════════════════════════════════════════════════════════════════
//  7. USER-SPECIFIC ADJUSTMENTS
// ═══════════════════════════════════════════════════════════════════════════

/** One profile rule that changed a product's score, and by how much. */
export type UserAdjustment = {
  id: string;
  kind: "allergy" | "sensitivity" | "concern";
  /** What in the product triggered it, as the label says it (e.g. "Whey Protein Concentrate"). */
  matched: string;
  /** The user's answer it relates to (e.g. "lactose", "peanuts"). */
  answer: string;
  gut: number;
  bloat: number;
  digestion: number;
};

/** First ingredient-list fragment matching `re`, trimmed for display; falls back to the regex hit. */
function matchedLabel(ingredients: string | undefined, re: RegExp): string {
  const parts = (ingredients ?? "").split(/,|\(|\)|\[|\]/).map((p) => p.trim());
  const hit = parts.find((p) => re.test(p.toLowerCase()));
  if (hit) return hit.replace(/\.$/, "");
  return re.exec((ingredients ?? "").toLowerCase())?.[0] ?? "";
}

/**
 * Ingredient text for the FODMAP check, with oils and lecithin removed: soybean oil
 * and soy lecithin carry no FODMAPs ("vegetable oil (canola, soybean)" isn't soybeans).
 */
function fodmapText(ingredients: string | undefined): string {
  return (ingredients ?? "")
    .replace(/\b(?:vegetable|plant|palm|seed)?\s*oils?\s*[([][^)\]]*[)\]]/gi, " ")
    .replace(/\b(?:high[- ]oleic\s+)?soy(?:bean)?(?:\s+and\/or\s+\w+)?\s+(?:oil|lecithin)\b/gi, " ")
    .replace(/[([][^)\]]*\boil\b[^)\]]*[)\]]/gi, " ");
}

const FODMAP_RE =
  /chicory|inulin|\bfos\b|fructooligosaccharide|high fructose|\bfructose\b|agave|onion|garlic|sorbitol|mannitol|xylitol|maltitol|isomalt|apple juice concentrate|pear juice concentrate|\bhoney\b|lentil|chickpea|kidney bean|black bean|\bsoybean\b/;
const SWEETENER_RE =
  /sucralose|aspartame|acesulfame|saccharin|neotame|advantame|erythritol|xylitol|sorbitol|maltitol|mannitol|isomalt|allulose/;
const CAFFEINE_RE = /caffeine|coffee|espresso|guarana|yerba mate|green tea extract|matcha|kola nut/;

/**
 * The profile rules that apply to this product, in the order they're applied.
 * The scan page's "rescored for you" explanation reads this, so the reasons
 * shown are exactly the deductions made — never a separate guess.
 */
export function getUserAdjustments(product: ProductInfo, profile?: OnboardingProfile | null): UserAdjustment[] {
  if (!profile) return [];

  // `trigger` is the deprecated single-select field from the old flow;
  // `sensitivities` is the current multi-select. Fold both into one blob so
  // the keyword tests below work for profiles saved by either flow.
  const trigger = [profile.trigger, ...(profile.sensitivities ?? [])].filter(Boolean).join(" ").toLowerCase();
  const ing = ingredientsLower(product.ingredients);
  const name = product.name.toLowerCase();
  const out: UserAdjustment[] = [];
  const add = (a: Omit<UserAdjustment, "matched"> & { re: RegExp; fallback?: string; source?: string }) => {
    const { re, fallback, source, ...rest } = a;
    out.push({ ...rest, matched: matchedLabel(source ?? product.ingredients, re) || fallback || "" });
  };

  // Lactose intolerance
  if (/lactose|dairy/.test(trigger)) {
    // "creamy peanut butter" and "coconut milk" aren't dairy.
    const plantMilk = /\b(?:coconut|almond|oat|soy|rice|cashew|hemp|pea) (?:milk|cream)\b/g;
    const ingDairy = ing.replace(plantMilk, " ");
    const nameDairy = name.replace(plantMilk, " ");
    const isDairy =
      /milk|\bcream\b|cheese|lactose|whey|casein/.test(ingDairy) || /milk|\bcream\b|cheese|yogurt|kefir/.test(nameDairy);
    // Lactose-free products (Lactaid, lactase added) are made for exactly this answer.
    const lactoseFree = /lactose[- ]free|\blactase\b/.test(`${name} ${ing} ${(product.brand ?? "").toLowerCase()}`) || /lactaid/i.test(product.brand ?? "");
    if (isDairy && !lactoseFree) {
      add({
        id: "lactose",
        kind: "sensitivity",
        answer: "lactose",
        re: /(?<!coconut |almond |oat |soy |rice |cashew |hemp |pea )(?:milk|\bcream\b|cheese|lactose|whey|casein)/,
        fallback: product.name,
        gut: 10,
        bloat: 3,
        digestion: 2,
      });
    }
  }

  // Gluten / celiac
  if (/gluten|celiac|coeliac/.test(trigger)) {
    const hasGluten =
      /wheat|barley|rye|gluten|flour|bread|pasta|malt/.test(ing) || /bread|pasta|cereal|cracker/.test(name);
    if (hasGluten) {
      add({
        id: "gluten",
        kind: "sensitivity",
        answer: "gluten",
        re: /wheat|barley|rye|gluten|flour|malt/,
        fallback: product.name,
        gut: 20,
        bloat: 4,
        digestion: 4,
      });
    }
  }

  // Gums / emulsifiers sensitivity
  if (/\bgum|emulsif/.test(trigger)) {
    const gumsRe = /carrageenan|guar gum|xanthan|polysorbate|cellulose gum|locust bean/;
    if (gumsRe.test(ing)) {
      add({ id: "gums", kind: "sensitivity", answer: "gums", re: gumsRe, gut: 10, bloat: 2, digestion: 2 });
    }
  }

  // High-FODMAP ingredients (fermentable fibers, excess fructose, polyols)
  const fodmapIng = fodmapText(product.ingredients);
  if (/fodmap/.test(trigger) && FODMAP_RE.test(fodmapIng.toLowerCase())) {
    add({ id: "fodmap", kind: "sensitivity", answer: "fodmap", re: FODMAP_RE, source: fodmapIng, gut: 10, bloat: 3, digestion: 2 });
  }

  // Artificial sweeteners and sugar alcohols
  if (/sweetener/.test(trigger) && SWEETENER_RE.test(ing)) {
    add({
      id: "sweeteners",
      kind: "sensitivity",
      answer: "sweeteners",
      re: SWEETENER_RE,
      gut: 10,
      bloat: 2,
      digestion: 2,
    });
  }

  // Caffeine
  if (/caffeine/.test(trigger) && (CAFFEINE_RE.test(ing) || /coffee|espresso|energy drink/.test(name))) {
    add({
      id: "caffeine",
      kind: "sensitivity",
      answer: "caffeine",
      re: CAFFEINE_RE,
      fallback: product.name,
      gut: 8,
      bloat: 0,
      digestion: 1,
    });
  }

  // IBS
  if (/ibs|irritable bowel/.test(trigger)) {
    // Penalize gas-producing foods more
    const gasRe = /bean|legume|lentil|chickpea|broccoli|cauliflower|cabbage|onion|garlic/;
    if (gasRe.test(ing)) {
      add({ id: "ibs", kind: "concern", answer: "ibs", re: gasRe, gut: 8, bloat: 2, digestion: 0 });
    }
  }

  // Declared allergens (not just sensitivities) are a hard, severe hit — an
  // allergy reaction is categorically worse than a dietary preference.
  const allergyHit = (profile.allergies ?? []).find((id) => {
    const patterns = ALLERGEN_INGREDIENT_PATTERNS[id];
    return patterns && patterns.some((p) => p.test(ing) || p.test(name));
  });
  if (allergyHit) {
    add({
      id: `allergy-${allergyHit}`,
      kind: "allergy",
      answer: allergyHit,
      re: ALLERGEN_INGREDIENT_PATTERNS[allergyHit][0],
      fallback: product.name,
      gut: 25,
      bloat: 0,
      digestion: 0,
    });
  }

  return out;
}

function applyUserAdjustments(
  scores: { bloat: number; skin: number; energy: number; digestion: number; gut: number },
  product: ProductInfo,
  profile?: OnboardingProfile | null,
): typeof scores {
  if (!profile) return scores;

  // Gut stays in the same 1–100 range as the base score: a 0 reads as a broken scan.
  for (const a of getUserAdjustments(product, profile)) {
    scores.bloat = clamp(scores.bloat - a.bloat, 0, 10);
    scores.digestion = clamp(scores.digestion - a.digestion, 0, 10);
    scores.gut = clamp(scores.gut - a.gut, 1, 100);
  }

  // Inflammation concern → boost weight of skin/energy (depends on scores, not ingredients)
  const trigger = [profile.trigger, ...(profile.sensitivities ?? [])].filter(Boolean).join(" ").toLowerCase();
  if (/inflam/.test(trigger)) {
    if (scores.skin <= 4) scores.gut = clamp(scores.gut - 5, 1, 100);
    if (scores.energy <= 4) scores.gut = clamp(scores.gut - 3, 1, 100);
  }

  return scores;
}

/** Ingredient-text patterns for each allergy id collected in onboarding/allergies.tsx. */
const ALLERGEN_INGREDIENT_PATTERNS: Record<string, RegExp[]> = {
  // Plant "butters", "milks" and "creams" (cocoa butter, peanut butter, oat milk) aren't dairy.
  milk: [
    /\b(?:whey|casein|caseinates?|lactose|cheese|ghee|buttermilk|milkfat)\b|(?<!\b(?:cocoa|cacao|shea|peanut|almond|cashew|hazelnut|pecan|walnut|pistachio|macadamia|nut|seed|sunflower|sesame|pumpkin|soy|soya|oat|rice|hemp|pea|coconut|apple|mango|kokum|illipe)[ -])\b(?:milk|cream|butter)\b(?! of tartar| thistle)/,
  ],
  eggs: [/\begg(?!plant|less)|\balbumen\b|\bovalbumin\b/],
  peanuts: [/\bpeanut|\bgroundnut/],
  treenuts: [
    /\b(almond|cashew|walnut|pecan|pistachio|hazelnut|filbert|macadamia|brazil nut|pine nut|tree nut|praline|marzipan)/,
  ],
  wheat: [/\bwheat|\b(?:semolina|durum|spelt|farro|seitan|couscous|bulgur)\b/],
  soy: [/\bsoy|\b(?:tofu|edamame|tamari|miso)\b/],
  fish: [
    /\b(fish|anchov(?:y|ies)|cod|salmon|tuna|sardines?|mackerel|herring|tilapia|pollock|haddock|halibut|trout|catfish|swordfish)\b/,
  ],
  // "Oyster mushrooms" and "crab apples" aren't shellfish.
  shellfish: [
    /\b(shellfish|shrimps?|prawns?|crabs?(?! apple)|lobsters?|crayfish|crawfish|krill|clams?|mussels?|oysters?(?! mushroom)|scallops?|squid|calamari)\b/,
  ],
  sesame: [/\bsesame|\btahini\b/],
};

// ═══════════════════════════════════════════════════════════════════════════
//  MAIN: computeScores
// ═══════════════════════════════════════════════════════════════════════════

export function computeScoresWithBreakdown(
  product: ProductInfo,
  profile?: OnboardingProfile | null,
): ComputedScoresWithBreakdown {
  const sn = toServing(product);
  const cat = detectCategory(product);
  const sig = analyzeIngredients(product);
  const signals = computeHealthSignals(product);
  const confidence = determineConfidence(product);
  const subtype = cat === "ultra_processed" ? detectUltraProcessedSubtype(product) : null;
  const taxonomy = classifyProduct(product);
  const hasIngredients = !!product.ingredients?.trim();
  const ordered = splitOrdered(product.ingredients);

  const ctx: PillarContext = {
    product,
    sn,
    cat,
    sig,
    signals,
    subtype,
    taxonomy,
    risk: analyzeIngredientRisk(ordered),
    bevTier: detectBeverageQualityTier(product),
    cookieTier: detectCookieQualityTier(product),
    hasIngredients,
    pureOil: isPureOilProduct(product, signals.ingredientItems),
  };

  const bloat = scoreBloating(sn, cat, sig, product);
  const digestion = scoreDigestion(sn, cat, sig, product);
  const skin = scoreSkin(sn, cat, sig, product);
  const energy = scoreEnergy(sn, cat, sig, product);

  const breakdown = buildScoreBreakdown(ctx, bloat, digestion, skin, energy);
  let gut = computeGutsyScoreFromPillars(breakdown);

  // Final coherence pulls — soft, so ranking above/below thresholds survives.
  if (hasIngredients && signals.novaLevel >= 4) gut = softCap(gut, 58);

  if (ctx.bevTier === "diet_zero") gut = softFloor(gut, 46);
  else if (ctx.bevTier === "functional") gut = softFloor(gut, 58);
  else if (ctx.bevTier === "conventional_ssb") {
    const sugar = sn.sugar_g || product.nutrition?.sugar_g || 0;
    if (sugar >= 12 || sugar === 0) gut = softCap(gut, 30);
  }

  // Alcohol irritates the gut lining whatever the label's sugar or fiber says. Soft, so the
  // order inside the alcohol aisle (and its swaps) survives.
  if (isAlcoholicDrink(product)) gut = softCap(gut, 35);

  if (ctx.cookieTier === "better_for_you_cookie") gut = softFloor(gut, 53);
  else if (ctx.cookieTier === "conventional_cookie") gut = softCap(gut, 36);

  // Indulgent restaurant items (burgers, fried, pizza, shakes) can't ride
  // real-ingredient statements into "decent" territory.
  if (cat === "restaurant_meal" && RESTAURANT_INDULGENT_RE.test(product.name)) {
    gut = softCap(gut, 34);
  }

  // Low-confidence products get a stable identity-derived tie-break so
  // fallback scores don't wall up on one number in category lists.
  if (confidence === "low") gut += nameTieBreak(product);

  gut = clamp(Math.round(gut), 1, 100);

  const adjusted = applyUserAdjustments({ bloat, skin, energy, digestion, gut }, product, profile);

  return {
    bloat_score: adjusted.bloat,
    skin_score: adjusted.skin,
    energy_score: adjusted.energy,
    digestion_score: adjusted.digestion,
    gut_score: adjusted.gut,
    confidence,
    breakdown: {
      ingredientQuality: Math.round(breakdown.ingredientQuality),
      processingLevel: Math.round(breakdown.processingLevel),
      nutritionalProfile: Math.round(breakdown.nutritionalProfile),
      positiveSignals: Math.round(breakdown.positiveSignals),
      gutHint: Math.round(breakdown.gutHint),
    },
  };
}

export function computeScores(product: ProductInfo, profile?: OnboardingProfile | null): ComputedScores {
  const { breakdown: _b, ...scores } = computeScoresWithBreakdown(product, profile);
  return scores;
}

/** What moved each chip score, for the chip explanations (lib/chip-explanations.ts). */
export type ChipExplanationInput = {
  scores: Record<ChipArea, number>;
  reasons: Record<ChipArea, ChipReason[]>;
  /** Profile rules that lowered bloat/digestion for this user. */
  adjustments: UserAdjustment[];
  serving: { grams: number; sodium_mg: number; sugar_g: number; fiber_g: number; protein_g: number; fat_g: number; saturated_fat_g: number };
  /** Nutrients the product's data actually gives (a missing one reads as 0 in the scores). */
  known: Partial<Record<"sodium_mg" | "sugar_g" | "fiber_g" | "protein_g" | "fat_g" | "saturated_fat_g", boolean>>;
  /** Label names behind ingredient-based reasons, as printed (e.g. "Sucralose"). */
  matches: Partial<Record<string, string[]>>;
};

/** The keywords this product's label actually matches, title-cased, deduped ("Sucralose", "Red 40"). */
function labelMatches(product: ProductInfo, kws: string[], max = 3): string[] {
  const parts = splitOrdered(product.ingredients).map((p) => p.toLowerCase());
  const out: string[] = [];
  for (const k of kws) {
    if (!parts.some((p) => textHasKw(p, k))) continue;
    const nice = k.trim().replace(/(^|[\s-])([a-z])/g, (_m, a: string, c: string) => a + c.toUpperCase());
    // Skip a shorter keyword already covered by a longer one ("Yellow" after "Yellow 5").
    if (!out.some((o) => o.toLowerCase().includes(nice.toLowerCase()) || nice.toLowerCase().includes(o.toLowerCase()))) out.push(nice);
    if (out.length >= max) break;
  }
  return out;
}

export function explainChipScores(product: ProductInfo, profile?: OnboardingProfile | null): ChipExplanationInput {
  const sn = toServing(product);
  const cat = detectCategory(product);
  const sig = analyzeIngredients(product);
  const reasons: Record<ChipArea, ChipReason[]> = { bloat: [], digestion: [], skin: [], energy: [] };
  const note = (area: ChipArea) => (delta: number, code: string) => {
    if (delta !== 0) reasons[area].push({ delta, code });
  };
  const scores = computeScores(product, profile);
  scoreBloating(sn, cat, sig, product, note("bloat"));
  scoreDigestion(sn, cat, sig, product, note("digestion"));
  scoreSkin(sn, cat, sig, product, note("skin"));
  scoreEnergy(sn, cat, sig, product, note("energy"));
  return {
    scores: {
      bloat: scores.bloat_score,
      digestion: scores.digestion_score,
      skin: scores.skin_score,
      energy: scores.energy_score,
    },
    reasons,
    adjustments: getUserAdjustments(product, profile),
    known: Object.fromEntries(
      (["sodium_mg", "sugar_g", "fiber_g", "protein_g", "fat_g", "saturated_fat_g"] as const).map((k) => [
        k,
        typeof product.nutrition?.[k] === "number",
      ]),
    ),
    serving: {
      grams: Math.round(sn.servingG),
      sodium_mg: sn.sodium_mg,
      sugar_g: sn.sugar_g,
      fiber_g: sn.fiber_g,
      protein_g: sn.protein_g,
      fat_g: sn.fat_g,
      saturated_fat_g: sn.saturated_fat_g,
    },
    matches: {
      sweeteners: labelMatches(product, ARTIFICIAL_SWEETENERS),
      gut_irritants: labelMatches(product, GUT_IRRITANTS),
      fried_refined: labelMatches(product, FRIED_REFINED_SIGNALS),
      additives: labelMatches(product, PROCESSED_ADDITIVES),
      inflammatory: labelMatches(product, INFLAMMATORY_INGREDIENTS),
      artificial_colors: labelMatches(product, ARTIFICIAL_COLORS),
      prebiotic: labelMatches(product, PREBIOTIC_KEYWORDS),
      skin_positive: labelMatches(product, SKIN_POSITIVE_KEYWORDS),
    },
  };
}
