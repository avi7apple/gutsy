/**
 * The one-line verdict on the scan card, written from the Gutsy score and the
 * same rule-based health flags the card lists under it. No AI.
 *
 * Built only from flags that are already shown, so the sentence never says
 * something the card doesn't back up. Speculative flags (pesticides, heavy
 * metals, microplastics, endocrine disruptors) are listed on the card but never
 * lead the verdict.
 */
import { SCORE_TIER_BREAKS } from "@/lib/scan-result/score-tiers";
import type { UserAdjustment } from "@/lib/scoring-engine";
import type { HealthFlag } from "@/types/product-scan";

const RISK_CLAUSE: Record<string, string> = {
  "Ultra-processed": "it's ultra-processed",
  "Blood sugar spike risk": "it's heavy on sugar or refined carbs",
  "Inflammatory seed oils": "it's made with refined seed oils",
  "Gut barrier risk": "it has emulsifiers or other additives Gutsy flags for the gut",
  "Artificial sweeteners": "it has artificial sweeteners",
  "Energy crash risk": "it's likely to give a quick rise and dip in energy",
  "High sodium": "it's high in sodium",
  "FODMAP / fermentable load": "it has fermentable carbs that bloat some people",
  "Processed meat / nitrites": "it's a nitrite-cured processed meat",
  "Artificial colors": "it has artificial colors",
  "Added sugars": "it has added sugars",
  "Low fiber": "it has little fiber",
  Preservatives: "it has preservatives",
  "Acidic beverage": "it's an acidic drink",
  "Skin stressors": "it has ingredients that can upset sensitive skin",
  "Skin stressors (for you)": "it has ingredients that can upset your skin",
  "May worsen bloating": "it may leave you bloated",
  "May worsen bloating (for you)": "it may leave you bloated",
};

const BENEFIT_CLAUSE: Record<string, string> = {
  "Probiotic-rich": "it has live cultures",
  "High fiber": "it's high in fiber",
  "Good fiber content": "it has a good amount of fiber",
  "Mostly real food": "it's mostly real food",
  "Low additive load": "it has few additives",
  "Supports digestion": "it's easy on digestion",
};

/** Never the lead reason: shown on the card, but too uncertain to headline. */
const NOT_A_LEAD = /pesticide|heavy metal|microplastic|endocrine|^allergen present$/i;

function opener(score: number): string {
  if (score >= SCORE_TIER_BREAKS.great) return "A great pick";
  if (score >= SCORE_TIER_BREAKS.good) return "A good pick";
  if (score >= SCORE_TIER_BREAKS.okay) return "An okay pick";
  if (score >= 20) return "A poor pick";
  return "Best avoided";
}

function riskClause(flag: HealthFlag): string | null {
  if (NOT_A_LEAD.test(flag.name)) return null;
  const trigger = /^Matches your trigger \((.+)\)$/.exec(flag.name);
  if (trigger) return `it contains ${trigger[1].toLowerCase()} (one of your triggers)`;
  return RISK_CLAUSE[flag.name] ?? null;
}

function join(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

export function buildVerdict(input: {
  score: number;
  flags: HealthFlag[];
  /** Profile rules that lowered the score for this user. */
  adjustments?: UserAdjustment[];
  productName?: string;
}): string {
  const { score, flags } = input;
  // Plain water: "mostly real food" and the like read oddly; say what it is.
  const water = /^(?:[\w' -]*\s)?(?:spring|purified|mineral|drinking|bottled|alkaline|artesian)?\s*water$/i.test(
    (input.productName ?? "").trim(),
  );
  const recall = flags.some((f) => f.name === "Active recall");
  // A personal trigger always leads: it's the most useful thing to say to this user.
  const ordered = [...flags.filter((f) => f.name.startsWith("Matches your trigger")), ...flags];
  const risks = [...new Set(ordered.filter((f) => f.dotColor !== "green").map(riskClause).filter((c): c is string => !!c))];
  const benefits = [...new Set(flags.filter((f) => f.dotColor === "green").map((f) => BENEFIT_CLAUSE[f.name]).filter((c): c is string => !!c))];

  const good = score >= SCORE_TIER_BREAKS.good;
  const lead = good ? benefits.slice(0, 2) : risks.slice(0, 2);
  const counter = good ? risks[0] : benefits[0];

  let sentence = opener(score);
  if (water && score >= SCORE_TIER_BREAKS.good) {
    sentence += ": plain water";
  } else if (lead.length) {
    sentence += `: ${join(lead)}`;
    if (counter) sentence += `, though ${counter}`;
  } else if (counter) {
    sentence += ` overall, though ${counter}`;
  } else {
    sentence += " based on its ingredients and nutrition";
  }
  sentence += ".";

  const mine = (input.adjustments ?? []).find((a) => a.gut > 0);
  if (mine && !flags.some((f) => f.name.startsWith("Matches your trigger"))) {
    sentence += " Gutsy scored it lower for you because of your answers in setup.";
  }
  if (recall) sentence = `It has an open FDA recall: check the lot before eating it. ${sentence}`;
  return sentence;
}
