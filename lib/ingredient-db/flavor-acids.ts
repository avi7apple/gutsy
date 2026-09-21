/**
 * Flavor enhancers, acids/acidity regulators, phosphates, leavening and
 * anti-caking agents, beverage bases and stimulants.
 */

import type { IngredientDbEntry } from "@/lib/ingredient-db/types";

export const FLAVOR_ACID_ENTRIES: IngredientDbEntry[] = [
  // --- Flavor enhancers ---
  { pattern: /\bmsg\b|monosodium glutamate/, displayName: "MSG", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor", eNumbers: ["e621"],
    why: "Generally recognized as safe, but sensitive individuals report headaches, bloating, or flushing after larger doses." },
  { pattern: /disodium inosinate|disodium guanylate|disodium 5|ribonucleotide|\bi\+g\b/, displayName: "Flavor Enhancers (I+G)", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor", eNumbers: ["e627", "e631", "e635"],
    why: "Often used with MSG to intensify savory taste; harmless for most, but signals a heavily engineered flavor system rather than real ingredients." },
  { pattern: /autolyzed yeast(?: extract)?|yeast extract|hydrolyzed (?:vegetable|soy|corn|wheat|plant) protein|hydrolyzed protein|torula yeast/, displayName: "Hydrolyzed Protein / Yeast Extract", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor",
    why: "A hidden source of free glutamates (MSG-like effect) and a marker of ultra-processed formulation that can trigger reactions in sensitive people." },
  { pattern: /artificial flavou?r/, displayName: "Artificial Flavors", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor",
    why: "An umbrella term for dozens of synthetic compounds; signals a highly engineered, ultra-processed product with limited whole-food nutrition." },
  { pattern: /natural (?:and artificial )?flavou?r/, displayName: "Natural Flavors", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor",
    why: "A vague term that can hide dozens of proprietary compounds — usually fine, but an occasional contributor to sensitivity reactions." },
  { pattern: /ethyl vanillin/, displayName: "Ethyl Vanillin", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor",
    why: "Synthetic vanilla compound several times stronger than vanillin; a marker of cost-engineered confectionery." },
  { pattern: /\bvanillin\b/, displayName: "Vanillin", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor",
    why: "Synthetic or wood-derived vanilla flavor; safe, but signals formulated flavoring rather than real vanilla." },
  { pattern: /vanilla (?:extract|bean|flavor)?/, displayName: "Vanilla", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor",
    why: "Natural flavoring that is benign in small amounts." },

  // --- Phosphates ---
  { pattern: /phosphoric acid/, displayName: "Phosphoric Acid", impact: "negative", riskLevel: 3, tier: "supporting", category: "flavor", eNumbers: ["e338"],
    why: "Cola acidulant linked to dental erosion and, at high habitual intakes, to lower bone density and kidney strain." },
  { pattern: /sodium (?:acid )?pyrophosphate|tetrasodium pyrophosphate|pyrophosphate|sodium tripolyphosphate|tripolyphosphate|polyphosphate|sodium hexametaphosphate/, displayName: "Added Phosphates", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor", eNumbers: ["e450", "e451", "e452"],
    why: "Inorganic phosphate additives are absorbed far more readily than natural phosphorus, and high cumulative intake has been linked to cardiovascular and kidney strain." },
  { pattern: /sodium phosphate|disodium phosphate|trisodium phosphate|potassium phosphate|tripotassium phosphate|dipotassium phosphate|calcium phosphate|tricalcium phosphate|monocalcium phosphate|sodium aluminum phosphate/, displayName: "Phosphate Salts", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor", eNumbers: ["e339", "e340", "e341", "e541"],
    why: "Highly absorbable inorganic phosphorus used in processing; frequent intake from processed foods is linked to vascular and kidney strain." },

  // --- Acids & acidity regulators ---
  { pattern: /citric acid/, displayName: "Citric Acid", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e330"],
    why: "Acidity regulator common in sodas and packaged foods; safe in small amounts but contributes to dental erosion in frequent acidic drinks." },
  { pattern: /sodium citrate|potassium citrate|calcium citrate/, displayName: "Citrate Salts", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e331", "e332", "e333"],
    why: "Buffering salts that stabilize pH in beverages; generally safe but common in ultra-processed drinks with little whole-food nutrition." },
  { pattern: /malic acid/, displayName: "Malic Acid", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e296"],
    why: "Fruit-derived acidulant; benign, though it marks formulated sour flavoring." },
  { pattern: /fumaric acid/, displayName: "Fumaric Acid", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e297"],
    why: "Acidulant with a clean safety record; common in powdered drinks and candies." },
  { pattern: /tartaric acid|cream of tartar/, displayName: "Tartaric Acid", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e334"],
    why: "Grape-derived acidulant and leavening component; benign at food doses." },
  { pattern: /lactic acid(?! esters| bacteria)/, displayName: "Lactic Acid", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e270"],
    why: "Fermentation-derived acidulant with a clean safety record." },
  { pattern: /acetic acid/, displayName: "Acetic Acid", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e260"],
    why: "The acid in vinegar; benign and may modestly blunt blood-sugar spikes." },
  { pattern: /adipic acid/, displayName: "Adipic Acid", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor", eNumbers: ["e355"],
    why: "Synthetic acidulant in powdered drinks and gelatin desserts; a processed-formulation marker." },

  // --- Leavening, anti-caking, processing aids ---
  { pattern: /sodium bicarbonate|baking soda|bicarbonate of soda/, displayName: "Baking Soda", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e500"],
    why: "Standard leavening agent; benign, though it adds sodium to the total load." },
  { pattern: /baking powder|ammonium (?:bi)?carbonate|potassium carbonate|sodium carbonate/, displayName: "Leavening Agents", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e501", "e503"],
    why: "Standard leavening chemistry; benign at food doses." },
  { pattern: /calcium sulfate|gypsum/, displayName: "Calcium Sulfate", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e516"],
    why: "Dough conditioner and calcium source; benign mineral salt." },
  { pattern: /ammonium sulfate|ammonium chloride/, displayName: "Ammonium Salts", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor", eNumbers: ["e517", "e510"],
    why: "Yeast nutrient and dough conditioner; safe at food doses but a marker of industrial baking." },
  { pattern: /silicon dioxide|silica|calcium silicate|sodium (?:alumino)?silicate|\btalc\b/, displayName: "Anti-Caking Agents", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor", eNumbers: ["e551", "e552", "e553b", "e554"],
    why: "Flow agents in powders; aluminum-containing versions face accumulating-exposure concerns, and all mark powdered processing." },
  { pattern: /\balum\b|aluminum sulfate/, displayName: "Alum", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor", eNumbers: ["e523"],
    why: "Firming agent in pickles; aluminum exposure from multiple food sources is worth minimizing." },
  { pattern: /calcium chloride/, displayName: "Calcium Chloride", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e509"],
    why: "Firming agent and mineral salt with a clean safety record." },
  { pattern: /magnesium chloride|magnesium sulfate|\bnigari\b/, displayName: "Magnesium Salts", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e511"],
    why: "Coagulants and mineral salts (e.g. for tofu); benign at food doses." },
  { pattern: /potassium chloride|salt substitute/, displayName: "Potassium Chloride", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e508"],
    why: "Sodium-reduction salt that adds useful potassium; benign for most, though large amounts taste metallic." },
  { pattern: /propylene glycol(?! alginate| esters| mono)/, displayName: "Propylene Glycol", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor", eNumbers: ["e1520"],
    why: "Synthetic humectant and flavor carrier; safe at food doses per regulators, but a firm marker of industrial formulation." },
  { pattern: /\benzymes?\b(?! modified)/, displayName: "Enzymes", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor",
    why: "Processing aids (e.g. amylase, protease) that are largely inactivated in the final food; low risk." },
  { pattern: /\bmalted barley flour\b|malted barley/, displayName: "Malted Barley", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor",
    why: "Sprouted-grain flour that feeds yeast and adds flavor; contains gluten." },
  { pattern: /spice extractives?|oleoresin (?:of )?(?:paprika|capsicum|turmeric|black pepper)?/, displayName: "Spice Extractives", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor",
    why: "Concentrated spice compounds; benign, though less nutritious than whole spices." },

  // --- Stimulants & energy-drink compounds ---
  { pattern: /\btaurine\b/, displayName: "Taurine", impact: "moderate", riskLevel: 2, tier: "supporting", category: "flavor",
    why: "Amino acid common in energy drinks; generally safe in typical doses but marks a stimulant-heavy, ultra-processed beverage rather than whole-food nutrition." },
  { pattern: /glucuronolactone/, displayName: "Glucuronolactone", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor",
    why: "Metabolic intermediate added to some energy drinks; limited evidence of benefit and it signals an engineered stimulant formula." },
  { pattern: /(?:l-)?carnitine|levocarnitine/, displayName: "L-Carnitine", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor",
    why: "Added to some energy drinks for marketing claims; evidence for performance benefit is weak and it marks a highly processed beverage." },
  { pattern: /panax ginseng|ginseng extract|\bginseng\b/, displayName: "Ginseng Extract", impact: "moderate", riskLevel: 2, tier: "micro", category: "flavor",
    why: "Herbal extract used in energy drinks; can interact with caffeine and medications and mainly signals a stimulant product." },
  { pattern: /inositol|myo-inositol/, displayName: "Inositol", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor",
    why: "Sugar-like carb added to some energy drinks; generally safe but offers little nutritional value beyond marketing." },
  { pattern: /\bcaffeine\b|guarana|mate extract/, displayName: "Caffeine", impact: "moderate", riskLevel: 2, tier: "supporting", category: "flavor",
    why: "Provides an energy boost but can accelerate heart rate, worsen reflux, and disrupt sleep when consumed late or in excess." },

  // --- Beverage bases (must precede inert water) ---
  { pattern: /carbonated water|sparkling water|soda water|carbonated spring water|club soda|seltzer/, displayName: "Carbonated Water", impact: "moderate", riskLevel: 1, tier: "main", category: "flavor",
    why: "Harmless hydration base, but carbonation can aggravate reflux and bloating when paired with sugar, acids, and caffeine in sodas and energy drinks." },
  { pattern: /carbon dioxide|\bco2\b/, displayName: "Carbon Dioxide", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor", eNumbers: ["e290"],
    why: "Creates carbonation; safe in typical amounts but can aggravate bloating and reflux in sensitive digestion." },

  // --- Salt ---
  { pattern: /\bsalt\b(?! substitute)|\bsea salt\b|sodium chloride|himalayan salt|kosher salt/, displayName: "Salt", impact: "moderate", riskLevel: 2, tier: "supporting", category: "flavor",
    why: "Essential in small amounts, but processed foods often stack excess sodium that can raise blood pressure risk and drive water retention." },

  // --- Refined flours (kept here with other formulation bases) ---
  { pattern: /enriched (?:wheat |bleached )?flour|bleached (?:wheat )?flour|white flour|enriched flour/, displayName: "Refined Flour", impact: "negative", riskLevel: 3, tier: "main", category: "other",
    why: "Stripped of fiber and nutrients, refined flour spikes blood sugar and offers little for sustained energy or metabolic health." },
  { pattern: /\bdistilled vinegar\b|white vinegar/, displayName: "Distilled Vinegar", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor",
    why: "Standard acidulant and preservative; benign at food doses." },
];
