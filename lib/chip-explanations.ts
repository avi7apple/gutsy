/**
 * The text behind the four "For your gut" chips (Bloating, Skin, Digestion,
 * Energy). No AI.
 *
 * Which reasons appear comes from the exact adjustments the scoring engine made
 * (explainChipScores), so the words always agree with the number. The numbers
 * quoted are the label's own, per the label's serving when it gives a weight
 * (labelAmounts, the same figures the card's description uses), so the sheet
 * never contradicts the card.
 *
 * Each sheet reads like this:
 *   title   — a plain verdict ("Likely to leave you bloated")
 *   points  — up to three short reasons, each with a real fact from the label
 *   balance — one line from the other side, if there is one
 *   forYou  — the user's own answers that lowered it
 *   tip     — one thing to do about it
 *
 * Tone rules: direct, specific, no disease claims. Say what's in it and what that
 * tends to do, never that it causes or prevents an illness.
 */
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { ProductInfo } from "@/lib/product-lookup";
import { labelAmounts } from "@/lib/scan-description";
import {
  explainChipScores,
  type ChipArea,
  type ChipExplanationInput,
  type ChipReason,
  type UserAdjustment,
} from "@/lib/scoring-engine";
import type { ScanAnalysis } from "@/types/scan";

type Band = 0 | 1 | 2;
/** Same bands as the chip words (components/scan-result/ImpactRow.tsx impactWord). */
const band = (score: number): Band => (score >= 7 ? 2 : score >= 4 ? 1 : 0);

const TITLE: Record<ChipArea, [string, string, string]> = {
  bloat: ["Likely to leave you bloated", "Might leave you a little bloated", "Unlikely to bloat you"],
  digestion: ["Hard on digestion", "Okay for digestion", "Easy on digestion"],
  energy: ["Likely to spike, then dip", "Some ups and downs", "Steady energy"],
  skin: ["Not great for your skin", "Mixed for your skin", "Good for your skin"],
};

const AREA_WORD: Record<ChipArea, string> = { bloat: "bloating", digestion: "digestion", energy: "energy", skin: "skin" };

// ── Label facts ───────────────────────────────────────────────────────────────

type Facts = {
  /** "per 28 g serving", "per bar (40 g)", "per 100 g" */
  basis: string;
  amount: (key: "sodium_mg" | "sugar_g" | "fiber_g" | "protein_g" | "fat_g" | "saturated_fat_g") => number | undefined;
};

function labelFacts(product: ProductInfo): Facts {
  const a = labelAmounts(product);
  const useServing = !!a.serving && !!a.servingGrams;
  const n = (useServing ? a.serving : a.per100) ?? {};
  const grams = a.servingGrams ? Math.round(a.servingGrams) : undefined;
  const u = a.unit;
  const basis = useServing
    ? a.servingWord
      ? `per ${a.servingWord} (${grams} ${u})`
      : `per ${grams} ${u} serving`
    : `per 100 ${u}`;
  return {
    basis,
    amount: (key) => {
      const v = (n as Record<string, number | undefined>)[key];
      return typeof v === "number" && Number.isFinite(v) ? v : undefined;
    },
  };
}

function grams(v: number): string {
  if (v >= 10) return `${Math.round(v)} g`;
  return `${Math.round(v * 10) / 10} g`.replace(".0 g", " g");
}

/** Lower-case a label name for mid-sentence, keeping "vitamin E" and "Red 40" readable. */
function lower(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => (/^[A-Z]$/.test(w) ? w : /^red|yellow|blue$/i.test(w) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()))
    .join(" ");
}

/** Bare adjectives some keyword lists match, made into the thing on the label. */
const NAME_FIX: Record<string, string> = {
  hydrogenated: "hydrogenated oil",
  "partially hydrogenated": "partially hydrogenated oil",
  fried: "fried ingredients",
  refined: "refined ingredients",
};

/** Names that are category words, not ingredients ("prebiotic"). */
const GENERIC_NAMES = /^(?:prebiotics?|probiotics?|fiber|fibre|antioxidants?)$/i;

