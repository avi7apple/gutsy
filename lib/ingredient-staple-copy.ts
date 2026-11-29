/**
 * Staple ingredient overviews and honest benefit bullets when LLM output is thin.
 */

type StapleEntry = {
  patterns: RegExp[];
  whatItIs: string;
  positives: string[];
};

const STAPLES: StapleEntry[] = [
  {
    patterns: [/\bsugar\b|\bsucrose\b|\bglucose\b|\bfructose\b|\bdextrose\b|\bsyrup\b/i],
    whatItIs:
      "Sucrose and similar sweeteners are carbohydrates refined from sugar cane, sugar beets, or starch hydrolysis. Crystallization or concentration produces the granules or syrups used in food. In seasoned products they add sweetness and help balance salt, spice, and umami.",
    positives: [
      "Provides fast-acting carbohydrate energy in small portions.",
      "Improves palatability and flavor balance in savory seasoning blends.",
      "Long history of safe use in food when consumed within typical dietary amounts.",
    ],
  },
  {
    patterns: [/\bwheat flour\b|\bhvetemel\b|\bplain flour\b|\ball[- ]purpose flour\b/i],
    whatItIs:
      "Wheat flour is produced by milling wheat kernels and sifting out bran and germ to yield mostly endosperm starch and protein. Bleaching or enrichment may follow. In noodles and baked goods it forms gluten networks that give structure and chew.",
    positives: [
      "Supplies starch for energy and some plant protein including gluten.",
      "Creates the elastic texture expected in wheat noodles and breads.",
      "Often enriched with B vitamins and iron in many countries.",
    ],
  },
  {
    patterns: [/\bpalm oil\b|\bpalmeolje\b/i],
    whatItIs:
      "Palm oil is pressed from the fruit of oil palm trees, then refined, bleached, and deodorized for food use. It is semi-solid at room temperature due to its fat composition. Processed foods use it for texture, shelf stability, and frying performance.",
    positives: [
      "Stable semi-solid fat that resists rancidity in packaged foods.",
      "Contains some vitamin E tocotrienols from the palm fruit.",
      "Efficient crop yield per hectare compared with many other oil sources.",
    ],
  },
  {
    patterns: [/\bsalt\b|\bsodium chloride\b/i],
    whatItIs:
      "Table salt is mined from rock deposits or evaporated from seawater, then purified and milled. In instant noodles and seasonings it dissolves quickly to enhance flavor and preserve the product by reducing water activity.",
    positives: [
      "Essential electrolyte needed for nerve and muscle function in tiny amounts.",
      "Amplifies overall flavor perception in low-moisture seasoning blends.",
      "Helps control microbial growth and extend shelf life in dry foods.",
    ],
  },
  {
    patterns: [/\bsoy\b|\bsoya\b|soy sauce|soybean/i],
    whatItIs:
      "Soy ingredients come from soybeans that are cleaned, cracked, and processed by soaking, grinding, fermentation, or oil extraction. Soy sauce and soy flour add umami, color, and protein to Asian-style seasonings and noodles.",
    positives: [
      "Fermented soy contributes umami amino acids that deepen savory flavor.",
      "Soy protein can add structure and nutrition in noodle formulations.",
      "Traditional use across East Asian cuisines for centuries.",
    ],
  },
  {
    patterns: [/lecithin|e322/i],
    whatItIs:
      "Lecithin is a phospholipid mixture extracted from soybeans, sunflower seeds, or egg yolks using solvents or mechanical pressing. Food manufacturers add it as a natural emulsifier so oil and water-based ingredients mix smoothly.",
    positives: [
      "Effective natural emulsifier with decades of food use and GRAS status.",
      "Contains phosphatidylcholine, a component studied for cell membrane health.",
      "Often used in small amounts with low direct toxicity in typical foods.",
    ],
  },
  {
    patterns: [/msg|monosodium glutamate|e621/i],
    whatItIs:
      "Monosodium glutamate is produced by fermenting starches or molasses with bacteria that yield glutamic acid, which is then neutralized with sodium. The fine crystals dissolve in seasoning packets to intensify savory umami taste.",
    positives: [
      "Potent umami enhancer that lets products use less total sodium for similar flavor impact.",
      "Glutamate occurs naturally in tomatoes, cheese, and fermented foods.",
      "Recognized as safe by major food authorities when used at typical levels.",
    ],
  },
  {
    patterns: [/noodle|wheat noodle|ramen/i],
    whatItIs:
      "Instant noodle blocks are made from wheat flour dough that is mixed, rolled, steamed, and either fried in oil or hot-air dried before packaging. The dry cake rehydrates quickly when hot water is added.",
    positives: [
      "Convenient shelf-stable staple that cooks in minutes with hot water.",
      "Delivers concentrated carbohydrates for quick satiety.",
      "Steaming and drying preserve a chewy texture after rehydration.",
    ],
  },
];

