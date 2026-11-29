/**
 * The text behind the four "For your gut" chips (Bloating, Skin, Digestion,
 * Energy), written from the exact adjustments the scoring engine made, so the
 * words always match the number. No AI.
 *
 * Each reason code comes from the score functions in lib/scoring-engine.ts.
 * Numbers quoted are the label's own, per serving. Wording describes why Gutsy
 * scored it this way; it makes no medical promises.
 */
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { ProductInfo } from "@/lib/product-lookup";
import {
  explainChipScores,
  type ChipArea,
  type ChipExplanationInput,
  type ChipReason,
  type UserAdjustment,
} from "@/lib/scoring-engine";
import type { ScanAnalysis } from "@/types/scan";

type Ctx = ChipExplanationInput & { area: ChipArea };

const AREA_LABEL: Record<ChipArea, string> = {
  bloat: "Bloating",
  digestion: "Digestion",
  skin: "Skin",
  energy: "Energy",
};

const AREA_MEANING: Record<ChipArea, string> = {
  bloat: "higher means less likely to leave you bloated",
  digestion: "higher means easier on digestion",
  skin: "higher means fewer ingredients and nutrients tied to skin flare-ups",
  energy: "higher means steadier energy, fewer spikes and dips",
};

const g = (n: number) => `${Math.round(n)} g`;
const mg = (n: number) => `${Math.round(n)} mg`;
const sodiumDv = (n: number) => Math.round((n / 2300) * 100);