/** "a, b and c" from label names, lower-cased for the middle of a sentence. */
function list(names: string[] | undefined, max = 3): string {
  const items = (names ?? [])
    .filter((n) => !GENERIC_NAMES.test(n.trim()))
    .slice(0, max)
    .map((n) => NAME_FIX[n.trim().toLowerCase()] ?? lower(n));
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** True when list() of these names reads as one thing ("xanthan gum" vs "a and b"). */
function one(names: string[] | undefined): boolean {
  return (names ?? []).filter((n) => !GENERIC_NAMES.test(n.trim())).length <= 1;
}

function uniq(...groups: (string[] | undefined)[]): string[] {
  const out: string[] = [];
  for (const g of groups) {
    for (const s of g ?? []) {
      const k = s.toLowerCase();
      if (!out.some((o) => o.toLowerCase().includes(k) || k.includes(o.toLowerCase()))) out.push(s);
    }
  }
  return out;
}

/** True when the label lists no added sugar, so the sugar comes from the food itself (milk, fruit). */
function noAddedSugar(product: ProductInfo): boolean {
  const ing = (product.ingredients ?? "").toLowerCase();
  if (!ing.trim()) return false;
  return !/sugar|syrup|dextrose|fructose|glucose|sucrose|honey|nectar|molasses|maltodextrin|juice concentrate|cane|maltose|treacle/.test(ing);
}

/** "12 g sugar per 240 ml serving (about 3 teaspoons)." plus what it tends to do, softened when no sugar is added. */
function sugarSentence(v: number, c: Ctx, tail: string): string {
  const tsp = v >= 6 ? ` (about ${Math.round(v / 4)} teaspoons)` : "";
  const head = `${grams(v)} sugar ${c.facts.basis}${tsp}`;
  if (noAddedSugar(c.product)) return `${head}, all from the food itself, with none added.`;
  return `${head}.${tail}`;
}

// ── Reasons → sentences ──────────────────────────────────────────────────────

type Ctx = { input: ChipExplanationInput; area: ChipArea; facts: Facts; product: ProductInfo };

const NUTRIENT_OF: Record<string, "sodium_mg" | "sugar_g" | "fiber_g" | "protein_g" | "fat_g" | "saturated_fat_g"> = {
  sodium: "sodium_mg",
  sugar: "sugar_g",
  fiber: "fiber_g",
  protein: "protein_g",
  fat: "fat_g",
  sat: "saturated_fat_g",
};

/** The label value behind a nutrient reason, or undefined when the label doesn't give it. */
function nutrientFor(code: string, c: Ctx): number | undefined {
  const key = NUTRIENT_OF[code.split("_")[0]];
  if (!key) return undefined;
  if (!c.input.known[key]) return undefined;
  return c.facts.amount(key);
}

function isNutrientCode(code: string): boolean {
  return Boolean(NUTRIENT_OF[code.split("_")[0]]);
}

/**
 * Label words that show a food is industrially made, used to say *what* makes it
 * processed. Display only: the score's processing rules live in the scoring engine.
 */
const PROCESSING_MARKERS: [RegExp, string][] = [
  [/high fructose corn syrup/i, "high fructose corn syrup"],
  [/corn syrup/i, "corn syrup"],
  [/maltodextrin/i, "maltodextrin"],
  [/dextrose/i, "dextrose"],
  [/invert (?:cane )?sugar/i, "invert sugar"],
  [/soy protein isolate/i, "soy protein isolate"],
  [/whey protein (?:isolate|concentrate)/i, "whey protein"],
  [/milk protein (?:isolate|concentrate)/i, "milk protein"],
  [/protein isolate/i, "protein isolate"],
  [/modified (?:food |corn |tapioca )?starch/i, "modified starch"],
  [/hydrogenated/i, "hydrogenated oil"],
  [/mono-? ?and diglycerides/i, "mono- and diglycerides"],
  [/(?:soy |sunflower )?lecithin/i, "lecithin"],
  [/carrageenan/i, "carrageenan"],
  [/artificial flavou?rs?/i, "artificial flavor"],
  [/natural flavou?rs?/i, "natural flavor"],
  [/(?:canola|soybean|sunflower|cottonseed|corn|palm|vegetable) oil/i, "vegetable oil"],
];

/** Processing markers on this label, in the order they appear. */
function processingMarkers(product: ProductInfo, max = 3): string[] {
  const text = product.ingredients ?? "";
  const found: { at: number; name: string }[] = [];
  for (const [re, name] of PROCESSING_MARKERS) {
    const m = re.exec(text);
    if (!m) continue;
    if (found.some((f) => f.name.includes(name) || name.includes(f.name) || Math.abs(f.at - m.index) < 3)) continue;
    found.push({ at: m.index, name });
  }
  return found.sort((a, b) => a.at - b.at).slice(0, max).map((f) => f.name);
}

const ULTRA_WHAT: Record<string, string> = {
  ultra_sugar_sweetened_beverage: "It's a sugary drink",
  ultra_instant_noodle: "It's instant noodles",
  ultra_salty_snack: "It's a salty packaged snack",
  ultra_fast_food: "It's fast food",
  ultra_other: "It's heavily processed",
};

const ULTRA_WHY: Record<ChipArea, string> = {
  bloat: "Gutsy rates foods like this low for bloating",
  digestion: "Gutsy rates foods like this low for digestion",
  energy: "foods like this tend to give a short burst rather than lasting energy",
  skin: "Gutsy rates foods like this low for skin",
};

function ultraSentence(code: string, c: Ctx): string {
  const m = c.input.matches;
  const names = uniq(processingMarkers(c.product), m.fried_refined, m.additives, m.sweeteners, m.artificial_colors);
  const what = ULTRA_WHAT[code] ?? ULTRA_WHAT.ultra_other;
  const made = names.length ? `, made with ${list(names)}` : "";
  return `${what}${made}. ${ULTRA_WHY[c.area].charAt(0).toUpperCase()}${ULTRA_WHY[c.area].slice(1)}.`;
}

/** True when the label shows clear processing, so "whole food" would read wrong. */
function looksProcessed(c: Ctx): boolean {
  const m = c.input.matches;
  return Boolean(
    processingMarkers(c.product).length ||
      m.fried_refined?.length ||
      m.additives?.length ||
      m.artificial_colors?.length ||
      m.sweeteners?.length,
  );
}

function sentence(code: string, c: Ctx): string | null {
  const { area, facts } = c;
  const per = facts.basis;
  const m = c.input.matches;
  if (code.startsWith("ultra_")) return ultraSentence(code, c);

  if (isNutrientCode(code)) {
    const v = nutrientFor(code, c);
    if (v === undefined) return null;
    switch (code) {
      case "sodium_very_high":
      case "sodium_high":
      case "sodium_moderate":
        return `${Math.round(v)} mg sodium ${per}, about ${Math.round((v / 2300) * 100)}% of a day's limit. Salt makes your body hold on to water.`;
      case "sodium_low":
        return v < 5 ? "No sodium, so it won't leave you puffy." : `Only ${Math.round(v)} mg sodium ${per}, so it's unlikely to leave you puffy.`;
      case "sugar_very_high":
      case "sugar_high":
      case "sugar_moderate":
        if (area === "energy") return sugarSentence(v, c, " A lot of sugar at once tends to give a quick lift, then a dip.");
        if (area === "skin") return sugarSentence(v, c, " Sugary foods are a common trigger for skin flare-ups in sensitive people.");
        return sugarSentence(v, c, "");
      case "sugar_low":
        return v < 0.5 ? "No sugar." : `Just ${grams(v)} sugar ${per}.`;
      case "fiber_good":
      case "fiber_high":
      case "fiber_some":
        if (area === "energy") return `${grams(v)} fiber ${per}, which slows how fast it's absorbed.`;
        if (area === "digestion") return `${grams(v)} fiber ${per}, which helps keep things moving.`;
        return `${grams(v)} fiber ${per}, a gentle amount for your gut.`;
      case "fiber_very_high":
        return `${grams(v)} fiber ${per} is a lot at once. It can cause gas if you're not used to it.`;
      case "fat_high":
        return area === "energy"
          ? `${grams(v)} fat ${per}. Rich food like this can leave you feeling heavy.`
          : `${grams(v)} fat ${per}. Rich food takes longer to digest.`;
      case "sat_fat_high":
      case "sat_fat_moderate":
        return `${grams(v)} saturated fat ${per}.`;
      case "protein_high":
      case "protein_some":
        return `${grams(v)} protein ${per}, which keeps you full longer.`;
      default:
        return null;
    }
  }

  switch (code) {
    case "sweeteners":
      return m.sweeteners?.length
        ? `Sweetened with ${list(m.sweeteners)}, which ${one(m.sweeteners) ? "leaves" : "leave"} some people gassy.`
        : "Has sugar substitutes, which leave some people gassy.";
    case "carbonation":
      return "It's carbonated, which puts extra gas in your stomach.";
    case "live_cultures":
      return "Has live cultures, the friendly bacteria in yogurt and kefir.";
    case "prebiotic":
      return list(m.prebiotic)
        ? `Has ${list(m.prebiotic)}, a fiber your gut bacteria feed on.`
        : "Has prebiotic fiber, which your gut bacteria feed on.";
    case "probiotic_food":
      return "It's a fermented food with live cultures.";
    case "gut_irritants":
      return m.gut_irritants?.length
        ? `Has ${list(m.gut_irritants)}, which ${one(m.gut_irritants) ? "bothers" : "bother"} some people's stomachs.`
        : "Has ingredients that bother some people's stomachs.";
    case "fried_refined": {
      const what = m.fried_refined?.length ? `Made with ${list(m.fried_refined)}` : "Fried or made with refined ingredients";
      if (area === "energy") return `${what}, which can leave you sluggish.`;
      if (area === "skin") return `${what}. Fried and refined foods are a common trigger for skin flare-ups.`;
      return `${what}, which ${m.fried_refined?.length && one(m.fried_refined) ? "is" : "are"} harder to digest.`;
    }
    case "whole_food":
    case "anti_inflammatory":
      return looksProcessed(c) ? null : "It's close to a whole food, which usually sits well.";
    case "whole_grain":
      return "Made with whole grains, which digest more slowly.";
    case "refined_grain":
      return "Made with refined flour, which digests quickly.";
    case "additives_many":
    case "additives_some":
      return m.additives?.length
        ? `A long ingredient list with additives like ${list(m.additives)}.`
        : "A long ingredient list with several additives.";
    case "inflammatory":
      return m.inflammatory?.length
        ? `Has ${list(m.inflammatory)}, which ${one(m.inflammatory) ? "is" : "are"} on Gutsy's limit list for skin.`
        : "Has ingredients on Gutsy's limit list for skin.";
    case "artificial_colors":
      return m.artificial_colors?.length ? `Colored with ${list(m.artificial_colors)}.` : "Has artificial colors.";
    case "hfcs":
      return "Sweetened with high fructose corn syrup.";
    case "omega3":
      return "Has omega-3 fats, which skin needs.";
    case "antioxidants":
      return "Has antioxidant vitamins or plant compounds.";
    case "skin_positive":
      return list(m.skin_positive) ? `Has ${list(m.skin_positive)}, which skin uses.` : "Has nutrients skin uses.";
    case "b_vitamins":
      return "Has added B vitamins.";
    case "caffeine":
      return "Has caffeine, which gives a short-term lift.";
    default:
      return null;
  }
}

/** The top reasons in one direction, worded and deduped. */
function sentences(reasons: ChipReason[], c: Ctx, max: number): { code: string; text: string }[] {
  const out: { code: string; text: string }[] = [];
  for (const r of [...reasons].sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))) {
    const text = sentence(r.code, c);
    if (text && !out.some((o) => o.text === text)) out.push({ code: r.code, text });
    if (out.length >= max) break;
  }
  return out;
}

