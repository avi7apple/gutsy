/**
 * Builds deduplicated ingredient detail sections for the Gutsy ingredient screen.
 * Each field is unique — nothing repeats across sections.
 */

import { lookupAdditiveProfile } from "@/lib/additive-profiles";
import {
  getGenericHonestPositives,
  getStaplePositives,
  getStapleWhatItIs,
  isThinWhatItIs,
} from "@/lib/ingredient-staple-copy";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { IngredientLevel, ProductIngredient, RegulatoryStatus } from "@/types/product-scan";

export interface IngredientDetailView {
  name: string;
  role?: string;
  quantityContext?: string;
  badge: string;
  level: IngredientLevel;
  whatItIs?: string;
  healthImpact?: string;
  concerns: string[];
  positives: string[];
  /** Same as concerns — scannable risk phrases for the Risks section. */
  risks: string[];
  /** Same as positives — scannable benefit phrases for the Benefits section. */
  benefits: string[];
  /** One line under the risk level meter. */
  riskLevelNote?: string;
  /** Where this ingredient commonly appears — helps users spot it elsewhere. */
  commonIn?: string;
  /** Personalized note based on onboarding profile. */
  forYou?: string;
  /** One actionable shopping or eating tip. */
  practicalTip?: string;
  safetyNote?: string;
  regulatoryStatus: RegulatoryStatus[];
  sources: { label: string; url: string }[];
}

function firstSentence(text: string): string {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!trimmed) return "";
  const match = trimmed.match(/^[^.!?]+[.!?]/);
  if (match) return match[0].trim();
  return trimmed.length > 220 ? `${trimmed.slice(0, 217).trimEnd()}…` : trimmed;
}

function secondSentence(text: string): string {
  const trimmed = text.replace(/\s+/g, " ").trim();
  const parts = trimmed.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (parts.length < 2) return "";
  return parts[1].trim();
}

function normalizeKey(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function isDuplicateText(candidate: string, existing: string[]): boolean {
  const key = normalizeKey(candidate);
  if (key.length < 8) return false;
  return existing.some((e) => {
    const ek = normalizeKey(e);
    return ek === key || ek.includes(key) || key.includes(ek);
  });
}

/** Split comma/semicolon lists and dedupe short phrases. */
export function uniquePhrases(items: string[]): string[] {
  const out: string[] = [];
  for (const item of items) {
    const parts = item
      // Not on commas: "Source of protein, fiber, and niacin" is one point, not three.
      .split(/;|\n+|(?<=\.)\s+(?=[A-Z])/)
      .map((s) => s.replace(/^[\s•\-–]+/, "").trim())
      .filter((s) => s.length > 3);
    const chunks = parts.length > 0 ? parts : [item.trim()].filter(Boolean);
    for (let chunk of chunks) {
      if (chunk.length > 120) chunk = firstSentence(chunk);
      chunk = chunk.charAt(0).toUpperCase() + chunk.slice(1);
      if (!isDuplicateText(chunk, out)) out.push(chunk);
    }
  }
  return out;
}

function isHealthClaimSentence(text: string): boolean {
  return /may cause|linked to|associated with|increases risk|concern|carcinogen|inflamm|metabolic|blood sugar|insulin|allerg|disrupt|bloat|gut barrier|microbiome|trigger|worsen/i.test(
    text,
  );
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 8);
}

function buildWhatItIs(ingredient: ProductIngredient): string | undefined {
  const additive = lookupAdditiveProfile(ingredient.name);
  const sentences: string[] = [];

  const rawWhatItIs = ingredient.whatItIs?.trim();
  if (rawWhatItIs && !isThinWhatItIs(rawWhatItIs)) {
    for (const s of splitSentences(rawWhatItIs)) {
      if (!isHealthClaimSentence(s) && !isDuplicateText(s, sentences)) {
        sentences.push(s.endsWith(".") ? s : `${s}.`);
      }
    }
  }

  if (sentences.length < 2 && additive?.whatItIs) {
    for (const para of additive.whatItIs.split(/\n\n+/).slice(0, 2)) {
      for (const s of splitSentences(para)) {
        if (!isHealthClaimSentence(s) && !isDuplicateText(s, sentences)) {
          sentences.push(s.endsWith(".") ? s : `${s}.`);
        }
        if (sentences.length >= 3) break;
      }
      if (sentences.length >= 3) break;
    }
  }

  if (sentences.length < 2) {
    const staple = getStapleWhatItIs(ingredient.name);
    if (staple) return staple;
  }

  if (sentences.length === 0 && rawWhatItIs) {
    return rawWhatItIs;
  }

  return sentences.length > 0 ? sentences.slice(0, 3).join(" ") : undefined;
}

