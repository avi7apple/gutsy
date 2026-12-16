/**
 * The description at the top of the scan card: 2–3 sentences, written by rules
 * from the product's own label. No AI.
 *
 *   1. The verdict (lib/verdict.ts): how good a pick it is and the main reasons.
 *   2. The evidence: real numbers from the label, per serving when the label gives
 *      a serving weight, and the first ingredients.
 *   3. One line of advice that follows from the main issue.
 *
 * Tone rules: direct, and no disease claims. It says what's in the product and
 * what that tends to do (sugar hit, bloating), never that it causes or prevents
 * an illness. Every number comes from the label; nothing is estimated except
 * teaspoons of sugar (4 g each).
 */
import { languageOf } from "@/lib/english-text";
import { detectSeedOils } from "@/lib/seed-oils";
import { parseProductIngredientList } from "@/lib/ingredient-normalize";
import { SCORE_TIER_BREAKS } from "@/lib/scan-result/score-tiers";
import { detectAdditives } from "@/lib/scan-result/additive-detection";
import type { UserAdjustment } from "@/lib/scoring-engine";
import { buildVerdict } from "@/lib/verdict";
import type { HealthFlag } from "@/types/product-scan";

type Nutrition = {
  calories?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  fiber_g?: number;
  sugar_g?: number;
  sodium_mg?: number;
  saturated_fat_g?: number;
};

export type DescriptionProduct = {
  name?: string;
  ingredients?: string;
  nutrition?: Nutrition;
  nutrition_basis?: "per_100g" | "per_serving";
  serving_g?: number;
  serving_size_display?: string;
};

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);

/** "1½ cup (39 g)" → 39; only grams count. */
function gramsFrom(display: string | undefined): number | undefined {
  if (!display) return undefined;
  const m = display.match(/\(\s*(\d+(?:\.\d+)?)\s*g\s*\)/i) ?? display.match(/(\d+(?:\.\d+)?)\s*g\b/i);
  const g = Number(m?.[1]);
  return Number.isFinite(g) && g > 0 && g <= 1000 ? g : undefined;
}

/** "1 cup (240 ml)" → 240, for drinks whose label gives only millilitres (read as grams: per-100 values are per 100 ml). */
function mlFrom(display: string | undefined): number | undefined {
  if (!display) return undefined;
  const m = display.match(/(\d+(?:\.\d+)?)\s*ml\b/i);
  const v = Number(m?.[1]);
  return Number.isFinite(v) && v > 0 && v <= 2000 ? v : undefined;
}

type Amounts = {
  per100: Nutrition;
  serving?: Nutrition;
  servingGrams?: number;
  servingWord?: string;
  /** "ml" when the label gives the serving in millilitres (a drink); amounts are then per 100 ml. */
  unit: "g" | "ml";
};

