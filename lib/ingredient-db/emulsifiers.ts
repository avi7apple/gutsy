/** Emulsifiers, dough conditioners, and surfactants (E322, E432-436, E471-483, E491-495). */

import type { IngredientDbEntry } from "@/lib/ingredient-db/types";

export const EMULSIFIER_ENTRIES: IngredientDbEntry[] = [
  // --- E472 family (specific before generic mono/diglycerides) ---
  { pattern: /acetylated mono[\s-]*(?:and[\s-]*di[\s-]*)?glycerides|acetic (?:acid )?esters of mono/, displayName: "Acetylated Monoglycerides", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e472a"],
    why: "Chemically modified fats used to soften and coat processed foods; may carry trans-fat traces from their source oils and are studied for emulsifier effects on the gut barrier." },
  { pattern: /lactylated mono|lact(?:ic|ylic) (?:acid )?esters of mono/, displayName: "Lactylated Monoglycerides", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e472b"],
    why: "Modified emulsifier fats used in baked goods and whipped toppings; part of the industrial emulsifier load under study for gut-barrier effects." },
  { pattern: /citric (?:acid )?esters of mono|citrem\b/, displayName: "Citric Acid Esters (CITREM)", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e472c"],
    why: "Citric-acid-modified fat emulsifier; low direct toxicity but a marker of engineered formulation." },
  { pattern: /\bdatem\b|diacetyl tartaric/, displayName: "DATEM", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e472e"],
    why: "Industrial dough conditioner; animal research has flagged heart-tissue effects at high doses, and it signals a heavily processed baked good." },
  { pattern: /mono[\s-]*and[\s-]*diglycerides|mono-?diglycerides|monoglycerides|diglycerides|glycerol monostearate|distilled monoglycerides/, displayName: "Mono- and Diglycerides", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e471"],
    why: "Processed emulsifiers that may contain small amounts of trans fats and have been associated with gut-barrier disruption in emerging research." },

  // --- Polysorbates & synthetic surfactants ---
  { pattern: /polysorbate[\s-]*(?:80|65|60|40|20)?/, displayName: "Polysorbates", impact: "negative", riskLevel: 3, tier: "micro", category: "emulsifier", eNumbers: ["e432", "e433", "e434", "e435", "e436"],
    why: "Synthetic emulsifiers linked in research to altered microbiota and mucus-layer disruption, with emerging concerns about metabolic and inflammatory effects." },
  { pattern: /polyglycerol polyricinoleate|\bpgpr\b/, displayName: "PGPR", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e476"],
    why: "Cost-saving emulsifier that replaces cocoa butter in cheap chocolate; low direct toxicity but a hallmark of down-engineered confectionery." },
  { pattern: /polyglycerol esters/, displayName: "Polyglycerol Esters", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e475"],
    why: "Synthetic emulsifier family used in cakes and toppings; part of the cumulative emulsifier load being studied for gut effects." },
  { pattern: /sucrose esters|sucroglycerides/, displayName: "Sucrose Esters", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e473", "e474"],
    why: "Sugar-fat emulsifiers used in desserts and drinks; generally low risk but a marker of engineered texture." },
  { pattern: /propylene glycol (?:mono)?esters|propylene glycol alginate/, displayName: "Propylene Glycol Esters", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e477", "e405"],
    why: "Synthetic emulsifier/stabilizer pair used in dressings and baked goods; regulators cap intake and it marks heavily formulated products." },
  { pattern: /sodium stearoyl[\s-]*(?:2-)?lactylate|\bssl\b/, displayName: "Sodium Stearoyl Lactylate", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e481"],
    why: "Synthetic dough conditioner/emulsifier generally recognized as safe, but part of the ultra-processed additive load with no nutritional benefit." },
  { pattern: /calcium stearoyl[\s-]*(?:2-)?lactylate/, displayName: "Calcium Stearoyl Lactylate", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e482"],
    why: "Dough strengthener in breads and mixes; low direct risk but a consistent marker of industrial baking." },
  { pattern: /stearyl tartrate/, displayName: "Stearyl Tartrate", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e483"],
    why: "Flour treatment emulsifier; limited consumer data, treated as part of the processed-additive load." },
  { pattern: /sorbitan (?:mono)?stearate|sorbitan tristearate/, displayName: "Sorbitan Esters", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e491", "e492"],
    why: "Synthetic emulsifiers in whipped and coated products; generally low risk at food doses but nutritionally empty." },
  { pattern: /ammonium phosphatides/, displayName: "Ammonium Phosphatides", impact: "moderate", riskLevel: 2, tier: "micro", category: "emulsifier", eNumbers: ["e442"],
    why: "Synthetic lecithin substitute in chocolate; considered safe but marks cost-engineered confectionery." },
  { pattern: /soy lecithin|sunflower lecithin|\blecithin\b/, displayName: "Lecithin", impact: "moderate", riskLevel: 1, tier: "micro", category: "emulsifier", eNumbers: ["e322"],
    why: "Common emulsifier that's generally well tolerated; soy-derived versions may bother people sensitive to soy." },
];