function extractAdditiveHealthBullets(
  additive: ReturnType<typeof lookupAdditiveProfile>,
  kind: "risk" | "benefit",
): string[] {
  if (!additive) return [];
  const out: string[] = [];

  const riskRe =
    /concern|risk|allerg|disrupt|carcinogen|inflamm|metabolic|strain|caution|may|trigger|worsen|bloat|gut|microbiome/i;
  const benefitRe =
    /benefit|safe|well tolerated|support|nourish|fiber|antioxidant|positive|not associated|generally|decades/i;

  for (const block of [additive.healthEffects, additive.gutHealthNote ?? ""]) {
    if (!block) continue;
    for (const s of splitSentences(block)) {
      const isRisk = riskRe.test(s);
      const isBenefit = benefitRe.test(s) && !isRisk;
      if (kind === "risk" && isRisk && !isDuplicateText(s, out)) {
        out.push(s.endsWith(".") ? s : `${s}.`);
      }
      if (kind === "benefit" && isBenefit && !isDuplicateText(s, out)) {
        out.push(s.endsWith(".") ? s : `${s}.`);
      }
    }
  }

  return out.slice(0, 4);
}

function ensureMinBullets(items: string[], min: number, fallbacks: string[]): string[] {
  const out = [...items];
  for (const fb of fallbacks) {
    if (out.length >= min) break;
    if (!isDuplicateText(fb, out)) out.push(fb);
  }
  return out.slice(0, 4);
}

function buildConcerns(ingredient: ProductIngredient, used: string[]): string[] {
  const additive = lookupAdditiveProfile(ingredient.name);
  let fromData = uniquePhrases(ingredient.concerns).filter((c) => !isDuplicateText(c, used));

  if (fromData.length < 2 && additive) {
    fromData = ensureMinBullets(
      fromData,
      2,
      extractAdditiveHealthBullets(additive, "risk").filter((c) => !isDuplicateText(c, used)),
    );
  }

  if (
    fromData.length < 2 &&
    (ingredient.level === "hi" || ingredient.level === "med" || ingredient.level === "lo")
  ) {
    const legacy = ingredient.healthImpact ?? ingredient.gutImpact;
    if (legacy) {
      fromData = ensureMinBullets(fromData, 2, uniquePhrases([legacy]));
    }
  }

  return fromData.filter((c) => !isDuplicateText(c, used)).slice(0, 4);
}

function buildPositives(ingredient: ProductIngredient, concernTexts: string[]): string[] {
  const additive = lookupAdditiveProfile(ingredient.name);
  let fromData = uniquePhrases(ingredient.positives).filter(
    (p) => !isDuplicateText(p, concernTexts),
  );

  const staple = getStaplePositives(ingredient.name).filter(
    (p) => !isDuplicateText(p, concernTexts),
  );
  if (fromData.length < 2) {
    fromData = ensureMinBullets(fromData, 2, staple);
  }

  if (fromData.length < 2 && additive) {
    fromData = ensureMinBullets(
      fromData,
      2,
      extractAdditiveHealthBullets(additive, "benefit").filter(
        (p) => !isDuplicateText(p, concernTexts),
      ),
    );
  }

  if (fromData.length < 2) {
    fromData = ensureMinBullets(
      fromData,
      2,
      getGenericHonestPositives(ingredient.level).filter(
        (p) => !isDuplicateText(p, concernTexts),
      ),
    );
  }

  return fromData.slice(0, 4);
}

