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
    whatItIs = `${name} is a food ingredient produced or refined for use in packaged products, where it contributes to flavor, texture, or shelf stability.`;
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