/** "A, B and C" */
function joinNames(names: string[] | undefined): string {
  const list = (names ?? []).slice(0, 3);
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

function withNames(base: string, names: string[] | undefined): string {
  const joined = joinNames(names);
  return joined ? `${base} (${joined})` : base;
}

const ULTRA: Record<string, string> = {
  ultra_sugar_sweetened_beverage: "it's a sugar-sweetened drink, which Gutsy starts near the bottom for this",
  ultra_instant_noodle: "it's an instant noodle product, which Gutsy starts low for this",
  ultra_salty_snack: "it's an ultra-processed salty snack, which Gutsy starts low for this",
  ultra_fast_food: "it's fast food, which Gutsy starts low for this",
  ultra_other: "it's an ultra-processed food, which Gutsy starts low for this",
};

/** One short clause per reason code, worded for the chip it appears on. */
const NUTRIENT_OF: Record<string, keyof ChipExplanationInput["known"]> = {
  sodium: "sodium_mg",
  sugar: "sugar_g",
  fiber: "fiber_g",
  protein: "protein_g",
  fat: "fat_g",
  sat: "saturated_fat_g",
};

/** A reason built on a nutrient the product's data doesn't give (scored as 0). */
function isUnknownNutrient(code: string, c: Ctx): boolean {
  const key = NUTRIENT_OF[code.split("_")[0]];
  return Boolean(key) && !c.known[key];
}

function phrase(code: string, c: Ctx): string | null {
  const s = c.serving;
  const a = c.area;
  if (isUnknownNutrient(code, c)) return null;
  if (code.startsWith("ultra_")) return ULTRA[code] ?? ULTRA.ultra_other;
  switch (code) {
    case "sodium_very_high":
    case "sodium_high":
    case "sodium_moderate":
      return `${mg(s.sodium_mg)} of sodium per serving (about ${sodiumDv(s.sodium_mg)}% of a day's limit), which can make the body hold water`;
    case "sodium_low":
      return `little sodium (${mg(s.sodium_mg)} per serving)`;
    case "sugar_very_high":
    case "sugar_high":
    case "sugar_moderate":
      if (a === "energy") return `${g(s.sugar_g)} of sugar per serving, which tends to give a quick rise and then a dip`;
      if (a === "skin") return `${g(s.sugar_g)} of sugar per serving, which Gutsy counts against skin`;
      return `${g(s.sugar_g)} of sugar per serving`;
    case "sugar_low":
      return `little sugar (${g(s.sugar_g)} per serving)`;
    case "fiber_good":
    case "fiber_high":
    case "fiber_some":
      if (a === "energy") return `${g(s.fiber_g)} of fiber per serving, which slows how fast it's absorbed`;
      return `${g(s.fiber_g)} of fiber per serving`;
    case "fiber_very_high":
      return `a lot of fiber in one serving (${g(s.fiber_g)}), which can cause gas if you're not used to it`;
    case "sweeteners":
      return withNames("sugar substitutes, which some people find gassy", c.matches.sweeteners);
    case "carbonation":
      return "carbonation, which adds gas";
    case "live_cultures":
      return "live cultures";
    case "prebiotic":
      return withNames("prebiotic fiber", c.matches.prebiotic);
    case "probiotic_food":
      return "Gutsy groups it with fermented foods that have live cultures";
    case "gut_irritants":
      return withNames("ingredients that bother some people's guts", c.matches.gut_irritants);
    case "fried_refined":
      return withNames("fried or heavily refined ingredients", c.matches.fried_refined);
    case "whole_food":
      return "Gutsy groups it with whole foods";
    case "anti_inflammatory":
      return "Gutsy groups it with minimally processed foods";
    case "whole_grain":
      return "whole grains";
    case "refined_grain":
      return "refined grains, which digest quickly";
    case "additives_many":
      return withNames("many processing additives", c.matches.additives);
    case "additives_some":
      return withNames("several processing additives", c.matches.additives);
    case "fat_high":
      return a === "energy"
        ? `${g(s.fat_g)} of fat per serving, which can feel heavy`
        : `${g(s.fat_g)} of fat per serving, which slows digestion`;
    case "sat_fat_high":
    case "sat_fat_moderate":
      return `${g(s.saturated_fat_g)} of saturated fat per serving`;
    case "inflammatory":
      return withNames("ingredients Gutsy counts as inflammatory", c.matches.inflammatory);
    case "artificial_colors":
      return withNames("artificial colors", c.matches.artificial_colors);
    case "hfcs":
      return "high fructose corn syrup";
    case "omega3":
      return "omega-3 fats";
    case "antioxidants":
      return "antioxidant vitamins or plant compounds";
    case "skin_positive":
      return withNames("ingredients with nutrients skin uses", c.matches.skin_positive);
    case "protein_high":
    case "protein_some":
      return `${g(s.protein_g)} of protein per serving, which keeps you full longer`;
    case "b_vitamins":
      return "added B vitamins";
    case "caffeine":
      return "caffeine";
    default:
      return null;
  }
}

function capFirst(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** The top reasons in one direction, worded, deduped (several codes can share a phrase). */
function clauses(reasons: ChipReason[], c: Ctx, max: number): string[] {
  const out: string[] = [];
  for (const r of [...reasons].sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))) {
    const p = phrase(r.code, c);
    if (p && !out.includes(p)) out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

const ANSWER_LABEL: Record<string, string> = {
  lactose: "lactose bothers you",
  gluten: "gluten bothers you",
  gums: "gums and thickeners bother you",
  fodmap: "high-FODMAP foods bother you",
  sweeteners: "sugar substitutes bother you",
  caffeine: "you're sensitive to caffeine",
  ibs: "you deal with IBS",
};

/** "less than 2% of CHEESE SAUCE MIX" → "Cheese Sauce Mix" */
function tidyLabel(raw: string): string {
  let t = raw.replace(/[*:]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const lead = /^(?:contains?|less than|\d+(?:\.\d+)?\s*%|or less|of|and|each of the following)\s*/;
  while (lead.test(t)) t = t.replace(lead, "");
  return t.replace(/(^|[\s-])([a-z])/g, (_m, a: string, ch: string) => a + ch.toUpperCase());
}

function profileLine(adjustments: UserAdjustment[], area: ChipArea): string | null {
  const relevant = adjustments.filter((a) => (area === "bloat" ? a.bloat > 0 : area === "digestion" ? a.digestion > 0 : false));
  if (relevant.length === 0) return null;
  const parts = relevant.slice(0, 2).map((a) => {
    const why = ANSWER_LABEL[a.answer] ?? (a.kind === "allergy" ? `you're allergic to ${a.answer}` : `${a.answer} bothers you`);
    const matched = a.matched ? tidyLabel(a.matched) : "";
    return matched ? `it contains ${matched}, and you told Gutsy ${why}` : `you told Gutsy ${why}`;
  });
  return `Lowered for you: ${parts.join("; ")}.`;
}

function buildArea(input: ChipExplanationInput, area: ChipArea): { description: string; learnMore: { title: string; content: string } } {
  const c: Ctx = { ...input, area };
  const score = input.scores[area];
  const reasons = input.reasons[area];
  const down = clauses(reasons.filter((r) => r.delta < 0), c, 3);
  const up = clauses(reasons.filter((r) => r.delta > 0), c, 2);
  const label = AREA_LABEL[area];

  const lines: string[] = [`${label} scores ${score}/10 (${AREA_MEANING[area]}).`];
  // Lead with the side that explains where the score landed.
  const first = score >= 6 ? up : down;
  const second = score >= 6 ? down : up;
  const firstLead = score >= 6 ? "What helps" : "What lowers it";
  const secondLead = score >= 6 ? "What holds it back" : "What helps";
  if (first.length) lines.push(`${firstLead}: ${first.join("; ")}.`);
  if (second.length) lines.push(`${secondLead}: ${second.join("; ")}.`);
  if (!down.length && !up.length) {
    lines.push("This is about where Gutsy starts: nothing in its listed nutrition or ingredients moves it much either way.");
  }
  if (reasons.some((r) => isUnknownNutrient(r.code, c)) || (area !== "skin" && !c.known.sodium_mg && !c.known.sugar_g)) {
    lines.push("Some nutrition facts are missing for this product, so this score is less certain.");
  }
  const mine = profileLine(input.adjustments, area);
  if (mine) lines.push(mine);

  const main = first[0] ?? second[0];
  const description = main ? `${score >= 6 ? "Helped by" : "Lowered by"} ${main}.` : lines[0];
  return {
    description: capFirst(description),
    learnMore: { title: `Why ${label.toLowerCase()} is ${score}/10`, content: lines.join("\n\n") },
  };
}

/** impactDetails for the scan result, from the scoring engine's own reasons. */
export function buildChipExplanations(
  product: ProductInfo,
  profile?: OnboardingProfile | null,
): NonNullable<ScanAnalysis["impactDetails"]> {
  const input = explainChipScores(product, profile);
  return {
    bloating: buildArea(input, "bloat"),
    skin: buildArea(input, "skin"),
    digestion: buildArea(input, "digestion"),
    energy: buildArea(input, "energy"),
  };
}
