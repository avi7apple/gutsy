/** Preservatives and antioxidant additives (E200-297, E310-321, E385). */

import type { IngredientDbEntry } from "@/lib/ingredient-db/types";

export const PRESERVATIVE_ENTRIES: IngredientDbEntry[] = [
  // --- Synthetic antioxidants (high concern) ---
  { pattern: /\bbha\b|butylated hydroxyanisole/, displayName: "BHA", impact: "negative", riskLevel: 4, tier: "micro", category: "preservative", eNumbers: ["e320"],
    why: "Synthetic preservative classified as a possible human carcinogen (IARC Group 2B); offers no nutritional benefit and adds to cumulative processed-chemical exposure." },
  { pattern: /\bbht\b|butylated hydroxytoluene/, displayName: "BHT", impact: "negative", riskLevel: 4, tier: "micro", category: "preservative", eNumbers: ["e321"],
    why: "Synthetic preservative with emerging concerns around hormonal and metabolic effects; a marker of ultra-processed formulation." },
  { pattern: /\btbhq\b|tert(?:iary)?[\s-]*butylhydroquinone/, displayName: "TBHQ", impact: "negative", riskLevel: 4, tier: "micro", category: "preservative", eNumbers: ["e319"],
    why: "Petroleum-derived preservative linked in studies to immune-system changes; regulators cap it because of safety concerns at higher intakes." },
  { pattern: /propyl gallate/, displayName: "Propyl Gallate", impact: "negative", riskLevel: 3, tier: "micro", category: "preservative", eNumbers: ["e310"],
    why: "Synthetic antioxidant preservative with early endocrine-disruption concerns; a signal of highly processed foods with no nutritional upside." },

  // --- Nitrites / nitrates ---
  { pattern: /sodium nitrite|potassium nitrite/, displayName: "Nitrites", impact: "negative", riskLevel: 4, tier: "supporting", category: "preservative", eNumbers: ["e249", "e250"],
    why: "Curing agents in processed meats that can form nitrosamines — a class of compounds linked to colorectal cancer risk; the basis of WHO's processed-meat classification." },
  { pattern: /sodium nitrate|potassium nitrate/, displayName: "Nitrates", impact: "negative", riskLevel: 4, tier: "supporting", category: "preservative", eNumbers: ["e251", "e252"],
    why: "Curing salts that convert to nitrites in the body and can form nitrosamines linked to colon cancer risk and cardiovascular strain." },
  { pattern: /celery (?:juice )?powder|cultured celery/, displayName: "Celery Powder (Curing)", impact: "negative", riskLevel: 3, tier: "micro", category: "preservative",
    why: "\"Natural\" curing agent that delivers the same nitrites as synthetic curing salts, with identical nitrosamine formation potential." },

  // --- Benzoates & sorbates ---
  { pattern: /sodium benzoate|potassium benzoate|calcium benzoate|benzoic acid/, displayName: "Benzoate Preservatives", impact: "moderate", riskLevel: 2, tier: "micro", category: "preservative", eNumbers: ["e210", "e211", "e212", "e213"],
    why: "Common preservative generally safe in small amounts, but can form trace benzene with vitamin C and may trigger hyperactivity or reactions in sensitive individuals." },
  { pattern: /potassium sorbate|calcium sorbate|sorbic acid/, displayName: "Sorbate Preservatives", impact: "moderate", riskLevel: 2, tier: "micro", category: "preservative", eNumbers: ["e200", "e202", "e203"],
    why: "Antimicrobial preservative with low direct risk, but its presence marks a more processed product that may carry other concerning additives." },
  { pattern: /methylparaben|ethylparaben|propylparaben|\bparaben\b/, displayName: "Parabens", impact: "negative", riskLevel: 3, tier: "micro", category: "preservative", eNumbers: ["e214", "e218"],
    why: "Preservatives with documented estrogen-mimicking activity; increasingly removed from foods over endocrine-disruption concerns." },

  // --- Sulfites ---
  { pattern: /sulfur dioxide|sulphur dioxide|sodium (?:bi|meta)?sulfite|potassium (?:bi|meta)?bisulfite|\bsulfites?\b|\bsulphites?\b/, displayName: "Sulfites", impact: "negative", riskLevel: 3, tier: "micro", category: "preservative", eNumbers: ["e220", "e221", "e222", "e223", "e224", "e228"],
    why: "Preservatives that trigger asthma attacks and allergic-type reactions in sensitive people; one of the few additives with mandatory allergen-style labeling." },

  // --- Propionates & acetates ---
  { pattern: /calcium propionate|sodium propionate|propionic acid/, displayName: "Propionate Preservatives", impact: "moderate", riskLevel: 2, tier: "micro", category: "preservative", eNumbers: ["e280", "e281", "e282"],
    why: "Mold inhibitor in packaged breads; recent research links high intakes to post-meal metabolic changes, and it marks industrial baking." },
  { pattern: /sodium diacetate|calcium acetate|sodium acetate/, displayName: "Acetate Salts", impact: "moderate", riskLevel: 1, tier: "micro", category: "preservative", eNumbers: ["e261", "e262", "e263"],
    why: "Vinegar-derived preservative salts with a clean safety record; mainly a marker of processed formulation." },

  // --- Chelators & misc ---
  { pattern: /(?:calcium disodium |disodium )?edta/, displayName: "EDTA", impact: "moderate", riskLevel: 2, tier: "micro", category: "preservative", eNumbers: ["e385", "e386"],
    why: "Chelating agent that locks up trace metals to prevent rancidity; can reduce mineral absorption and marks heavily processed sauces and dressings." },
  { pattern: /sodium erythorbate|erythorbic acid/, displayName: "Erythorbate", impact: "moderate", riskLevel: 1, tier: "micro", category: "preservative", eNumbers: ["e315", "e316"],
    why: "Vitamin-C cousin used in cured meats to speed curing and limit nitrosamine formation; low risk itself but a cured-meat marker." },
  { pattern: /dimethyl dicarbonate|velcorin/, displayName: "Dimethyl Dicarbonate", impact: "moderate", riskLevel: 2, tier: "micro", category: "preservative", eNumbers: ["e242"],
    why: "Cold-sterilization agent for beverages that breaks down after bottling; considered safe but marks industrial beverage processing." },
  { pattern: /natamycin/, displayName: "Natamycin", impact: "moderate", riskLevel: 1, tier: "micro", category: "preservative", eNumbers: ["e235"],
    why: "Antifungal used on cheese rinds; poorly absorbed and considered low risk at food doses." },
  { pattern: /\bnisin\b/, displayName: "Nisin", impact: "moderate", riskLevel: 1, tier: "micro", category: "preservative", eNumbers: ["e234"],
    why: "Bacteria-derived antimicrobial peptide with a long safety record in dairy and canned foods." },
  { pattern: /potassium metabisulphite|hexamethylene\s*tetramine/, displayName: "Industrial Preservative", impact: "negative", riskLevel: 3, tier: "micro", category: "preservative", eNumbers: ["e239"],
    why: "Older industrial preservative with restricted use; treated with caution due to reaction byproducts." },
  { pattern: /smoke flavou?r(?:ing)?|liquid smoke/, displayName: "Smoke Flavor", impact: "moderate", riskLevel: 2, tier: "micro", category: "preservative",
    why: "Condensed wood-smoke compounds; EFSA flagged genotoxicity concerns for several smoke-flavor preparations at high intakes." },
  { pattern: /cultured dextrose|cultured (?:corn )?sugar|cultured wheat/, displayName: "Cultured Dextrose", impact: "moderate", riskLevel: 1, tier: "micro", category: "preservative",
    why: "\"Clean-label\" fermentation-derived preservative; low risk, though it can hide added glucose in the formulation." },
  { pattern: /rosemary extract(?=.*(?:preserv|antioxid))|rosemary extract/, displayName: "Rosemary Extract", impact: "moderate", riskLevel: 1, tier: "micro", category: "preservative", eNumbers: ["e392"],
    why: "Plant-derived antioxidant preservative — one of the more benign preservation choices." },
];