function matchStaple(name: string): StapleEntry | null {
  const lower = name.toLowerCase();
  for (const entry of STAPLES) {
    if (entry.patterns.some((p) => p.test(lower))) return entry;
  }
  return null;
}

export function getStapleWhatItIs(name: string): string | undefined {
  return matchStaple(name)?.whatItIs;
}

export function getStaplePositives(name: string): string[] {
  return matchStaple(name)?.positives ?? [];
}

/** Honest benefits any flagged ingredient may cite when nothing else is available. */
export function getGenericHonestPositives(level: string): string[] {
  if (level === "ben" || level === "neutral") {
    return ["Generally recognized as a normal part of a varied diet in typical portions."];
  }
  return [
    "Used at regulated levels approved for food in many countries.",
    "Serves a specific functional role in how this product is formulated and preserved.",
  ];
}

/**
 * "What it is" for an ingredient with no library, staple or additive text, from
 * the kind of ingredient its name says it is. Only describes the group — no
 * health claims, nothing specific we can't know. The shared AI fallback replaces
 * it once that ingredient's card has been written.
 */
const CATEGORY_COPY: { test: RegExp; text: (n: string) => string }[] = [
  { test: /\b(probiotics?|cultures?|lactobacill\w*|bifidobacter\w*|streptococcus|bacillus|lactis|acidophilus)\b/i,
    text: (n) => `${n} refers to live bacterial cultures added to foods. Cultures are grown under controlled conditions and added to ferment foods such as yogurt and kefir or as a supplement ingredient.` },
  { test: /\b(enzymes?|invertase|amylase|lipase|protease|lactase|rennet|papain|bromelain|transglutaminase|pectinase|cellulase)\b/i,
    text: (n) => `${n} is an enzyme, a protein that speeds up a specific change in food, such as breaking down starch, sugar or protein. Food enzymes are made by fermentation or taken from plants or animals and are used in small amounts during processing.` },
  { test: /\b(preserv\w*|antioxidants?|sorbate|benzoate|nitrite|nitrate|propionate)\b/i,
    text: (n) => `${n} is a preservative, added in small amounts to slow spoilage from microbes or oxidation so a product keeps its quality longer.` },
  { test: /\b(emulsif\w*|lecithin|mono|diglycerides?|polysorbate)\b/i,
    text: (n) => `${n} is an emulsifier, an ingredient that helps oil and water stay mixed. Emulsifiers are made from fats, oils or plant sources and are used in small amounts for a smooth, even texture.` },
  { test: /\b(vitamins?|niacin|riboflavin|thiamin\w*|folic|folate|biotin|tocopherol\w*|ascorb\w*)\b/i,
    text: (n) => `${n} is a vitamin or vitamin form, made by synthesis or fermentation or taken from foods. It is added to fortify foods, replace nutrients lost in processing or protect flavor.` },
  { test: /\b(peanut|almond|cashew|hazelnut|pistachio|nut|seed|sunflower|pumpkin seed|sesame) butters?\b/i,
    text: (n) => `${n} is a spread made by grinding roasted nuts or seeds into a paste, sometimes with added salt, sugar or oil. In packaged foods it adds richness, flavor and protein; some nuts and seeds are major allergens.` },
  { test: /\b(coconut|almond|oat|soy|rice|cashew|pea|hemp) (milk|cream|beverage|drink)\b/i,
    text: (n) => `${n} is a plant-based milk made by blending nuts, grains, legumes or coconut with water and straining it. In packaged foods it gives creaminess and body in place of dairy milk.` },
  { test: /\b(juice|concentrate|nectar|puree)\b/i,
    text: (n) => `${n} is liquid pressed or extracted from fruits or vegetables, sometimes concentrated by removing water. In packaged foods it adds flavor, sweetness and color, and its sugars count toward the product's total sugar.` },
  { test: /\b(oil|fat|shortening|butter|lard|tallow)\b/i,
    text: (n) => `${n} is a fat taken from plant seeds, fruits or animal sources and usually refined for food use. In packaged foods fats carry flavor, give a tender or crisp texture and are used for frying and baking.` },
  { test: /\b(flour|meal|semolina|starch)\b/i,
    text: (n) => `${n} is made by milling grains, legumes, roots or seeds into a fine powder, sometimes refining out the starch. In packaged foods it gives structure and body to baked goods, batters and sauces.` },
  { test: /\b(fiber|fibre|inulin|bran|husk|psyllium|resistant dextrin|cellulose)\b/i,
    text: (n) => `${n} is a fiber ingredient: plant material the body doesn't fully digest, taken from grains, roots, fruits or seeds. In packaged foods it adds bulk and texture and raises the fiber on the label.` },
  { test: /\b(protein|isolate|whey|casein|caseinate|gluten|collagen|gelatin)\b/i,
    text: (n) => `${n} is a concentrated protein separated from foods such as milk, soy, peas, grains or animal tissue. In packaged foods it raises the protein content and helps with texture, binding or foaming.` },
  { test: /\b(gums?|carrageenan|agar|pectin|alginate|xanthan|guar|thicken\w*|stabiliz\w*)\b/i,
    text: (n) => `${n} is a thickener or stabilizer, usually a plant, seaweed or microbial carbohydrate. Used in small amounts, it thickens liquids, keeps ingredients from separating and gives a smooth texture.` },
  { test: /\b(extract|essence|oleoresin|flavou?rs?|flavou?ring|smoke)\b/i,
    text: (n) => `${n} is a flavoring made by extracting or concentrating the taste and aroma of a plant, spice or other food. It is used in small amounts to add or round out flavor.` },
  { test: /\b(colou?rs?|colou?ring|annatto|caramel color|carmine|anthocyanin|beta carotene|spirulina)\b/i,
    text: (n) => `${n} is used to add or keep color in foods. Colorings come from plants, minerals or synthesis and are added in small amounts so a product looks the way shoppers expect.` },
  { test: /\b(sweeten\w*|syrup|sugar|honey|molasses|allulose|stevia|monk fruit|erythritol|xylitol|sorbitol|maltitol|dextrose|fructose|glucose|sucrose|maltose|isomaltulose|tagatose)\b/i,
    text: (n) => `${n} is a sweetener, taken from plants or made by processing sugars or starches. In packaged foods it adds sweetness and can also affect browning, texture and moisture.` },
  { test: /\b(acids?|citrate|lactate|acetate|malate|tartrate)\b/i,
    text: (n) => `${n} is an acid or acid salt used to adjust tartness and acidity. In packaged foods acidity sharpens flavor, helps set gels and makes foods less friendly to spoilage microbes.` },
  { test: /\b(phosphates?|salts?|sodium|potassium|calcium|magnesium|chloride|carbonate|sulfate|minerals?)\b/i,
    text: (n) => `${n} is a mineral salt. Mineral salts are mined, refined or made from simple minerals and are used in foods for seasoning, leavening, texture, moisture control or to add minerals.` },
  { test: /\b(chicken|poultry|turkey|beef|pork|meat|ham|bacon|sausage|lamb|duck|fish|tuna|salmon|shrimp|anchov\w*)\b/i,
    text: (n) => `${n} is an animal food: meat, poultry or seafood. In packaged foods it is usually cooked, cured, ground or dried and provides protein, flavor and substance.` },
  { test: /\b(milk|cream|cheese|yogurt|yoghurt|dairy|lactose|buttermilk)\b/i,
    text: (n) => `${n} is a dairy ingredient made from milk, often pasteurized, cultured, concentrated or dried. In packaged foods it adds creaminess, flavor and protein, and it contains milk, a major allergen.` },
  { test: /\b(grains?|rice|oats?|wheat|barley|rye|corn|quinoa|millet|sorghum|buckwheat|amaranth|teff|spelt)\b/i,
    text: (n) => `${n} is a cereal grain or grain product, used whole, cracked, flaked or cooked. In packaged foods grains provide starch for energy along with body and texture.` },
  { test: /\b(berr(?:y|ies)|fruits?|apple|grape|cherr\w*|citrus|lemon|lime|orange|mango|banana|peach|pear|plum|raisin|date|fig|currant)\b/i,
    text: (n) => `${n} is a fruit ingredient, used fresh, dried, frozen, pureed or as pieces. In packaged foods fruit adds flavor, natural sweetness and color.` },
  { test: /\b(beans?|peas?|lentils?|chickpeas?|soy\w*|faba|legumes?|pulses?)\b/i,
    text: (n) => `${n} is a legume ingredient from beans, peas or lentils, used whole, cooked or milled. Legumes are a common plant source of protein and fiber in packaged foods.` },
  { test: /\b(nuts?|almonds?|cashews?|peanuts?|pecans?|walnuts?|hazelnuts?|pistachios?|seeds?|sesame|chia|flax\w*|sunflower|pumpkin)\b/i,
    text: (n) => `${n} is a nut or seed ingredient, used whole, chopped, roasted, as a butter or as a flour. In packaged foods it adds crunch, richness and flavor; some nuts and seeds are major allergens.` },
  { test: /\b(vegetables?|veggies?|onion|garlic|tomato\w*|pepper\w*|carrot|celery|spinach|kale|potato\w*|mushroom\w*|cabbage|broccoli|beet\w*|squash|herbs?|spices?|seasoning)\b/i,
    text: (n) => `${n} is a vegetable, herb or seasoning ingredient, used fresh, dried, powdered or cooked. In packaged foods it adds flavor, color and substance.` },
  { test: /\b(powder|dried|dehydrated|flakes?)\b/i,
    text: (n) => `${n} is a dried form of a food, made by removing water and often grinding it into a powder. Drying keeps a food shelf-stable and makes it easy to blend into mixes, seasonings and baked goods.` },
  { test: /\b(yeast|leaven\w*|baking soda|sourdough)\b/i,
    text: (n) => `${n} is a leavening ingredient that makes doughs and batters rise, either by fermentation or by releasing gas when heated or mixed. It also adds flavor to bread and baked goods.` },
];

