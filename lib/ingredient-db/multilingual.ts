/** Multilingual staple patterns (NO / DE / FR / ES / IT / NL / PT / PL). */

import type { IngredientDbEntry } from "@/lib/ingredient-db/types";

export const MULTILINGUAL_ENTRIES: IngredientDbEntry[] = [
  { pattern: /\bhvetemel\b|\bweizenmehl\b|\bfarine de blé\b|\bharina de trigo\b|\bfarina di frumento\b|\bwheat flour\b|\bplain flour\b/, displayName: "Wheat Flour", impact: "moderate", riskLevel: 2, tier: "main", category: "other",
    why: "Refined grain flour adds fast-digesting starch and limited fiber; frequent intake can raise glycemic load and metabolic stress compared with whole-food sources." },
  { pattern: /\bpotetstivelse\b|\bkartoffelstärke\b|\bamidon de pomme de terre\b/, displayName: "Potato Starch", impact: "moderate", riskLevel: 2, tier: "supporting", category: "gum",
    why: "Refined starch used for texture; it spikes blood glucose more quickly than whole potatoes and offers little fiber or micronutrient density." },
  { pattern: /\bpalmeolje\b|\bpalmöl\b|\bhuile de palme\b|\baceite de palma\b|\bolio di palma\b/, displayName: "Palm Oil", impact: "moderate", riskLevel: 2, tier: "supporting", category: "oil",
    why: "High in saturated fat and often heavily processed; frequent intake may raise cardiovascular load and contribute to inflammation in some people." },
  { pattern: /\brapsolje\b|\brapsöl\b|\bhuile de colza\b/, displayName: "Rapeseed Oil", impact: "negative", riskLevel: 3, tier: "supporting", category: "oil",
    why: "Industrially refined oil whose processing byproducts and omega-6 load can contribute to inflammatory signaling affecting cardiovascular and skin health." },
  { pattern: /\bsoyamel\b|\bsojamel\b|\bsoy flour\b|\bsoya flour\b/, displayName: "Soy Flour", impact: "moderate", riskLevel: 2, tier: "supporting", category: "protein",
    why: "Concentrated soy protein/fiber used in processed foods; generally safe but a common allergen and marker of industrial formulation." },
  { pattern: /\bsukker\b|\bzucker\b|\bsucre\b|\bazúcar\b|\bzucchero\b|\bsuiker\b|\baçúcar\b|\bcukier\b/, displayName: "Sugar", impact: "negative", riskLevel: 3, tier: "supporting", category: "sweetener",
    why: "Added sugar increases glycemic load and chronic inflammation; frequent intake is tied to insulin resistance, acne, and post-meal energy crashes." },
  { pattern: /\bchocolat\b|\bchocolate\b|\bcioccolato\b|\bschokolade\b|\bchocolade\b/, displayName: "Chocolate", impact: "moderate", riskLevel: 2, tier: "main", category: "other",
    why: "Confectionery base that is often high in added sugar and saturated fat; dark chocolate can offer cocoa polyphenols, but bars are still calorie-dense treats." },
  { pattern: /\bpâte de cacao\b|\bpasta de cacao\b|\bpasta di cacao\b|\bkakaomasse\b|\bcacaomassa\b|\bcocoa mass\b|\bcacao mass\b/, displayName: "Cocoa Mass", impact: "moderate", riskLevel: 2, tier: "main", category: "other",
    why: "Concentrated cocoa solids that provide flavanols but also caffeine/theobromine and saturated fat; quality depends on sugar and processing around it." },
  { pattern: /\bbeurre de cacao\b|\bburro di cacao\b|\bmanteca de cacao\b|\bmanteiga de cacau\b|\bkakaobutter\b|\bcacaoboter\b|\bcocoa butter\b/, displayName: "Cocoa Butter", impact: "moderate", riskLevel: 2, tier: "supporting", category: "oil",
    why: "Saturated plant fat from cocoa beans; fine in moderation but adds dense calories and can raise saturated-fat load in sweet products." },
  { pattern: /\blécithine\b|\blecitina\b|\blecithine\b/, displayName: "Lecithin", impact: "moderate", riskLevel: 1, tier: "micro", category: "emulsifier", eNumbers: ["e322"],
    why: "Common emulsifier (often soy-derived) that is generally safe but signals industrial processing and can bother soy-sensitive people." },
  { pattern: /\bvanille\b|\bvaniglia\b|\bvanillin\b/, displayName: "Vanilla / Vanillin", impact: "moderate", riskLevel: 1, tier: "micro", category: "flavor",
    why: "Flavoring common in sweets; natural vanilla is fine in small amounts, while synthetic vanillin is a marker of highly formulated confectionery." },
  { pattern: /\bpoudre de lait\b|\bmagermilchpulver\b|\bvollmilchpulver\b|\bmelkpoeder\b|\bleche en polvo\b/, displayName: "Milk Powder", impact: "moderate", riskLevel: 2, tier: "supporting", category: "protein",
    why: "Dried dairy that adds lactose and milk proteins; can trigger digestive or skin reactions in dairy-sensitive people." },
  { pattern: /\bnoisette\b|\bnoisettes\b|\bhaselnuss\b|\bhaselnüsse\b|\bnocciole\b|\bhazelnut\b|\bhazelnuts\b|\bhazelnoten\b/, displayName: "Hazelnuts", impact: "positive", riskLevel: 1, tier: "supporting", category: "whole_food",
    why: "Whole nuts provide healthy fats, fiber, and vitamin E that support metabolic and skin health for most people." },
  { pattern: /\bkanel\b/, displayName: "Cinnamon", impact: "positive", riskLevel: 1, tier: "micro", category: "whole_food",
    why: "Spice with antioxidant polyphenols; small amounts are generally beneficial though cassia types should be moderated due to coumarin content." },
];
