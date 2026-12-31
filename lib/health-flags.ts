/**
 * Deterministic health flags for product scan results.
 * Ranks and selects the most relevant risks and benefits (max 5 shown).
 */

import { hasPotassiumBromate } from "@/lib/bromate";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { isPackedInPlastic } from "@/lib/packaging";
import type { RecallStatus } from "@/lib/product-recalls";
import type { AtAGlance, HealthFlag } from "@/types/product-scan";

export interface HealthFlagScores {
  gut_score?: number;
  bloat_score?: number;
  skin_score?: number;
  energy_score?: number;
  digestion_score?: number;
}

export interface HealthFlagNutrition {
  sugar_g?: number;
  sodium_mg?: number;
  fiber_g?: number;
  carbs_g?: number;
  calories?: number;
}

export interface BuildHealthFlagsInput {
  atAGlance: AtAGlance;
  ingredientsText: string;
  summaryText?: string;
  nutrition?: HealthFlagNutrition;
  scores?: HealthFlagScores;
  ingredientRedCount?: number;
  ingredientYellowCount?: number;
  profile?: OnboardingProfile | null;
  recallStatus?: RecallStatus;
  recallSummary?: string;
}

type CandidateFlag = HealthFlag & { priority: number };

const MAX_FLAGS = 5;

/** Nitrite/nitrate curing agents (processed meat). Exported for tests. */
export const NITRITE_CURING_PATTERNS: RegExp[] = [/\b(?:sodium|potassium)\s+nitr[ai]tes?\b/, /\bnitrites?\b/];

const MEAT_RE = /\b(?:beef|pork|turkey|chicken|ham|bacon|veal|lamb|bison|meat)\b/;
const NOT_CURED_RE = /\b(?:broth|stock|soup|breadcrumbs?|bread crumbs?|batter|breading)\b/;

/**
 * Meat sold as "uncured" is usually cured with celery powder, which brings the same nitrites
 * (Consumer Reports, 2019). Only when meat comes first: in a soup or snack it's a seasoning.
 */
export function isCeleryCuredMeat(ingredients: string): boolean {
  const text = ingredients.toLowerCase();
  if (!/\bcelery (?:juice )?powder\b|\bcultured celery\b/.test(text)) return false;
  return MEAT_RE.test(text.split(/[,;(]/)[0]) && !NOT_CURED_RE.test(text);
}

function combinedText(input: BuildHealthFlagsInput): string {
  return `${input.ingredientsText} ${input.summaryText ?? ""}`.toLowerCase();
}

function hasAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(text));
}

