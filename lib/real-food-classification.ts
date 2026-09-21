import { isKnownAdditiveName } from "@/lib/scan-result/additive-detection";

export type RealFoodTier = "whole" | "simple" | "refined" | "ultra";

export type ClassifiedIngredient = {
  name: string;
  tier: RealFoodTier;
  /** Position-weighted contribution toward the real-food ratio (0–1 scale per slot). */
  weightedScore: number;
};

const TIER_WEIGHT: Record<RealFoodTier, number> = {
  whole: 1,
  simple: 0.72,
  refined: 0.28,
  ultra: 0,
};

const ULTRA_PATTERNS: RegExp[] = [
  /\bartificial\b/i,
  /\bpartially hydrogenated\b/i,
  /\bmodified\s+(?:corn\s+|food\s+|wheat\s+|potato\s+|tapioca\s+)?starch\b/i,
  /\bhigh[\s-]fructose\b/i,
  /\bmaltodextrin\b/i,
  /\bhydrolyz(?:ed|ed)\b/i,
  /\bautolyzed\b/i,
  /\bpolysorbate\b/i,
  /\bcarrageenan\b/i,
  /\bfd&c\b/i,
  /\bmonosodium glutamate\b|\bmsg\b/i,
  /\bpropylene glycol\b/i,
  /\bsodium nitrite\b|\bsodium nitrate\b/i,
  /\btbhq\b|\bbht\b|\bbha\b/i,
  /\binteresterified\b/i,
  /\brebaudioside\b/i,
  /\bsucralose\b|\baspartame\b|\bsaccharin\b/i,
  /\bacesulfame\b/i,
  /\bdisodium inosinate\b|\bdisodium guanylate\b/i,
];

const REFINED_PATTERNS: RegExp[] = [
  /\b(?:enriched|bleached|refined)\b.*\b(?:flour|wheat)\b/i,
  /\b(?:wheat|rice|corn|potato|tapioca)\s+flour\b/i,
  /\b(?:vegetable|soybean|canola|rapeseed|corn|sunflower|safflower|cottonseed|grapeseed|palm(?:\s+kernel)?)\s+oil\b/i,
  /\b(?:corn syrup|glucose syrup|rice syrup|barley malt syrup|invert sugar)\b/i,
  /\b(?:cane sugar|brown sugar|raw sugar|turbinado|sucrose|dextrose|glucose|fructose|maltose|lactose)\b/i,
  /\b(?:whey|casein|milk protein|soy protein|pea protein)\b/i,
  /\b(?:protein|whey)\s+(?:isolate|concentrate)\b/i,
  /\b(?:corn|potato|tapioca|rice)\s+starch\b/i,
  /\bnatural flavou?rs?\b/i,
  /\blecithin\b/i,
  /\bcitric acid\b/i,
  /\b(?:xanthan|guar|locust bean|gellan|acacia)\s+gum\b/i,
  /\b(?:cheddar|romano|parmesan|mozzarella)\s+cheese\b/i,
  /\b(?:cheese|milk|cream)\s+powder\b/i,
  /\b(?:skim|nonfat|dry)\s+milk\b/i,
  /\b(?:onion|garlic|tomato)\s+powder\b/i,
  /\b(?:spice|spices)\b/i,
  /\b(?:malt|barley malt)\s+extract\b/i,
  /\b(?:caramel color|caramel colour)\b/i,
  /\b(?:annatto|paprika)\s+extract\b/i,
  /\b(?:sodium|potassium|calcium)\s+(?:phosphate|tripolyphosphate|pyrophosphate)\b/i,
  /\b(?:calcium|sodium|potassium)\s+(?:propionate|benzoate|sorbate|lactate|stearoyl)\b/i,
  /\b(?:corn|rice)\s+syrup\b/i,
  /\b(?:sugar|sweetener)s?\b/i,
  /\b(?:flour|starch)\b/i,
  /\b(?:extract|concentrate|isolate)\b/i,
  /\b(?:emulsif|stabiliz|thickener|preserv)\w*\b/i,
];

const SIMPLE_PATTERNS: RegExp[] = [
  /^(?:sea salt|kosher salt|himalayan salt|salt)$/i,
  /\b(?:sea|kosher|table)\s+salt\b/i,
  /^water$/i,
  /\b(?:honey|maple syrup|molasses)\b/i,
  /\b(?:extra virgin )?olive oil\b/i,
  /\b(?:avocado|coconut|flaxseed|walnut|sesame)\s+oil\b/i,
  /\b(?:butter|ghee|cream|whole milk|buttermilk)\b/i,
  /\b(?:apple cider |white |balsamic |red wine )?vinegar\b/i,
  /\b(?:baking soda|baking powder)\b/i,
  /\b(?:yeast|starter culture|live active cultures?|cultured)\b/i,
  /\b(?:lactobacillus|bifidobacterium|streptococcus thermophilus)\b/i,
  /\b(?:vanilla extract|pure vanilla)\b/i,
  /\b(?:unsweetened )?cocoa(?: powder)?\b/i,
  /\b(?:egg|eggs|egg white|egg yolk)\b/i,
  /\bvitamin\s+[a-z]\d*\b/i,
  /\b(?:black pepper|white pepper|cumin|oregano|basil|thyme|rosemary|parsley|cilantro|ginger|turmeric|paprika|cinnamon|nutmeg)\b/i,
  /\b(?:green onion|scallion|shallot|celery|carrot|celery seed)\b/i,
];