/**
 * For heavily processed foods the score is set mostly by the category, so the
 * engine's reasons are thin. Add the label facts that matter for this area, only
 * in the direction the score already points (bad facts for a low score).
 */
function processedContext(c: Ctx, b: Band): string[] {
  if (b === 2 || !c.input.reasons[c.area].some((r) => r.code.startsWith("ultra_"))) return [];
  const { facts, area } = c;
  const per = facts.basis;
  const has = (k: "sodium_mg" | "sugar_g" | "fiber_g" | "fat_g" | "saturated_fat_g") =>
    c.input.known[k] ? facts.amount(k) : undefined;
  const perServing = !per.startsWith("per 100 ");
  const out: string[] = [];
  const sodium = has("sodium_mg");
  const sugar = has("sugar_g");
  const fiber = has("fiber_g");
  const fat = has("fat_g");
  const sat = has("saturated_fat_g");
  const sugarLine = (tail: string) =>
    sugar !== undefined && sugar >= (perServing ? 10 : 15) ? sugarSentence(sugar, c, tail) : null;
  if (area === "bloat") {
    if (sodium !== undefined && sodium >= (perServing ? 300 : 600))
      out.push(`${Math.round(sodium)} mg sodium ${per}, about ${Math.round((sodium / 2300) * 100)}% of a day's limit. Salt makes your body hold on to water.`);
    const s = sugarLine("");
    if (s) out.push(s);
  } else if (area === "digestion") {
    if (fiber !== undefined && fiber < 2)
      out.push(fiber < 0.5 ? `No fiber to speak of, so there's little to help digestion along.` : `Only ${grams(fiber)} fiber ${per}, so there's little to help digestion along.`);
    if (fat !== undefined && fat >= (perServing ? 15 : 25)) out.push(`${grams(fat)} fat ${per}. Rich food takes longer to digest.`);
  } else if (area === "energy") {
    const s = sugarLine(" A lot of sugar at once tends to give a quick lift, then a dip.");
    if (s) out.push(s);
    if (fiber !== undefined && fiber < 2 && !s)
      out.push(fiber < 0.5 ? "No fiber to slow it down, so it's absorbed quickly." : `Only ${grams(fiber)} fiber ${per}, so it's absorbed quickly.`);
  } else if (area === "skin") {
    const s = sugarLine(" Sugary foods are a common trigger for skin flare-ups in sensitive people.");
    if (s) out.push(s);
    if (sat !== undefined && sat >= (perServing ? 5 : 10)) out.push(`${grams(sat)} saturated fat ${per}.`);
  }
  return out;
}

