/** Gums, thickeners, stabilizers, and modified starches (E400-418, E440, E460-466, E14xx). */

import type { IngredientDbEntry } from "@/lib/ingredient-db/types";

export const GUM_THICKENER_ENTRIES: IngredientDbEntry[] = [
  // --- Seaweed-derived ---
  { pattern: /carrageenan|processed eucheuma/, displayName: "Carrageenan", impact: "negative", riskLevel: 3, tier: "supporting", category: "gum", eNumbers: ["e407", "e407a"],
    why: "Seaweed-derived emulsifier shown in studies to increase intestinal permeability and low-grade inflammation — a concern for digestive and immune health." },
  { pattern: /\bagar(?:[\s-]?agar)?\b/, displayName: "Agar", impact: "moderate", riskLevel: 1, tier: "micro", category: "gum", eNumbers: ["e406"],
    why: "Seaweed gelling agent that is mostly soluble fiber; well tolerated in food amounts." },
  { pattern: /sodium alginate|potassium alginate|calcium alginate|alginic acid|\balginate\b/, displayName: "Alginates", impact: "moderate", riskLevel: 1, tier: "micro", category: "gum", eNumbers: ["e400", "e401", "e402", "e404"],
    why: "Seaweed-derived thickeners that behave like soluble fiber; low risk in typical food amounts." },

  // --- Celluloses (modified plant fiber) ---
  { pattern: /carboxymethyl\s*cellulose|\bcmc\b|cellulose gum/, displayName: "Carboxymethyl Cellulose", impact: "negative", riskLevel: 3, tier: "micro", category: "gum", eNumbers: ["e466"],
    why: "Industrial emulsifier shown to disrupt the mucus barrier and alter microbiome composition in human and animal studies, with potential inflammatory consequences." },
  { pattern: /hydroxypropyl methylcellulose|\bhpmc\b|methyl cellulose|methylcellulose/, displayName: "Methylcellulose", impact: "moderate", riskLevel: 2, tier: "micro", category: "gum", eNumbers: ["e461", "e464"],
    why: "Chemically modified plant fiber used for texture; indigestible and generally tolerated, but a marker of engineered formulation." },
  { pattern: /microcrystalline cellulose|powdered cellulose|cellulose gel|\bcellulose\b/, displayName: "Cellulose", impact: "moderate", riskLevel: 2, tier: "micro", category: "gum", eNumbers: ["e460"],
    why: "Refined plant-fiber bulking agent (sometimes from wood pulp) that adds indigestible bulk and signals cost-engineered formulation." },

  // --- Plant & microbial gums ---
  { pattern: /xanthan gum/, displayName: "Xanthan Gum", impact: "moderate", riskLevel: 2, tier: "micro", category: "gum", eNumbers: ["e415"],
    why: "Fermented thickener that's generally safe but can cause bloating or loose stools in larger amounts or for sensitive digestion." },
  { pattern: /guar gum/, displayName: "Guar Gum", impact: "moderate", riskLevel: 2, tier: "micro", category: "gum", eNumbers: ["e412"],
    why: "Soluble fiber thickener that can support fiber intake in small amounts but may cause gas and bloating at higher doses." },
  { pattern: /locust bean gum|carob bean gum/, displayName: "Locust Bean Gum", impact: "moderate", riskLevel: 1, tier: "micro", category: "gum", eNumbers: ["e410"],
    why: "Plant-derived thickener generally tolerated in small amounts, but can contribute to bloating for sensitive or IBS-prone individuals." },
  { pattern: /gellan gum/, displayName: "Gellan Gum", impact: "moderate", riskLevel: 2, tier: "micro", category: "gum", eNumbers: ["e418"],
    why: "Microbial fermentation gum used in plant milks; generally safe, with limited data on frequent high intakes." },
  { pattern: /gum arabic|acacia gum|\bacacia\b/, displayName: "Gum Arabic", impact: "moderate", riskLevel: 1, tier: "micro", category: "gum", eNumbers: ["e414"],
    why: "Tree-sap fiber that acts as a mild prebiotic; among the best-tolerated gums." },
  { pattern: /tara gum/, displayName: "Tara Gum", impact: "moderate", riskLevel: 1, tier: "micro", category: "gum", eNumbers: ["e417"],
    why: "Seed-derived thickener similar to locust bean gum; low risk at food doses." },
  { pattern: /karaya gum|tragacanth/, displayName: "Exudate Gums", impact: "moderate", riskLevel: 2, tier: "micro", category: "gum", eNumbers: ["e416", "e413"],
    why: "Tree-exudate thickeners that are mostly indigestible fiber; occasional sensitivity reactions reported." },
  { pattern: /konjac|glucomannan/, displayName: "Konjac Gum", impact: "moderate", riskLevel: 1, tier: "micro", category: "gum", eNumbers: ["e425"],
    why: "Viscous soluble fiber that can support satiety and blood-sugar control; needs adequate fluid to avoid digestive discomfort." },
  { pattern: /\bpectin\b/, displayName: "Pectin", impact: "moderate", riskLevel: 1, tier: "micro", category: "gum", eNumbers: ["e440"],
    why: "Fruit-derived soluble fiber used for gelling; gentle on digestion and mildly prebiotic." },
  { pattern: /\binulin\b|chicory root (?:fiber|extract|inulin)?|jerusalem artichoke (?:fiber|inulin)/, displayName: "Chicory Root Fiber (Inulin)", impact: "moderate", riskLevel: 1, tier: "supporting", category: "gum",
    why: "Prebiotic fiber that feeds beneficial bacteria at moderate doses, but large amounts can cause noticeable bloating and gas." },
  { pattern: /cassava (?:root )?fiber|tapioca fiber|soluble corn fiber|soluble tapioca fiber/, displayName: "Soluble Plant Fiber", impact: "moderate", riskLevel: 1, tier: "supporting", category: "gum",
    why: "Processed soluble fibers added to boost fiber counts; mildly prebiotic but can produce gas at higher doses." },

  // --- Starches ---
  { pattern: /octenyl succin|starch sodium octenyl/, displayName: "Modified Starch (OSA)", impact: "moderate", riskLevel: 2, tier: "micro", category: "gum", eNumbers: ["e1450"],
    why: "Chemically modified emulsifying starch used in beverages and dressings; a processing marker with fast-digesting carbohydrate." },
  { pattern: /modified (?:corn |food |wheat |potato |tapioca )?starch|distarch phosphate|acetylated distarch|hydroxypropyl (?:di)?starch|oxidized starch/, displayName: "Modified Starch", impact: "moderate", riskLevel: 2, tier: "supporting", category: "gum", eNumbers: ["e1404", "e1412", "e1414", "e1420", "e1422", "e1440", "e1442"],
    why: "Chemically or enzymatically altered starch used for texture; spikes blood sugar quickly and contributes to ultra-processed carbohydrate load." },
  { pattern: /corn ?starch|maize starch/, displayName: "Cornstarch", impact: "moderate", riskLevel: 2, tier: "supporting", category: "gum",
    why: "Refined thickening starch that digests to glucose rapidly, adding glycemic load without fiber or nutrients." },
  { pattern: /tapioca starch|arrowroot/, displayName: "Tapioca / Arrowroot Starch", impact: "moderate", riskLevel: 2, tier: "supporting", category: "gum",
    why: "Refined root starches used for texture; gluten-free but still fast-digesting carbohydrate with little nutrition." },
  { pattern: /rice starch|potato starch/, displayName: "Refined Starch", impact: "moderate", riskLevel: 2, tier: "supporting", category: "gum",
    why: "Refined starch used for texture; it spikes blood glucose more quickly than the whole food it came from." },
];