function buildHealthImpact(
  ingredient: ProductIngredient,
  whatItIs: string | undefined,
  concerns: string[],
  positives: string[],
): string | undefined {
  // Health impact section only if we have legacy rich copy not already in risks/benefits
  const raw = (ingredient.healthImpact ?? ingredient.gutImpact)?.trim();
  if (!raw) return undefined;

  const used = [whatItIs ?? "", ...concerns, ...positives].filter(Boolean);
  const sentences = splitSentences(raw).filter((s) => !isDuplicateText(s, used));
  if (sentences.length === 0) return undefined;
  return sentences.slice(0, 2).join(" ");
}

function buildCommonIn(ingredient: ProductIngredient): string | undefined {
  const additive = lookupAdditiveProfile(ingredient.name);
  const common = additive?.commonIn?.trim();
  if (common) return common;
  return undefined;
}

function profileMentions(profile: OnboardingProfile, pattern: RegExp): boolean {
  const blob = [
    profile.goal,
    profile.trigger,
    profile.skinConcern,
    profile.bloating,
    profile.digestion,
    profile.energyMood,
    profile.processedFood,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return pattern.test(blob);
}

function buildForYou(
  ingredient: ProductIngredient,
  profile: OnboardingProfile | null | undefined,
  concerns: string[],
): string | undefined {
  if (!profile) return undefined;

  const name = ingredient.name.toLowerCase();
  const blob = `${name} ${concerns.join(" ")}`.toLowerCase();
  const notes: string[] = [];

  const isSugar = /sugar|syrup|fructose|glucose|sweetener|aspartame|sucralose/i.test(blob);
  const isDairy = /milk|whey|casein|lactose|dairy/i.test(blob);
  const isGluten = /wheat|gluten|barley|rye/i.test(blob);
  const isOil = /palm|soybean|canola|vegetable oil|hydrogenated|seed oil/i.test(blob);
  const isEmulsifier = /emulsif|lecithin|carrageenan|polysorbate|gum|stabiliz/i.test(blob);

  if (
    profileMentions(profile, /skin|acne|breakout|eczema/) &&
    (isSugar || isDairy || isOil) &&
    (ingredient.level === "hi" || ingredient.level === "med")
  ) {
    notes.push("You flagged skin concerns — this ingredient is one people often watch when breakouts or flare-ups are a worry.");
  }

  if (
    profileMentions(profile, /bloat|digest|gut|ibs|stomach/) &&
    (isEmulsifier || isGluten || isDairy) &&
    ingredient.level !== "ben"
  ) {
    notes.push("Based on your digestion profile, stacking emulsifiers or common triggers like this can add up across a day of eating.");
  }

  if (
    profileMentions(profile, /energy|mood|crash|fatigue/) &&
    isSugar &&
    ingredient.level !== "ben"
  ) {
    notes.push("With your energy and mood goals, fast-digesting sweeteners like this can contribute to post-meal crashes when eaten often.");
  }

  if (
    profileMentions(profile, /weight|metabolic|blood sugar|diabetes/) &&
    (isSugar || isOil) &&
    ingredient.level !== "ben"
  ) {
    notes.push("For metabolic goals, frequency matters — this type of ingredient adds up quickly in snack-heavy diets.");
  }

  if (profile.processedFood && /often|daily|frequent/i.test(profile.processedFood)) {
    if (ingredient.level === "hi" || ingredient.level === "med") {
      notes.push("You eat a lot of packaged food — ingredients like this are worth comparing across brands since formulations vary a lot.");
    }
  }

  if (notes.length === 0 && (ingredient.level === "hi" || ingredient.level === "med") && profile.goal) {
    notes.push(`Worth a closer look for your goal: ${profile.goal.toLowerCase()}.`);
  }

  return notes[0];
}

function buildPracticalTip(
  ingredient: ProductIngredient,
  hasAlternatives: boolean,
  commonIn?: string,
): string | undefined {
  if (ingredient.level === "hi") {
    if (hasAlternatives) {
      return "Open your scan result and compare alternatives — many swaps cut this ingredient without changing the product type.";
    }
    return "Check whether this appears in the first few ingredients; earlier on the label usually means more of it in the product.";
  }

  if (ingredient.level === "med" || ingredient.level === "lo") {
    if (commonIn) {
      return `When buying ${commonIn.toLowerCase()}, scan one competing brand — small label differences can mean fewer additives.`;
    }
    return "Portion and frequency matter more than a single serving — notice if several products you eat daily contain similar additives.";
  }

  if (commonIn) {
    return `Common in ${commonIn.toLowerCase()} — useful to recognize on labels when you're comparing options.`;
  }

  return undefined;
}

function buildSafetyNote(ingredient: ProductIngredient, used: string[]): string | undefined {
  if (ingredient.regulatoryStatus.length > 0) {
    const summary = ingredient.regulatoryStatus
      .map((r) => `${r.body}: ${r.status}`)
      .join(" · ");
    if (!isDuplicateText(summary, used)) return summary;
  }

  const additive = lookupAdditiveProfile(ingredient.name);
  if (additive?.safetyStatus) {
    const regLine = firstSentence(additive.safetyStatus);
    if (regLine && !isDuplicateText(regLine, used)) return regLine;
  }

  if (ingredient.riskContext?.trim()) {
    const line = firstSentence(ingredient.riskContext);
    if (line && !isDuplicateText(line, used)) return line;
  }

  return undefined;
}

function buildRiskLevelNote(
  ingredient: ProductIngredient,
  used: string[],
): string | undefined {
  if (ingredient.riskContext?.trim()) {
    const line = firstSentence(ingredient.riskContext);
    if (line && !isDuplicateText(line, used)) return line;
  }

  const additive = lookupAdditiveProfile(ingredient.name);
  if (additive?.sensitiveTip && !isDuplicateText(additive.sensitiveTip, used)) {
    return additive.sensitiveTip;
  }

  if (ingredient.level === "hi") {
    return "Flagged as high concern in this product — frequency and portion size matter most.";
  }
  if (ingredient.level === "med") {
    return "Moderate concern — generally permitted, but worth watching if you eat similar products often.";
  }
  if (ingredient.level === "lo") {
    return "Low concern — small amounts are usually fine for most people.";
  }
  if (ingredient.level === "ben") {
    return "Beneficial or neutral in this product's analysis.";
  }
  return "Mixed profile — depends on portion and what else you ate today.";
}

export function buildIngredientDetailView(
  ingredient: ProductIngredient,
  options?: {
    profile?: OnboardingProfile | null;
    hasAlternatives?: boolean;
  },
): IngredientDetailView {
  const additive = lookupAdditiveProfile(ingredient.name);
  const whatItIs = buildWhatItIs(ingredient);
  const usedTexts = [whatItIs ?? ""].filter(Boolean);

  const concerns = buildConcerns(ingredient, usedTexts);
  usedTexts.push(...concerns);

  const positives = buildPositives(ingredient, concerns);
  usedTexts.push(...positives);

  const healthImpact = buildHealthImpact(ingredient, whatItIs, concerns, positives);
  if (healthImpact) usedTexts.push(healthImpact);

  const commonIn = buildCommonIn(ingredient);
  const forYou = buildForYou(ingredient, options?.profile, concerns);
  if (forYou) usedTexts.push(forYou);

  const practicalTip = buildPracticalTip(
    ingredient,
    options?.hasAlternatives ?? false,
    commonIn,
  );
  if (practicalTip) usedTexts.push(practicalTip);

  const riskLevelNote = buildRiskLevelNote(ingredient, usedTexts);
  const safetyNote = buildSafetyNote(ingredient, usedTexts);

  return {
    name: ingredient.name,
    role: ingredient.role,
    quantityContext: ingredient.quantityContext,
    badge: ingredient.badge,
    level: ingredient.level,
    whatItIs,
    healthImpact,
    concerns,
    positives,
    risks: concerns,
    benefits: positives,
    riskLevelNote,
    commonIn,
    forYou,
    practicalTip,
    safetyNote,
    regulatoryStatus: ingredient.regulatoryStatus,
    sources: additive?.sources?.length
      ? additive.sources
      : [
          {
            label: "FDA Food Additive Status",
            url: "https://www.fda.gov/food/food-additives-petitions/food-additive-status-list",
          },
          {
            label: "EFSA Food Additives",
            url: "https://www.efsa.europa.eu/en/topics/topic/food-additives",
          },
        ],
  };
}