// ── For you ──────────────────────────────────────────────────────────────────

const ANSWER_LABEL: Record<string, string> = {
  lactose: "lactose bothers you",
  gluten: "gluten bothers you",
  gums: "gums and thickeners bother you",
  fodmap: "high-FODMAP foods bother you",
  sweeteners: "sugar substitutes bother you",
  caffeine: "caffeine bothers you",
  ibs: "you have a sensitive gut",
};

/** "less than 2% of CHEESE SAUCE MIX" → "cheese sauce mix" */
function tidyLabel(raw: string): string {
  let t = raw.replace(/[*:]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const lead = /^(?:contains?|less than|\d+(?:\.\d+)?\s*%|or less|of|and|each of the following)\s*/;
  while (lead.test(t)) t = t.replace(lead, "");
  return t;
}

function forYouLines(adjustments: UserAdjustment[], area: ChipArea): string[] {
  const relevant = adjustments.filter((a) =>
    area === "bloat" ? a.bloat > 0 : area === "digestion" ? a.digestion > 0 : false,
  );
  return relevant.slice(0, 2).map((a) => {
    const why =
      ANSWER_LABEL[a.answer] ??
      (a.kind === "allergy" ? `you're allergic to ${a.answer}` : `${a.answer} bothers you`);
    const matched = a.matched ? tidyLabel(a.matched) : "";
    return matched ? `You said ${why}, and it has ${matched}.` : `You said ${why}.`;
  });
}

// ── Tip ──────────────────────────────────────────────────────────────────────

function tipFor(area: ChipArea, b: Band, main: string | undefined, forYou: boolean, c: Ctx): string {
  const sub = c.input.reasons[area].find((r) => r.code.startsWith("ultra_"))?.code;
  if (b === 2) {
    return {
      bloat: "A safe pick when bloating is on your mind.",
      digestion: "A good everyday pick for digestion.",
      energy: "A good pick before a busy afternoon.",
      skin: "A good pick if skin is your focus.",
    }[area];
  }
  if (forYou) return "Since it has something you said bothers you, try a small amount first or pick an alternative.";
  if (!main) {
    // Nothing counts against it here; the score sits mid-way only because little helps either.
    return {
      bloat: "Nothing here to worry about for bloating.",
      digestion: "Fine for digestion; add fruit, veg or whole grains for more fiber.",
      energy:
        (c.facts.amount("protein_g") ?? 0) >= 8
          ? "Fine on its own; have it with fruit or whole grains for longer-lasting energy."
          : "Fine on its own; pair it with protein or fiber for longer-lasting energy.",
      skin: "Nothing here to hold back on for your skin.",
    }[area];
  }
  const m = main;
  switch (area) {
    case "bloat":
      if (m === "carbonation") return "Pick a still version, or let it go flat first.";
      if (m === "sweeteners") return "Try a small amount first to see how you feel.";
      if (m === "fiber_very_high") return "Start with half a serving and drink plenty of water.";
      if (m.startsWith("sodium")) return "Keep to one serving and drink water with it.";
      if (sub === "ultra_sugar_sweetened_beverage") return "Swap for water or unsweetened tea most days.";
      if (m.startsWith("sugar")) return "Keep to one serving, and have it with a meal rather than on its own.";
      if (sub === "ultra_salty_snack") return "Pour one serving into a bowl rather than eating from the bag.";
      return "Keep to one serving, and balance the day with whole foods.";
    case "digestion":
      if (m === "fat_high") return "Have a smaller portion, especially late in the day.";
      if (m === "fiber_very_high") return "Start with half a serving and drink plenty of water.";
      return "Pair it with fruit, veg or whole grains to add some fiber.";
    case "energy":
      if (m.startsWith("sugar") || sub === "ultra_sugar_sweetened_beverage")
        return "Pair it with protein, like nuts or yogurt, to soften the dip.";
      if (m === "fat_high") return "Keep the portion small before you need to be active.";
      if ((c.facts.amount("protein_g") ?? 0) >= 8) return "Have it with some fruit or veg so it lasts longer.";
      return "Pair it with protein or fiber so it lasts longer.";
    case "skin":
      if ((m.startsWith("sugar") && !noAddedSugar(c.product)) || m === "hfcs")
        return "Keep sugary foods to once in a while if skin is your focus.";
      if (m.startsWith("sugar")) return "Fine in normal portions; the sugar here isn't added.";
      if (m === "artificial_colors") return "Look for a version colored with fruit or vegetable extracts.";
      if (m === "fried_refined" || m === "inflammatory") return "Look for one made with olive or avocado oil.";
      return "Keep it to once in a while if skin is your focus.";
  }
}

// ── Sheet ────────────────────────────────────────────────────────────────────

export type ChipSheet = {
  description: string;
  learnMore: {
    title: string;
    /** Plain-text version of the whole sheet (older app builds show only this). */
    content: string;
    points?: string[];
    balance?: string;
    forYou?: string[];
    tip?: string;
    note?: string;
  };
};

/** Plain water (minerals for taste allowed): nothing to explain, so say so instead of listing zeros. */
function isPlainWater(product: ProductInfo): boolean {
  const kcal = product.nutrition?.calories ?? 0;
  if (kcal >= 5) return false;
  const name = product.name.toLowerCase();
  if (/flavou?r|juice|tonic|vitamin|energy|electrolyte drink|tea|coffee/.test(name)) return false;
  const parts = (product.ingredients ?? "")
    .toLowerCase()
    .replace(/[.()[\]]/g, ",")
    .split(/,|\band\b/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return /\bwater\b/.test(name);
  return (
    parts.some((p) => /\bwater\b/.test(p)) &&
    parts.every((p) =>
      /^(?:(?:purified|spring|mineral|sparkling|filtered|artesian|alkaline|carbonated|natural)\s+)*water$|^(?:magnesium|potassium|calcium|sodium)\s+(?:sulfate|chloride|bicarbonate|carbonate)$|^salt$|^minerals?(?: added)?(?: for taste)?$|^electrolytes?(?: added)?(?: for taste)?$/.test(p),
    )
  );
}

function buildArea(input: ChipExplanationInput, area: ChipArea, product: ProductInfo, facts: Facts): ChipSheet {
  const c: Ctx = { input, area, facts, product };
  if (isPlainWater(product)) {
    const text = `It's plain water, so there's nothing in it to affect ${AREA_WORD[area]}.`;
    return { description: text, learnMore: { title: "Nothing to worry about", content: text, points: [text] } };
  }
  const score = input.scores[area];
  const b = band(score);
  const reasons = input.reasons[area];
  const down = sentences(reasons.filter((r) => r.delta < 0), c, 3);
  const up = sentences(reasons.filter((r) => r.delta > 0), c, 3);
  const forYou = forYouLines(input.adjustments, area);

  // Lead with the side that explains where the score landed; one line from the other side.
  const leadSide = b === 2 ? up : b === 0 ? down : down.length >= up.length ? down : up;
  const otherSide = leadSide === up ? down : up;
  const points = leadSide.slice(0, 3).map((p) => p.text);
  if (leadSide === down) {
    for (const extra of processedContext(c, b)) {
      if (points.length >= 3) break;
      if (!points.some((p) => p.slice(0, 12) === extra.slice(0, 12))) points.push(extra);
    }
  }
  const balanceText = otherSide[0]?.text;
  const balance = balanceText ? `${leadSide === up ? "Holding it back" : "On the plus side"}: ${balanceText.charAt(0).toLowerCase()}${balanceText.slice(1)}` : undefined;

  if (points.length === 0 && forYou.length === 0) {
    points.push(`Nothing in its label pushes ${AREA_WORD[area]} much either way.`);
  }

  const missing =
    reasons.some((r) => isNutrientCode(r.code) && nutrientFor(r.code, c) === undefined) ||
    (area !== "skin" && !input.known.sodium_mg && !input.known.sugar_g);
  const note = missing ? "Some nutrition facts are missing for this product, so this is less certain." : undefined;

  // The main issue only steers the tip when the sheet leads with a problem.
  const issue = leadSide === down ? (down.find((d) => !d.code.startsWith("ultra_"))?.code ?? down[0]?.code) : undefined;
  const tip = tipFor(area, b, issue, forYou.length > 0 && b < 2, c);
  const title = TITLE[area][b];

  const content = [points.join(" "), balance, forYou.length ? `For you: ${forYou.join(" ")}` : undefined, `Tip: ${tip}`, note]
    .filter((s): s is string => !!s)
    .join("\n\n");

  return {
    description: forYou[0] && b < 2 ? forYou[0] : (points[0] ?? title),
    learnMore: { title, content, points, balance, forYou: forYou.length ? forYou : undefined, tip, note },
  };
}

/** impactDetails for the scan result, from the scoring engine's own reasons and the label. */
export function buildChipExplanations(
  product: ProductInfo,
  profile?: OnboardingProfile | null,
): NonNullable<ScanAnalysis["impactDetails"]> {
  const input = explainChipScores(product, profile);
  const facts = labelFacts(product);
  return {
    bloating: buildArea(input, "bloat", product, facts),
    skin: buildArea(input, "skin", product, facts),
    digestion: buildArea(input, "digestion", product, facts),
    energy: buildArea(input, "energy", product, facts),
  };
}