function profileCaresAbout(profile: OnboardingProfile | null | undefined, keywords: string[]): boolean {
  if (!profile) return false;
  const blob = [
    profile.goal,
    profile.trigger,
    ...(profile.sensitivities ?? []),
    ...(profile.allergies ?? []),
    profile.bloating,
    profile.digestion,
    profile.energyMood,
    profile.skinConcern,
    profile.skinFeel,
    profile.processedFood,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return keywords.some((k) => blob.includes(k));
}

function matchesUserTrigger(profile: OnboardingProfile | null | undefined, allergens: string[]): string | null {
  if (!profile || allergens.length === 0) return null;
  // `trigger` is the old single-select field; `sensitivities`/`allergies`
  // (minus the explicit "none"/"unsure" placeholders) are the current ones.
  const triggers = [
    profile.trigger,
    ...(profile.sensitivities ?? []).filter((s) => s !== "unsure"),
    ...(profile.allergies ?? []).filter((a) => a !== "none"),
  ]
    .filter(Boolean)
    .map((t) => (t as string).toLowerCase());
  if (triggers.length === 0) return null;

  const hit = allergens.find((a) => {
    const al = a.toLowerCase();
    return triggers.some(
      (trigger) =>
        trigger.includes(al) ||
        al.includes(trigger) ||
        (trigger.includes("gluten") && al.includes("wheat")) ||
        (trigger === "treenuts" && al.includes("tree nut")) ||
        (trigger === "milk" && al.includes("dairy")),
    );
  });
  return hit ?? null;
}

function buildCandidates(input: BuildHealthFlagsInput): CandidateFlag[] {
  const { atAGlance, nutrition, scores, profile, recallStatus, recallSummary } = input;
  const text = combinedText(input);
  const sugar = nutrition?.sugar_g ?? 0;
  const sodium = nutrition?.sodium_mg ?? 0;
  const fiber = nutrition?.fiber_g ?? 0;
  const carbs = nutrition?.carbs_g ?? 0;
  const redCount = input.ingredientRedCount ?? 0;
  const yellowCount = input.ingredientYellowCount ?? 0;
  const triggerAllergen = matchesUserTrigger(profile, atAGlance.allergens);

  const celeryCured = isCeleryCuredMeat(input.ingredientsText);

  const flags: CandidateFlag[] = [];

  const add = (flag: Omit<CandidateFlag, "isRelevant"> & { isRelevant: boolean }) => {
    if (flag.isRelevant) flags.push(flag);
  };

  add({
    name: "Active recall",
    severity: "High",
    dotColor: "red",
    priority: 0,
    detail:
      recallSummary?.trim() ||
      "This product has an open FDA recall. Do not consume until you verify the specific lot and reason on the official recall notice.",
    isRelevant: recallStatus === "found",
  });

  add({
    name: "Potassium bromate",
    severity: "High",
    dotColor: "red",
    // Possibly cancer-causing, so it must not be cut by the five-flag limit.
    priority: 1,
    detail:
      "A flour additive that caused kidney and thyroid tumors in rats. The WHO's cancer agency lists it as possibly cancer-causing to humans. It is banned in the EU, the UK and Canada, and in California from January 1, 2027.",
    isRelevant: hasPotassiumBromate(input.ingredientsText),
  });

  add({
    name: "Ultra-processed",
    severity: "High",
    dotColor: "red",
    priority: 2,
    detail:
      "Heavy processing and multiple additives can reduce microbiome diversity and add inflammatory load — frequent intake is linked to metabolic and digestive strain.",
    isRelevant:
      atAGlance.processingLevel.includes("4") ||
      atAGlance.additivesCount >= 5 ||
      (redCount >= 2 && redCount + yellowCount >= 4),
  });

  add({
    name: "Blood sugar spike risk",
    severity: "High",
    dotColor: "red",
    priority: 3,
    detail:
      "Added sugars and refined carbs can cause rapid glucose swings, which may drive cravings, fatigue, and gut discomfort after the spike.",
    isRelevant:
      sugar >= 12 ||
      atAGlance.sugarAliasCount >= 3 ||
      hasAny(text, [/high fructose|corn syrup|glucose syrup|maltodextrin|invert sugar/]),
  });

  add({
    name: "Inflammatory seed oils",
    severity: "High",
    dotColor: "red",
    priority: 4,
    detail:
      "Refined omega-6 dominant seed oils may promote low-grade inflammation — a concern for skin, cardiovascular, and gut sensitivity with frequent intake.",
    isRelevant:
      Boolean(atAGlance.seedOils) || hasAny(text, [/soybean oil|canola oil|corn oil|sunflower oil|vegetable oil/]),
  });

  add({
    name: "Gut barrier risk",
    severity: "High",
    dotColor: "red",
    priority: 5,
    detail:
      "Emulsifiers and highly processed additives may increase intestinal permeability and low-grade inflammation in sensitive individuals.",
    isRelevant:
      atAGlance.additivesCount >= 2 ||
      hasAny(text, [/emulsif|carrageenan|polysorbate|carboxymethyl|cellulose gum|xanthan/]),
  });

  add({
    name: "Artificial sweeteners",
    severity: "High",
    dotColor: "red",
    priority: 6,
    detail:
      "Non-nutritive sweeteners are associated with altered glucose tolerance and microbiome shifts in some studies — they may worsen bloating in sensitive users.",
    isRelevant: hasAny(text, [/sucralose|aspartame|acesulfame|saccharin|splenda|nutrasweet/]),
  });

  const bloatingRelevant =
    (typeof scores?.bloat_score === "number" && scores.bloat_score < 4) ||
    sodium >= 350 ||
    hasAny(text, [/sorbitol|xylitol|mannitol|maltitol|inulin|chicory root|carbon dioxide|carbonated/]);
  add({
    name: profileCaresAbout(profile, ["bloat", "bloated", "gas"])
      ? "May worsen bloating (for you)"
      : "May worsen bloating",
    severity: "Medium",
    dotColor: "amber",
    priority: profileCaresAbout(profile, ["bloat", "bloated", "gas"]) ? 7 : 10,
    detail:
      "High sodium, carbonation, sugar alcohols, or FODMAP-style fibers can promote water retention, gas, and distension — especially if you already notice bloating after meals.",
    isRelevant: bloatingRelevant,
  });

  const skinRelevant =
    (typeof scores?.skin_score === "number" && scores.skin_score < 4) ||
    Boolean(atAGlance.seedOils) ||
    hasAny(text, [/milk|whey|casein|hfcs|high fructose|red 40|tartrazine|artificial color/]);
  add({
    name: profileCaresAbout(profile, ["skin", "acne", "breakout"]) ? "Skin stressors (for you)" : "Skin stressors",
    severity: "Medium",
    dotColor: "amber",
    priority: profileCaresAbout(profile, ["skin", "acne", "breakout"]) ? 8 : 11,
    detail:
      "Dairy proteins, high-glycemic sugars, refined seed oils, and some synthetic dyes are common triggers for inflammatory skin flare-ups in sensitive people.",
    isRelevant: skinRelevant,
  });

  add({
    name: "Energy crash risk",
    severity: "Medium",
    dotColor: "amber",
    priority: 12,
    detail:
      "Ultra-processed carbs and added sugars can spike energy short-term but often lead to a rebound crash — paired with low fiber this pattern is harder on metabolic stability.",
    isRelevant:
      (typeof scores?.energy_score === "number" && scores.energy_score < 4) || sugar >= 8 || (carbs >= 35 && fiber < 3),
  });

  add({
    name: triggerAllergen ? `Matches your trigger (${triggerAllergen})` : "Allergen present",
    severity: "Medium",
    dotColor: "amber",
    priority: triggerAllergen ? 9 : 14,
    detail: triggerAllergen
      ? `This product contains ${triggerAllergen.toLowerCase()}, which you flagged as a personal trigger — worth avoiding if you notice symptoms.`
      : "Contains common allergens that may cause digestive or immune reactions in sensitive individuals.",
    isRelevant: atAGlance.allergens.length > 0,
  });

  add({
    name: "High sodium",
    severity: "Medium",
    dotColor: "amber",
    priority: 13,
    detail:
      "Elevated sodium can promote water retention and blood pressure load — salty ultra-processed foods often stack sodium without satisfying fullness.",
    isRelevant: sodium >= 350,
  });

  add({
    name: "FODMAP / fermentable load",
    severity: "Medium",
    dotColor: "amber",
    priority: 15,
    detail:
      "Sugar alcohols, inulin, and some gums ferment in the colon — helpful for some, but a common bloating trigger for IBS-prone digestion.",
    isRelevant: hasAny(text, [
      /sorbitol|xylitol|mannitol|maltitol|erythritol|inulin|chicory|fos\b|fructooligosaccharide/,
    ]),
  });

  add({
    name: "Processed meat / nitrites",
    severity: "Medium",
    dotColor: "amber",
    // WHO lists processed meat as a cause of cancer, so it must not be cut by the five-flag limit.
    priority: 1,
    detail:
      celeryCured
        ? "Cured with celery powder, which brings the same nitrites as regular curing salt, even when the pack says \"uncured\". Eating processed meat often is linked to colon cancer risk."
        : "Nitrite-cured meats can form nitrosamines during digestion — a pattern linked to colon cancer risk when eaten frequently.",
    // Curing agents only. A bare "nitrate" match fired on vitamin B1
    // (thiamine mononitrate / thiamine nitrate) in cereals and pasta.
    isRelevant: celeryCured || hasAny(text, NITRITE_CURING_PATTERNS),
  });

  add({
    name: "Artificial colors",
    severity: "Medium",
    dotColor: "amber",
    priority: 17,
    detail:
      "Synthetic dyes offer no nutrition and are associated with behavioral reactivity in children and sensitivity reactions in some adults.",
    isRelevant: hasAny(text, [/red 40|yellow 5|yellow 6|blue 1|tartrazine|allura red|fd&c|artificial color/]),
  });

  add({
    name: "Added sugars",
    severity: "Medium",
    dotColor: "amber",
    priority: 18,
    detail:
      "Multiple added sugar sources increase glycemic load and can feed less favorable gut bacteria when eaten often.",
    isRelevant: (sugar >= 8 && sugar < 12) || atAGlance.sugarAliasCount >= 2,
  });

  add({
    name: "Low fiber",
    severity: "Medium",
    dotColor: "amber",
    priority: 19,
    detail: "Low fiber limits prebiotic support for beneficial bacteria and makes blood sugar swings more likely.",
    isRelevant: fiber > 0 && fiber < 2 && carbs >= 15,
  });

  add({
    name: "Preservatives",
    severity: "Medium",
    dotColor: "amber",
    priority: 20,
    detail:
      "Frequent preservative exposure adds to ultra-processed chemical load — generally fine occasionally, but not a pattern for everyday staples.",
    isRelevant: hasAny(text, [/sodium benzoate|potassium sorbate|\bbht\b|\bbha\b|tbhq|sorbic acid|benzoic acid/]),
  });

  add({
    name: "Acidic beverage",
    severity: "Medium",
    dotColor: "amber",
    priority: 21,
    detail:
      "Citric or phosphoric acid plus sugar is tough on tooth enamel and can aggravate reflux — common in sodas and energy drinks.",
    isRelevant:
      hasAny(text, [/phosphoric acid|citric acid|carbonated|carbon dioxide/]) &&
      (sugar >= 5 || atAGlance.sugarAliasCount >= 1),
  });

  add({
    name: "Endocrine disruptor risk",
    severity: "Medium",
    dotColor: "amber",
    priority: 24,
    detail:
      "Some packaging and additive compounds may interfere with hormone signaling when consumed regularly from ultra-processed sources.",
    isRelevant: atAGlance.additivesCount >= 1 || hasAny(text, [/bpa|phthalate|artificial color|preservative/]),
  });

  add({
    name: "Pesticide risk",
    severity: "Medium",
    dotColor: "amber",
    priority: 25,
    detail:
      "Conventional farming of key ingredients may leave pesticide residues — cumulative exposure is the main concern, not a single serving.",
    isRelevant: hasAny(text, [/corn|soy|wheat|potato|apple|berry|leafy|grape/]),
  });

  add({
    name: "Heavy metal risk",
    severity: "Low–Med",
    dotColor: "amber",
    priority: 26,
    detail:
      "Rice, cocoa, and root vegetables can concentrate heavy metals depending on sourcing — relevant mainly with frequent intake.",
    isRelevant: hasAny(text, [/rice|cocoa|chocolate|seafood|fish|cacao/]),
  });

  add({
    name: "Microplastic risk",
    severity: "Medium",
    dotColor: "amber",
    priority: 27,
    detail:
      "Plastic packaging may leach microplastics into fatty or acidic foods, especially with heat — an emerging environmental health concern.",
    isRelevant: isPackedInPlastic(atAGlance.packaging),
  });

  // —— Benefits (green) ——
  add({
    name: "Probiotic-rich",
    severity: "Benefit",
    dotColor: "green",
    priority: 30,
    detail:
      "Live cultures can support microbiome diversity and digestive resilience — especially helpful when the product is low in sugar and additives.",
    isRelevant: hasAny(text, [/probiotic|live culture|lactobacillus|bifidobacterium|active cultures|kefir|fermented/]),
  });

  add({
    name: "High fiber",
    severity: "Benefit",
    dotColor: "green",
    priority: 31,
    detail: "Higher fiber feeds beneficial bacteria, steadies blood sugar, and supports regular digestion.",
    isRelevant: fiber >= 5,
  });

  add({
    name: "Good fiber content",
    severity: "Benefit",
    dotColor: "green",
    priority: 32,
    detail: "A meaningful fiber amount helps nourish the microbiome and smooth out post-meal glucose response.",
    isRelevant: fiber >= 3 && fiber < 5,
  });

  add({
    name: "Mostly real food",
    severity: "Benefit",
    dotColor: "green",
    priority: 33,
    detail:
      "A high share of recognizable whole-food ingredients usually means less ultra-processed chemical load and better nutrient density.",
    isRelevant: atAGlance.realFoodRatio >= 70 && atAGlance.additivesCount <= 2,
  });

  add({
    name: "Low additive load",
    severity: "Benefit",
    dotColor: "green",
    priority: 34,
    detail:
      "Few or no industrial additives suggests a simpler formulation that is generally easier on digestion and metabolic health.",
    isRelevant: atAGlance.additivesCount <= 1 && atAGlance.processingLevel.includes("1"),
  });

  add({
    name: "Supports digestion",
    severity: "Benefit",
    dotColor: "green",
    priority: 35,
    detail:
      "Scoring patterns suggest this product is unlikely to aggravate bloating or digestive discomfort for most people.",
    isRelevant:
      typeof scores?.digestion_score === "number" && scores.digestion_score >= 7 && atAGlance.additivesCount <= 2,
  });

  return flags;
}

function selectTopFlags(candidates: CandidateFlag[]): HealthFlag[] {
  const risks = candidates.filter((f) => f.dotColor !== "green").sort((a, b) => a.priority - b.priority);
  const benefits = candidates.filter((f) => f.dotColor === "green").sort((a, b) => a.priority - b.priority);

  const selected: HealthFlag[] = [];
  for (const flag of risks) {
    if (selected.length >= MAX_FLAGS) break;
    const { priority: _p, ...rest } = flag;
    selected.push(rest);
  }
  for (const flag of benefits) {
    if (selected.length >= MAX_FLAGS) break;
    const { priority: _p, ...rest } = flag;
    selected.push(rest);
  }
  return selected;
}

export function buildHealthFlags(input: BuildHealthFlagsInput): HealthFlag[] {
  return selectTopFlags(buildCandidates(input));
}
