/**
 * The facts the AI scan summary may use, and the checks its reply must pass.
 * Pure (no storage, no network) so tests and the insight builder can import it.
 * See lib/ai-scan-summary.ts.
 */
import { firstIngredients, labelAmounts, type DescriptionProduct } from "@/lib/scan-description";
import { SCORE_TIER_BREAKS } from "@/lib/scan-result/score-tiers";
import type { UserAdjustment } from "@/lib/scoring-engine";
import type { HealthFlag, SummaryFacts } from "@/types/product-scan";

const MAX_WORDS = 62;

/** Plain words for onboarding answer ids ("fodmap" → "high-FODMAP foods"). */
const ANSWER_WORDS: Record<string, string> = {
  treenuts: "tree nuts",
  fodmap: "high-FODMAP foods",
  sweeteners: "artificial sweeteners",
  gums: "gums and emulsifiers",
  ibs: "a sensitive gut",
};


// ── Facts ────────────────────────────────────────────────────────────────────

function amount(v: number): string {
  if (v >= 10) return String(Math.round(v));
  return String(Math.round(v * 10) / 10);
}

/** The compact facts block the AI may use, built from the same data as the rule text. */
export function buildSummaryFacts(input: {
  product: DescriptionProduct & { brand?: string };
  flags: HealthFlag[];
  /** The Gutsy score, shown to the AI only as its tier word. */
  score?: number;
  adjustments?: UserAdjustment[];
  goal?: string | null;
  ruleText: string;
}): SummaryFacts {
  const { product, flags, ruleText } = input;
  const lines: string[] = [];
  lines.push(`Product: ${product.name ?? "Unknown"}${product.brand ? ` by ${product.brand}` : ""}`);

  if (input.score !== undefined) {
    const tier =
      input.score >= SCORE_TIER_BREAKS.great ? "Great" : input.score >= SCORE_TIER_BREAKS.good ? "Good" : input.score >= SCORE_TIER_BREAKS.okay ? "Okay" : "Poor";
    lines.push(`Overall rating: ${tier}`);
  }

  const a = labelAmounts(product);
  const useServing = !!a.serving && !!a.servingGrams;
  const n = useServing ? a.serving! : a.per100;
  const basis = useServing
    ? `per ${a.servingWord ?? "serving"} (${amount(a.servingGrams!)} ${a.unit})`
    : `per 100 ${a.unit}`;
  const parts: string[] = [];
  if (n.calories !== undefined) parts.push(`${amount(n.calories)} calories`);
  if (n.sugar_g !== undefined) parts.push(`${amount(n.sugar_g)} g sugar`);
  if (n.sodium_mg !== undefined) parts.push(`${amount(n.sodium_mg)} mg sodium`);
  if (n.saturated_fat_g !== undefined) parts.push(`${amount(n.saturated_fat_g)} g saturated fat`);
  if (n.fiber_g !== undefined) parts.push(`${amount(n.fiber_g)} g fiber`);
  if (n.protein_g !== undefined) parts.push(`${amount(n.protein_g)} g protein`);
  if (parts.length) lines.push(`Label ${basis}: ${parts.join(", ")}`);

  const first = firstIngredients(product.ingredients, 5);
  if (first.length) lines.push(`First ingredients: ${first.join(", ")}`);

  const concerns = flags.filter((f) => f.dotColor !== "green").slice(0, 5);
  const good = flags.filter((f) => f.dotColor === "green").slice(0, 3);
  // Names only: the flag details are generic template text with medical-sounding wording.
  const flagLine = (f: HealthFlag) => f.name;
  if (concerns.length) lines.push(`Concerns: ${concerns.map(flagLine).join("; ")}`);
  if (good.length) lines.push(`Positives: ${good.map(flagLine).join("; ")}`);

  const adj = input.adjustments ?? [];
  if (adj.length) {
    lines.push(
      `Clashes with this user's answers: ${adj.map((x) => `${x.matched} (they listed ${ANSWER_WORDS[x.answer] ?? x.answer} as ${x.kind === "allergy" ? "an allergy" : "a sensitivity"})`).join("; ")}`,
    );
  }
  if (input.goal) lines.push(`User's goal: ${input.goal}`);
  lines.push(`Current description: ${ruleText}`);

  return { v: 1, ruleText, text: lines.join("\n") };
}

// ── Checks ───────────────────────────────────────────────────────────────────

// Disease and medical-claim words. "treat" alone is allowed ("an occasional treat").
const BANNED =
  /\b(cures?|curing|prevents?|preventing|treatment|to treat|heals?|disease|cancer|carcinogen\w*|diabet\w*|obes\w*|heart attack|stroke|alzheimer\w*|dementia|toxic|toxins?|poison\w*|detox\w*|deadly|kills?|lethal|clinically|proven|guarantee\w*|miracle|superfood|cardiovascular|intestinal permeability|leaky gut|immune|hormon\w*)\b/i;

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, twenty: 20, half: 0.5,
};

function numbersIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/\d+(?:[.,]\d+)?/g)) out.push(Number(m[0].replace(",", ".")));
  for (const m of text.toLowerCase().matchAll(/\b[a-z]+\b/g)) {
    const v = WORD_NUMBERS[m[0]];
    if (v !== undefined) out.push(v);
  }
  return out;
}

/** The cleaned reply, or null when it breaks a rule. Exported for tests. */
export function checkSummary(raw: string, facts: SummaryFacts): string | null {
  let text = raw.trim().replace(/^["'“]+|["'”]+$/g, "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  if (/[*#_`>\[\]{}]|^\s*[-•]/.test(text)) return null;
  if (/!/.test(text)) return null;
  if (BANNED.test(text)) return null;

  const sentences = text.split(/(?<=[.?])\s+/).filter((s) => s.trim());
  if (sentences.length < 2 || sentences.length > 3) return null;
  const words = text.split(/\s+/).length;
  if (words < 15 || words > MAX_WORDS) return null;
  if (!/[.?]$/.test(text)) return null;

  // Every number must come from the facts ("a" / "one" are fine as plain words).
  const allowed = new Set(numbersIn(facts.text));
  for (const v of numbersIn(text)) {
    if (v === 1 || allowed.has(v)) continue;
    return null;
  }
  text = text.replace(/\s+([.,?])/g, "$1");
  return text;
}