const WHOLE_PATTERNS: RegExp[] = [
  /\b(?:chicken|beef|pork|turkey|lamb|bison|salmon|tuna|cod|shrimp|fish|tofu|tempeh)\b/i,
  /\b(?:tomato(?:es)?|strawberr(?:y|ies)|blueberr(?:y|ies)|raspberr(?:y|ies)|apple|banana|orange|lemon|lime|mango|peach|pear|grape|avocado|spinach|kale|lettuce|cabbage|broccoli|cauliflower|carrot|celery|zucchini|squash|pepper|mushroom|potato|sweet potato|onion|garlic|ginger)\b/i,
  /\b(?:oat|oats|rolled oats|steel cut oats|quinoa|brown rice|wild rice|barley|buckwheat|millet)\b/i,
  /\b(?:lentils?|chickpeas?|black beans?|kidney beans?|pinto beans?|navy beans?|white beans?|edamame)\b/i,
  /\b(?:almonds?|walnuts?|pecans?|cashews?|peanuts?|hazelnuts?|pistachios?|sunflower seeds?|pumpkin seeds?|chia seeds?|flax seeds?|sesame seeds?)\b/i,
  /\b(?:corn|maize)\b(?! syrup| starch| flour| oil)/i,
  /\b(?:napa cabbage|kimchi|sauerkraut|pickles?)\b/i,
  /\b(?:pasteurized lowfat milk|pasteurized cultured)\b/i,
  /\borganic\s+[a-z][a-z\s-]{2,30}$/i,
];

function normalizeIngredient(item: string): string {
  return item
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

export function classifyIngredientTier(item: string): RealFoodTier {
  const normalized = normalizeIngredient(item);
  if (!normalized || normalized.length <= 2) return "ultra";

  if (isKnownAdditiveName(normalized) || matchesAny(normalized, ULTRA_PATTERNS)) {
    return "ultra";
  }
  if (matchesAny(normalized, REFINED_PATTERNS)) {
    return "refined";
  }
  if (matchesAny(normalized, SIMPLE_PATTERNS)) {
    return "simple";
  }
  if (matchesAny(normalized, WHOLE_PATTERNS)) {
    return "whole";
  }

  const wordCount = normalized.split(/\s+/).length;
  if (wordCount >= 4) return "refined";
  if (wordCount >= 2 && /(?:oil|syrup|powder|flavor|colour|color|acid|gum|starch|protein)/i.test(normalized)) {
    return "refined";
  }

  return wordCount === 1 && normalized.length <= 14 ? "whole" : "simple";
}

function positionMultiplier(index: number): number {
  if (index === 0) return 1.5;
  if (index < 3) return 1.3;
  if (index < 6) return 1.1;
  return 1;
}

export function classifyRealFoodIngredients(items: string[]): {
  classified: ClassifiedIngredient[];
  natural: string[];
  processed: string[];
} {
  const classified: ClassifiedIngredient[] = [];
  const natural: string[] = [];
  const processed: string[] = [];

  for (let i = 0; i < items.length; i++) {
    const name = items[i]?.trim();
    if (!name) continue;

    const tier = classifyIngredientTier(name);
    const weightedScore = TIER_WEIGHT[tier] * positionMultiplier(i);
    classified.push({ name, tier, weightedScore });

    if (tier === "whole" || tier === "simple") {
      natural.push(name);
    } else {
      processed.push(name);
    }
  }

  return { classified, natural, processed };
}

export function estimateRealFoodRatio(
  items: string[],
  options?: { additiveCount?: number; sugarAliasCount?: number },
): number {
  if (items.length === 0) return 50;

  const { classified } = classifyRealFoodIngredients(items);

  let weightedSum = 0;
  let maxWeight = 0;
  for (let i = 0; i < classified.length; i++) {
    const pos = positionMultiplier(i);
    weightedSum += classified[i].weightedScore;
    maxWeight += TIER_WEIGHT.whole * pos;
  }

  let ratio = maxWeight > 0 ? (weightedSum / maxWeight) * 100 : 50;

  const additiveCount = options?.additiveCount ?? 0;
  const sugarAliasCount = options?.sugarAliasCount ?? 0;
  ratio -= Math.min(12, additiveCount * 1.5);
  ratio -= Math.min(8, Math.max(0, sugarAliasCount - 1) * 2);

  const ultraShare =
    classified.filter((c) => c.tier === "ultra").length / Math.max(classified.length, 1);
  if (ultraShare >= 0.35) ratio -= 8;
  else if (ultraShare >= 0.2) ratio -= 4;

  return Math.max(5, Math.min(100, Math.round(ratio)));
}
