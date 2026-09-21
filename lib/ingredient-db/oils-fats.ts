/** Oils and fats — refined seed oils, tropical oils, animal fats, specialty fats. */

import type { IngredientDbEntry } from "@/lib/ingredient-db/types";

export const OIL_FAT_ENTRIES: IngredientDbEntry[] = [
  // --- Trans / hydrogenated (highest risk, most specific first) ---
  { pattern: /partially hydrogenated|\btrans fat/, displayName: "Partially Hydrogenated Oil", impact: "negative", riskLevel: 4, tier: "main", category: "oil",
    why: "The primary source of artificial trans fats, which drive systemic inflammation and are strongly tied to heart-disease risk; banned or restricted in many countries." },
  { pattern: /fully hydrogenated/, displayName: "Fully Hydrogenated Oil", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "Fully saturated industrial fat; trans-fat free but a marker of heavy processing that adds saturated load with no nutritional upside." },
  { pattern: /hydrogenated/, displayName: "Hydrogenated Oils", impact: "negative", riskLevel: 4, tier: "main", category: "oil",
    why: "A source of trans fats that drive systemic inflammation and are strongly tied to worse cardiovascular markers and heart-disease risk." },
  { pattern: /interesterified/, displayName: "Interesterified Fat", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "The industry's trans-fat replacement; early research links it to unfavorable blood glucose and lipid responses versus natural fats." },
  { pattern: /margarine/, displayName: "Margarine", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "Industrial spread built on refined and often hydrogenated oils; modern versions are trans-fat free but remain heavily processed fat blends." },
  { pattern: /shortening/, displayName: "Shortening", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "Solidified refined oil used in baked and fried goods; a marker of ultra-processed fat with saturated and processing-byproduct load." },

  // --- Refined seed / vegetable oils ---
  { pattern: /soybean oil|soya oil/, displayName: "Soybean Oil", impact: "negative", riskLevel: 3, tier: "main", category: "oil",
    why: "Heavily refined seed oil rich in omega-6 linoleic acid that can tilt the body toward low-grade inflammation and metabolic stress at frequent intakes." },
  { pattern: /canola oil|rapeseed oil/, displayName: "Canola Oil", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "Industrially refined oil whose processing byproducts and omega-6 load can contribute to inflammatory signaling affecting cardiovascular and skin health." },
  { pattern: /high[\s-]?oleic sunflower oil|sunflower oil \(high oleic\)/, displayName: "High-Oleic Sunflower Oil", impact: "moderate", riskLevel: 2, tier: "supporting", category: "oil",
    why: "Bred for monounsaturated fat, making it more stable and less inflammatory than regular sunflower oil, though still a refined oil." },
  { pattern: /sunflower oil/, displayName: "Sunflower Oil", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "High-linoleic-acid seed oil that can promote inflammatory signaling when consumed in excess, with links to metabolic and skin reactivity." },
  { pattern: /safflower oil/, displayName: "Safflower Oil", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "Refined omega-6 dominant oil linked to pro-inflammatory effects at high intakes, which can aggravate cardiovascular and skin markers." },
  { pattern: /\bcorn oil\b/, displayName: "Corn Oil", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "Highly processed omega-6 seed oil associated with inflammatory signaling that can aggravate metabolic and skin issues in sensitive individuals." },
  { pattern: /cottonseed oil/, displayName: "Cottonseed Oil", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "Industrial seed oil often carrying pesticide residues and high in omega-6 — linked to inflammatory and endocrine-disrupting concerns." },
  { pattern: /grapeseed oil/, displayName: "Grapeseed Oil", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "One of the highest omega-6 oils available and typically solvent-extracted; frequent intake adds to inflammatory fatty-acid load." },
  { pattern: /rice bran oil/, displayName: "Rice Bran Oil", impact: "moderate", riskLevel: 2, tier: "supporting", category: "oil",
    why: "Refined cooking oil with a better fatty-acid balance than most seed oils and some antioxidants, but still industrially processed." },
  { pattern: /\bvegetable oil\b|vegetable shortening/, displayName: "Vegetable Oil", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "A blanket term for refined seed oils high in omega-6 fats that, consumed often, can promote inflammation and metabolic strain." },
  { pattern: /peanut oil|groundnut oil/, displayName: "Peanut Oil", impact: "moderate", riskLevel: 2, tier: "supporting", category: "oil",
    why: "Higher in monounsaturated fat than most seed oils and stable for frying, but refined versions still add omega-6 and processing load." },

  // --- Tropical / saturated plant fats ---
  { pattern: /palm oil(?! fruit)|palm kernel oil|palm fruit oil|palmolein/, displayName: "Palm Oil", impact: "moderate", riskLevel: 2, tier: "supporting", category: "oil",
    why: "High in saturated fat and often heavily processed; frequent intake may raise cardiovascular load and contribute to inflammation in some people." },
  { pattern: /fractionated (?:palm|coconut) oil/, displayName: "Fractionated Oil", impact: "moderate", riskLevel: 2, tier: "micro", category: "oil",
    why: "Oil separated into fractions for texture and shelf life; a processing marker that concentrates saturated fats." },
  { pattern: /medium[\s-]?chain triglycerides|\bmct oil\b|\bmcts?\b(?= oil| powder|,|\)|$)/, displayName: "MCT Oil", impact: "moderate", riskLevel: 1, tier: "supporting", category: "oil",
    why: "Rapidly absorbed fats from coconut/palm used for quick energy; well tolerated in small doses but can cause cramping and digestive upset at larger amounts." },
  { pattern: /coconut oil/, displayName: "Coconut Oil", impact: "moderate", riskLevel: 1, tier: "supporting", category: "oil",
    why: "Very high in saturated fat; fine in moderation and stable for cooking, but heavy use raises LDL cholesterol for many people." },

  // --- Animal fats & dairy fats ---
  { pattern: /\blard\b/, displayName: "Lard", impact: "moderate", riskLevel: 2, tier: "supporting", category: "oil",
    why: "Rendered pork fat; roughly half monounsaturated but still a concentrated saturated-fat source in fried and baked goods." },
  { pattern: /beef tallow|\btallow\b|beef fat/, displayName: "Beef Tallow", impact: "moderate", riskLevel: 2, tier: "supporting", category: "oil",
    why: "Stable rendered fat for frying with no trans fat, but rich in saturated fat that adds cardiovascular load at frequent intakes." },
  { pattern: /chicken fat|duck fat|schmaltz/, displayName: "Poultry Fat", impact: "moderate", riskLevel: 2, tier: "micro", category: "oil",
    why: "Rendered animal fat adding flavor and saturated-fat load; a marker of richer, more calorie-dense preparations." },
  { pattern: /\bbutteroil\b|butter oil|anhydrous milkfat|\bmilkfat\b|milk fat/, displayName: "Milkfat", impact: "moderate", riskLevel: 2, tier: "supporting", category: "oil",
    why: "Concentrated dairy fat that raises saturated-fat intake; also carries lactose traces and dairy proteins that bother sensitive people." },
  { pattern: /\bbutter\b(?! flavor)/, displayName: "Butter", impact: "moderate", riskLevel: 2, tier: "supporting", category: "oil",
    why: "Natural dairy fat that is fine in moderation, but high in saturated fat and a trigger for dairy-sensitive individuals." },
  { pattern: /\bghee\b|clarified butter/, displayName: "Ghee", impact: "moderate", riskLevel: 1, tier: "supporting", category: "oil",
    why: "Clarified butter with milk solids removed — better tolerated by the lactose-sensitive, though still concentrated saturated fat." },
];