export function getCategoryWhatItIs(name: string): string {
  const hit = CATEGORY_COPY.find((c) => c.test.test(name));
  if (hit) return hit.text(name);
  return `${name} is listed as an ingredient on this label. Gutsy doesn't have a detailed description for it yet; its rating comes from Gutsy's ingredient rules.`;
}

export function isThinWhatItIs(text?: string): boolean {
  const t = text?.trim() ?? "";
  return (
    t.length < 80 ||
    /is used in processed foods\.?$/i.test(t) ||
    /^component of /i.test(t) ||
    /^[A-Za-z][\w\s-]{0,40} is a food ingredient produced or refined/i.test(t)
  );
}

/** Fill thin LLM fields with staple copy so detail screens always have substance. */
export function enrichIngredientCopy(
  name: string,
  level: string,
  copy: { whatItIs?: string; positives?: string[]; concerns?: string[] },
): { whatItIs: string; positives: string[]; concerns: string[] } {
  let whatItIs = copy.whatItIs?.trim() ?? "";
  if (isThinWhatItIs(whatItIs)) {
    whatItIs = getStapleWhatItIs(name) ?? whatItIs;
  }
  if (isThinWhatItIs(whatItIs)) {
    whatItIs = getCategoryWhatItIs(name);
  }

  let positives = [...(copy.positives ?? [])].map((p) => p.trim()).filter(Boolean);
  if (positives.length < 2) {
    const staple = getStaplePositives(name);
    for (const p of staple) {
      if (positives.length >= 3) break;
      if (!positives.some((x) => x.toLowerCase() === p.toLowerCase())) positives.push(p);
    }
  }
  if (positives.length < 2) {
    for (const p of getGenericHonestPositives(level)) {
      if (positives.length >= 3) break;
      if (!positives.some((x) => x.toLowerCase() === p.toLowerCase())) positives.push(p);
    }
  }

  const concerns = [...(copy.concerns ?? [])].map((c) => c.trim()).filter(Boolean);

  return { whatItIs, positives: positives.slice(0, 4), concerns: concerns.slice(0, 4) };
}