/** Label values per 100 g and, when the serving weight is known, per serving. */
export function labelAmounts(p: DescriptionProduct): Amounts {
  const n = p.nutrition ?? {};
  const gramsLabel = num(p.serving_g) ?? gramsFrom(p.serving_size_display);
  const mlLabel = gramsLabel === undefined ? mlFrom(p.serving_size_display) : undefined;
  const unit: "g" | "ml" = mlLabel !== undefined ? "ml" : "g";
  const labelGrams = gramsLabel ?? mlLabel;
  // A serving under 10 g is usually a data-entry slip (one Oreo listed as 3 g); per 100 g reads truer.
  const grams = labelGrams !== undefined && labelGrams >= 10 ? labelGrams : undefined;
  const scale = (from: Nutrition, factor: number): Nutrition => {
    const out: Nutrition = {};
    for (const [k, v] of Object.entries(from)) {
      const x = num(v);
      if (x !== undefined) (out as Record<string, number>)[k] = x * factor;
    }
    return out;
  };
  // "1 bar (43 g)" → "bar"; "2 cookies (30 g)" → none (the count would read oddly).
  const word = /^\s*1\s+([a-z][a-z ]{1,14}?)\s*\(/i.exec(p.serving_size_display ?? "")?.[1]?.toLowerCase().trim();
  const servingWord = word && !/serving|portion|g$|ml$|oz|cup/.test(word) ? word : undefined;
  if (p.nutrition_basis === "per_serving") {
    if (!grams) return { per100: {}, serving: labelGrams ? undefined : n, servingWord, unit };
    return { per100: scale(n, 100 / grams), serving: n, servingGrams: grams, servingWord, unit };
  }
  return { per100: n, serving: grams ? scale(n, grams / 100) : undefined, servingGrams: grams, servingWord, unit };
}

function g(v: number): string {
  if (v >= 10) return `${Math.round(v)} g`;
  return `${Math.round(v * 10) / 10} g`.replace(".0 g", " g");
}

function join(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** "flour (niacin, vitamin b1 (thiamin)), …" → "flour": brackets go, nested or left open. */
function withoutBrackets(text: string): string {
  let out = text;
  for (let prev = ""; prev !== out; ) {
    prev = out;
    out = out.replace(/[([][^()[\]]*[)\]]/g, " ");
  }
  return out.replace(/[([].*$/, " ").replace(/[)\]]/g, " ");
}

/**
 * The first few ingredients in plain words, or [] when the list isn't in English.
 * Stops at one it can't name instead of skipping it: the text says "first ingredients",
 * so the second one must never pass for the first.
 */
export function firstIngredients(ingredients: string | undefined, count = 3): string[] {
  if (!ingredients?.trim() || languageOf(ingredients) === "other") return [];
  const list = parseProductIngredientList(ingredients) ?? [];
  const out: string[] = [];
  for (const raw of list) {
    const clean = withoutBrackets(raw)
      .replace(/\b(?:contains\s+)?(?:less than\s+)?\d+(?:[.,]\d+)?\s*%\s*(?:or less\s*)?of\b(?:\s+each of\b)?(?:\s+the following\b)?/gi, " ")
      .replace(/\d+(?:[.,]\d+)?\s*%/g, " ")
      .replace(/[*_:.]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^(?:contains|ingredients|made (?:with|from)(?: smiles and)?|and)\s+/i, "")
      .toLowerCase();
    if (!clean) continue;
    if (clean.length > 45 || /\d/.test(clean)) break;
    if (!out.includes(clean)) out.push(clean);
    if (out.length >= count) break;
  }
  return out;
}

type Issue = "trigger" | "sugar" | "sodium" | "satfat" | "additives" | "seedOil" | "processed" | "sweetener" | "fodmap" | "none";

/** The main thing wrong with it, in the order the verdict names reasons. */
function mainIssue(flags: HealthFlag[]): Issue {
  for (const f of [...flags.filter((x) => x.name.startsWith("Matches your trigger")), ...flags]) {
    if (f.dotColor === "green") continue;
    if (f.name.startsWith("Matches your trigger")) return "trigger";
    if (f.name === "Blood sugar spike risk" || f.name === "Added sugars" || f.name === "Energy crash risk") return "sugar";
    if (f.name === "High sodium" || f.name === "Processed meat / nitrites") return "sodium";
    if (f.name === "Gut barrier risk" || f.name === "Artificial colors" || f.name === "Preservatives") return "additives";
    if (f.name === "Inflammatory seed oils") return "seedOil";
    if (f.name === "Artificial sweeteners") return "sweetener";
    if (f.name === "Ultra-processed") return "processed";
    if (f.name.startsWith("FODMAP") || f.name.startsWith("May worsen bloating")) return "fodmap";
  }
  return "none";
}

/** "milk" → "dairy-free". */
function freeOf(trigger: string): string {
  const t = trigger.toLowerCase();
  if (/milk|dairy|lactose/.test(t)) return "dairy-free";
  if (/gluten|wheat/.test(t)) return "gluten-free";
  if (/peanut/.test(t)) return "peanut-free";
  if (/tree nut|nut/.test(t)) return "nut-free";
  if (/soy/.test(t)) return "soy-free";
  if (/egg/.test(t)) return "egg-free";
  return `${t}-free`;
}

/** Sentence 2: what the label actually says. Null when there's nothing specific to say. */
function evidence(p: DescriptionProduct, score: number, issue: Issue): string | null {
  const a = labelAmounts(p);
  const per100 = a.per100;
  const use = a.serving ?? per100;
  const grams = a.servingGrams ? Math.round(a.servingGrams) : undefined;
  const u = a.unit === "ml" ? "ml" : "g";
  const subject = !a.serving
    ? `Every 100 ${u}`
    : grams
      ? a.servingWord
        ? `One ${a.servingWord} (${grams} ${u})`
        : `A ${grams} ${u} serving`
      : "One serving";
  const facts: string[] = [];
  const good = score >= SCORE_TIER_BREAKS.good;

  const sugar = num(use.sugar_g);
  const sugar100 = num(per100.sugar_g);
  const fiber = num(use.fiber_g);
  const protein = num(use.protein_g);
  const sodium = num(use.sodium_mg);
  const sodium100 = num(per100.sodium_mg);
  const satFat = num(use.saturated_fat_g);
  const satFat100 = num(per100.saturated_fat_g);

  const sugarFact = () => {
    if (sugar === undefined || sugar < 1) return null;
    const tsp = Math.round(sugar / 4);
    return tsp >= 1 ? `${g(sugar)} of sugar (about ${tsp} teaspoon${tsp === 1 ? "" : "s"})` : `${g(sugar)} of sugar`;
  };
  const sodiumFact = () => (sodium !== undefined && sodium >= 50 ? `${Math.round(sodium)} mg of sodium` : null);
  const satFatFact = () => (satFat !== undefined && satFat >= 1 ? `${g(satFat)} of saturated fat` : null);
  const fiberFact = () => (fiber !== undefined && fiber >= 1 ? `${g(fiber)} of fiber` : null);
  const proteinFact = () => (protein !== undefined && protein >= 3 ? `${g(protein)} of protein` : null);

  const push = (f: string | null) => {
    if (f && !facts.includes(f) && facts.length < 2) facts.push(f);
  };

  if (good) {
    push(fiberFact());
    push(proteinFact());
    // Not when the verdict just flagged sugar or refined carbs: it would read as a contradiction.
    if (issue !== "sugar" && sugar100 !== undefined && sugar100 <= 5 && sugar !== undefined) push(`just ${g(sugar)} of sugar`);
  } else {
    if (issue === "sugar" || (sugar100 ?? 0) >= 15) push(sugarFact());
    if (issue === "sodium" || (sodium100 ?? 0) >= 600) push(sodiumFact());
    if (issue === "satfat" || (satFat100 ?? 0) >= 8) push(satFatFact());
    if (facts.length < 2 && (sugar100 ?? 0) >= 10) push(sugarFact());
    if (facts.length === 1 && fiber !== undefined && fiber < 1 && issue === "sugar") push("almost no fiber to slow it down");
    // Nothing striking yet: salt or saturated fat if there's a fair amount.
    if (facts.length === 0 && (sodium100 ?? 0) >= 400) push(sodiumFact());
    if (facts.length === 0 && (satFat100 ?? 0) >= 4) push(satFatFact());
  }

  // Ingredients: name what the trouble is made of, or how simple a good one is.
  const text = p.ingredients ?? "";
  const first = firstIngredients(text);
  let ingredientPart: string | null = null;
  if (!good && (issue === "additives" || issue === "sweetener" || issue === "processed")) {
    const additives = detectAdditives(text).items
      .filter((x) => x.category !== "other")
      .map((x) => x.name.toLowerCase())
      .slice(0, 2);
    if (additives.length) ingredientPart = `it lists ${join(additives)}`;
  }
  if (!ingredientPart && !good && issue === "seedOil") {
    const oil = detectSeedOils(text)[0]?.toLowerCase();
    // The first ingredients say it better when the oil is one of them.
    if (oil && !first.some((x) => x.includes(oil.split(" ")[0]))) ingredientPart = `it's made with ${oil}`;
  }
  if (!ingredientPart && first.length >= 2) {
    const all = parseProductIngredientList(text)?.length ?? 0;
    ingredientPart =
      good && all > 0 && all <= 5
        ? `it has just ${all} ingredient${all === 1 ? "" : "s"}, starting with ${join(first)}`
        : `its first ingredients are ${join(first)}`;
  }

  if (facts.length && ingredientPart) return `${subject} has ${join(facts)}, and ${ingredientPart}.`;
  if (facts.length) return `${subject} has ${join(facts)}.`;
  if (ingredientPart) return `${ingredientPart.charAt(0).toUpperCase()}${ingredientPart.slice(1)}.`;
  return null;
}

/** Sentence 3: what to do about it. */
function advice(score: number, issue: Issue, flags: HealthFlag[]): string {
  const trigger = flags.map((f) => /^Matches your trigger \((.+)\)$/.exec(f.name)?.[1]).find(Boolean);
  if (trigger) return `A ${freeOf(trigger)} option is the safer pick for you.`;
  if (score >= SCORE_TIER_BREAKS.great) return "An easy everyday pick.";
  if (score >= SCORE_TIER_BREAKS.good) {
    if (issue === "sugar") return "Fine most days; just keep an eye on the portion.";
    if (issue === "fodmap") return "Fine most days; start with a small portion if it tends to bloat you.";
    return "A solid choice for most days.";
  }
  const sometimes = score >= SCORE_TIER_BREAKS.okay ? "Fine now and then" : "Best kept as an occasional treat";
  switch (issue) {
    case "sugar":
      return score >= SCORE_TIER_BREAKS.okay
        ? `${sometimes}; having it with protein or fiber slows the blood-sugar rise.`
        : `${sometimes}, not a daily snack; a lower-sugar swap is worth a look.`;
    case "sodium":
      return `${sometimes}; keep the rest of the day lower in salt.`;
    case "satfat":
      return `${sometimes}; a smaller portion goes a long way.`;
    case "additives":
    case "processed":
      return `${sometimes}; a version with a shorter ingredient list is easier on your gut.`;
    case "sweetener":
      return `${sometimes}; if sweeteners leave you gassy, try an unsweetened version.`;
    case "seedOil":
      return `${sometimes}; look for one made with olive oil or butter instead.`;
    case "fodmap":
      return `${sometimes}; start with a small portion if it tends to bloat you.`;
    default:
      return score >= SCORE_TIER_BREAKS.okay ? "Fine now and then." : "Best kept as an occasional treat.";
  }
}

export function buildScanDescription(input: {
  score: number;
  flags: HealthFlag[];
  adjustments?: UserAdjustment[];
  product: DescriptionProduct;
}): string {
  const { score, flags, product } = input;
  const verdict = buildVerdict({ score, flags, adjustments: input.adjustments, productName: product.name });
  // Plain water needs no numbers or advice.
  if (/: plain water\.$/.test(verdict)) return verdict;
  const issue = mainIssue(flags);
  const parts = [verdict, evidence(product, score, issue), advice(score, issue, flags)].filter((s): s is string => !!s);
  return parts.join(" ");
}
