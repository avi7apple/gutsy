/** Dairy, animal, and processed plant proteins (context-dependent moderates). */

import type { IngredientDbEntry } from "@/lib/ingredient-db/types";

export const PROTEIN_DAIRY_ENTRIES: IngredientDbEntry[] = [
  // --- Dairy proteins & derivatives ---
  { pattern: /whey protein (?:isolate|concentrate|blend)|milk protein (?:isolate|concentrate)|calcium caseinate|sodium caseinate|micellar casein|\bcasein\b|\bwhey\b/, displayName: "Dairy Protein", impact: "moderate", riskLevel: 2, tier: "main", category: "protein",
    why: "High-quality protein source, but dairy proteins commonly trigger inflammatory breakouts and digestive discomfort in people with lactose or dairy sensitivity." },
  { pattern: /nonfat (?:dry )?milk|skim milk|milk powder|milk solids|dried milk|condensed milk|evaporated milk/, displayName: "Processed Milk", impact: "moderate", riskLevel: 2, tier: "supporting", category: "protein",
    why: "Concentrated dairy that adds lactose and milk proteins; can trigger digestive or skin reactions in dairy-sensitive people." },
  { pattern: /\bmilk\b(?! chocolate| allergen| thistle)/, displayName: "Milk", impact: "moderate", riskLevel: 2, tier: "supporting", category: "protein",
    why: "Conventional dairy is a common trigger for digestive upset and acne flare-ups in the significant share of adults with lactose sensitivity." },
  { pattern: /\bcream\b(?! of tartar| cheese)/, displayName: "Cream", impact: "moderate", riskLevel: 2, tier: "supporting", category: "protein",
    why: "Dairy fat concentrate; adds saturated fat and can bother dairy-sensitive digestion." },
  { pattern: /cream cheese|cheese cultures|\bcheese\b|parmesan|cheddar|mozzarella|romano|monterey jack|swiss cheese|provolone|asiago|feta/, displayName: "Cheese", impact: "moderate", riskLevel: 2, tier: "supporting", category: "protein",
    why: "Provides protein and calcium but stacks saturated fat and sodium, and dairy-sensitive people may react to it." },
  { pattern: /buttermilk/, displayName: "Buttermilk", impact: "moderate", riskLevel: 2, tier: "supporting", category: "protein",
    why: "Cultured dairy used for flavor and texture; contains lactose and milk proteins that bother sensitive individuals." },
  { pattern: /\blactose\b/, displayName: "Lactose", impact: "moderate", riskLevel: 2, tier: "micro", category: "protein",
    why: "Milk sugar that a majority of adults worldwide digest poorly, causing gas, bloating, and cramps in the lactose-intolerant." },
  { pattern: /egg (?:white|yolk)s? powder|dried egg|egg powder/, displayName: "Dried Egg", impact: "moderate", riskLevel: 1, tier: "micro", category: "protein",
    why: "Processed egg used for binding; solid protein but an allergen for some." },

  // --- Processed plant & collagen proteins ---
  { pattern: /soy protein (?:isolate|concentrate)|textured (?:vegetable|soy) protein|\btvp\b/, displayName: "Soy Protein Isolate", impact: "moderate", riskLevel: 2, tier: "main", category: "protein",
    why: "Highly processed plant protein; nutritionally solid, but heavy solvent processing and residual phytates can cause digestive discomfort in sensitive eaters." },
  { pattern: /\bsoy\b|\bsoya\b/, displayName: "Soy", impact: "moderate", riskLevel: 2, tier: "supporting", category: "protein",
    why: "A common allergen; soy ingredients can trigger digestive or skin reactions in sensitive individuals and often signal processed formulation." },
  { pattern: /vital wheat gluten|wheat gluten|\bseitan\b/, displayName: "Wheat Gluten", impact: "moderate", riskLevel: 2, tier: "supporting", category: "protein",
    why: "Concentrated gluten protein — high protein but a direct trigger for celiac and gluten-sensitive individuals." },
  { pattern: /hydrolyzed collagen|collagen peptides|\bgelatin\b|\bgelatine\b/, displayName: "Collagen / Gelatin", impact: "moderate", riskLevel: 1, tier: "supporting", category: "protein",
    why: "Animal-derived protein for texture or supplementation; well tolerated but incomplete in amino-acid profile." },

  // --- Gluten & wheat ---
  { pattern: /\bwheat\b|\bgluten\b|semolina|\bdurum\b|\bspelt\b|barley malt|\brye\b/, displayName: "Wheat / Gluten", impact: "moderate", riskLevel: 2, tier: "supporting", category: "protein",
    why: "Fine for most, but a well-known trigger for digestive distress and inflammatory skin reactions in those with sensitivity, IBS, or celiac disease." },

  // --- Processed meats (before whole-food meats) ---
  { pattern: /mechanically separated (?:chicken|turkey|meat)|meat by-?product/, displayName: "Mechanically Separated Meat", impact: "negative", riskLevel: 3, tier: "main", category: "protein",
    why: "Paste-like meat slurry recovered from carcasses under pressure; a hallmark of the lowest-cost processed meat products." },
  { pattern: /\bbacon\b|pepperoni|salami|\bham\b(?!burger)|prosciutto|chorizo|hot dog|frankfurter|bologna|pastrami|corned beef|beef jerky|cured (?:pork|beef|meat)/, displayName: "Processed Meat", impact: "negative", riskLevel: 3, tier: "main", category: "protein",
    why: "Processed meats are classified by WHO as Group 1 carcinogens for colorectal cancer, driven by curing compounds and high sodium." },
];
