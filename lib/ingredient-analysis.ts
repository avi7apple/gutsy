/**
 * Ingredient analysis for scan result Ingredients tab.
 * Calls Groq to normalize raw ingredient strings and return display names + health impact + whyMatters.
 */

import type { OnboardingProfile } from "@/lib/onboarding-storage";
import {
  ingredientLabelNeedsLlmNormalize,
  ingredientTokenNeedsEnglishNormalization,
  stripIngredientMarkup,
  translateIngredientList,
  translateIngredientToken,
} from "@/lib/ingredient-normalize";
import { enrichIngredientCopy, getStapleWhatItIs } from "@/lib/ingredient-staple-copy";
import { splitOutBromate } from "@/lib/bromate";
import { lookupAdditiveProfile } from "@/lib/additive-profiles";
import { fallbackKey, getIngredientFallbacks } from "@/lib/ingredient-library/fallback";
import {
  INGREDIENT_DB,
  isKnownInert,
  matchIngredientDbEntry,
  type IngredientDbEntry,
  type IngredientImpact,
  type IngredientTier,
} from "@/lib/ingredient-db";

import { fetchGroqChat, GROQ_TEXT_MODEL, isGroqAvailable } from "@/lib/groq-client";
import { isNotAnIngredient, lookupIngredient, type IngredientLibraryEntry } from "@/lib/ingredient-library";
import { splitOilBlend } from "@/lib/seed-oils";
import { INGREDIENT_TEXT_SOURCE } from "@/lib/ingredient-library/config";
import type { RegulatoryStatus } from "@/types/product-scan";

const REQUEST_TIMEOUT_MS = 12_000;

export type { IngredientImpact, IngredientTier };

export interface AnalyzedIngredient {
  displayName: string;
  impact: IngredientImpact;
  whyMatters: string;
  /** Identity + how it is sourced/made/processed — no health claims. */
  whatItIs?: string;
  concerns?: string[];
  positives?: string[];
  tier?: IngredientTier;
  estimatedGrams?: number;
  /** One line on regulatory status or typical exposure (from the ingredient library). */
  riskContext?: string;
  /** Regulatory status rows (from the ingredient library). */
  regulatoryStatus?: RegulatoryStatus[];
}

export interface IngredientAnalysisResult {
  items: AnalyzedIngredient[];
  redCount: number;
  yellowCount: number;
  greenCount: number;
  tierCounts?: {
    main: number;
    supporting: number;
    micro: number;
  };
}

const JSON_SCHEMA = `You are a holistic food health analyst. Given raw ingredients from a food label, return JSON: {"items":[...]}.

Input may be Norwegian, German, French, Spanish, Italian, Dutch, Portuguese, or Polish — normalize names to English title case (e.g. Pâte de cacao → Cocoa Mass, Zucker → Sugar).

For each meaningful ingredient (skip duplicate water/salt entries), each item has:
- displayName (string): clean label name, title case.
- impact (string): "negative" | "moderate" | "positive" | "neutral".
- whatItIs (string): REQUIRED 2–3 sentences (min 40 words). Identity, source, how made/processed, food function. NO health claims. Never say only "used in processed foods".
- concerns (string array): REQUIRED 2–4 health risk bullets when impact is negative or moderate. Include gut/digestion when relevant.
- positives (string array): REQUIRED 2–3 bullets for EVERY ingredient including negative impact. Honest upsides: energy, flavor, GRAS status, functional role, typical-portion safety.
- whyMatters (string): ONE bridging sentence summarizing why this matters in this product (legacy field — do not repeat bullets verbatim).
- tier (string, optional): "main" | "supporting" | "micro".

FIELD RULES: whatItIs = chemistry/source/process only. concerns = health downsides. positives = health upsides. No sentence may appear in more than one field.

ULTRA-PROCESSED CONTEXT (sodas, energy drinks, candy, chips): added sugar, glucose, syrups, caffeine, taurine, phosphoric/citric acid, preservatives, artificial colors/flavors, and fortifying vitamins are "negative" or "moderate" — never "positive". Carbonated water alone may be "moderate". Whole-food "positive" ratings are rare in these products.

NEUTRAL RULE: "neutral" is RESERVED for genuinely inert substances only (water, nitrogen, packaging gases). Every other ingredient has a physiological effect and must be rated "positive", "moderate", or "negative". Emulsifiers, thickeners, acids, starches, oils, and all additives are at least "moderate". If you do not recognize an ingredient, rate it "moderate" and note the limited data — never "neutral".

EXAMPLE for Sugar:
whatItIs: "Sucrose is a disaccharide refined from sugar cane or sugar beets through crushing, juicing, clarification, and crystallization. The crystals dissolve readily in seasoning blends. In instant noodles it sweetens the broth and balances salt and umami."
concerns: ["Spikes blood glucose and insulin when eaten in large portions", "Frequent intake linked to weight gain and metabolic strain"]
positives: ["Provides fast carbohydrate energy in modest amounts", "Improves flavor balance in savory seasoning blends", "GRAS-approved for food use worldwide"]

Valid JSON only, no markdown.`;

export function enrichWhyMatters(displayName: string, impact: IngredientImpact, rawWhy: string): string {
  const text = rawWhy.trim() || "Relevant to overall health.";
  return text.length > 300 ? text.slice(0, 297).trimEnd() + "..." : text;
}

function extractJsonFromText(text: string): string {
  const trimmed = text.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return trimmed;
  return trimmed.slice(start, end + 1);
}

function repairJson(jsonStr: string): string {
  let out = jsonStr.replace(/,(\s*[}\]])/g, "$1").replace(/,(\s*),/g, ",");
  let i = 0;
  let result = "";
  while (i < out.length) {
    if (out[i] === '"') {
      result += '"';
      i++;
      while (i < out.length) {
        if (out[i] === "\\") {
          result += out[i] + (out[i + 1] ?? "");
          i += 2;
          continue;
        }
        if (out[i] === '"') {
          result += '"';
          i++;
          break;
        }
        if (out[i] === "\n") {
          result += "\\n";
          i++;
          continue;
        }
        if (out[i] === "\r") {
          result += out[i + 1] === "\n" ? "\\r\\n" : "\\r";
          i += out[i + 1] === "\n" ? 2 : 1;
          continue;
        }
        result += out[i];
        i++;
      }
      continue;
    }
    result += out[i];
    i++;
  }
  return result.length ? result : out;
}

function safeParse<T>(text: string): T | null {
  const jsonStr = extractJsonFromText(text);
  try {
    return JSON.parse(jsonStr) as T;
  } catch {
    try {
      return JSON.parse(repairJson(jsonStr)) as T;
    } catch {
      return null;
    }
  }
}

function normalizeImpact(s: unknown): IngredientImpact {
  if (s === "negative" || s === "moderate" || s === "positive" || s === "neutral") return s;
  const str = String(s).toLowerCase();
  if (
    str.includes("negative") ||
    str.includes("bad") ||
    str.includes("red") ||
    str.includes("harm") ||
    str.includes("avoid")
  ) {
    return "negative";
  }
  if (
    str.includes("moderate") ||
    str.includes("caution") ||
    str.includes("yellow") ||
    str.includes("warning") ||
    str.includes("mixed")
  ) {
    return "moderate";
  }
  if (str.includes("neutral")) {
    // "Neutral" must be earned — only genuinely inert substances keep it,
    // enforced by the isKnownInert() post-check at the call site.
    return "neutral";
  }
  if (str.includes("unknown") || str.includes("unclear")) {
    return "moderate";
  }
  if (str.includes("positive") || str.includes("good") || str.includes("green") || str.includes("benefit")) {
    return "positive";
  }
  return "moderate";
}

/** Neutral is reserved for genuinely inert substances (water, nitrogen). */
function enforceInertOnlyNeutral(impact: IngredientImpact, displayName: string): IngredientImpact {
  if (impact !== "neutral") return impact;
  return isKnownInert(displayName) ? "neutral" : "moderate";
}

function normalizeTier(s: unknown): IngredientTier | undefined {
  if (s === "main" || s === "supporting" || s === "micro") return s;
  const str = String(s ?? "").toLowerCase();
  if (str.includes("main") || str.includes("primary")) return "main";
  if (str.includes("support") || str.includes("secondary") || str.includes("medium")) return "supporting";
  if (str.includes("micro") || str.includes("trace") || str.includes("minor")) return "micro";
  return undefined;
}

function toTitleCase(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .replace(/\s+/g, " ");
}

// ---------------------------------------------------------------------------
// Rule-based ingredient classification lives in lib/ingredient-db/ —
// ~420 pattern entries with graded risk levels, shared with the scoring
// engine. PatternEntry is kept as a type alias for backward compatibility.
// ---------------------------------------------------------------------------

export type PatternEntry = IngredientDbEntry;

const VITAMIN_MINERAL_RE =
  /\bvitamin\b|\bniacin|riboflavin|thiamin|folate|folic acid|biotin|pantothen|pyridoxine|cyanocobalamin|ascorbic acid|tocopherol|cholecalciferol|calcium (?:carbonate|citrate|phosphate|pantothenate)|ferrous|\biron\b|\bzinc\b|selenium|manganese|\bcopper\b|chromium|molybdenum|potassium iodide|potassium chloride|magnesium (?:oxide|citrate|phosphate)/i;

const ULTRA_PROCESSED_PRODUCT_RE =
  /\b(chip|chips|doritos|cheetos|cookie|cookies|candy|chocolate|chocolat|cioccolato|schokolade|chocolade|confection|lindt|hershey|ghirardelli|ferrero|cadbury|milka|toblerone|nestle|kit\s*kat|snickers|truffle|praline|fudge|brownie|soda|cola|coke|pepsi|sprite|fanta|lemonade|energy drink|red bull|monster|rockstar|celsius|bang|instant noodle|ramen|buldak|shin)\b/i;

function isUltraProcessedProductName(productName?: string): boolean {
  if (!productName?.trim()) return false;
  return ULTRA_PROCESSED_PRODUCT_RE.test(productName.toLowerCase());
}

function impactRank(impact: IngredientImpact): number {
  if (impact === "negative") return 0;
  if (impact === "moderate") return 1;
  if (impact === "neutral") return 2;
  return 3;
}

function matchIngredientPattern(raw: string): PatternEntry | null {
  const translated = translateIngredientToken(stripIngredientMarkup(raw));
  const matchText = translated.toLowerCase().replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ");
  const whole = matchIngredientDbEntry(matchText);
  // "Enriched flour (wheat flour, niacin, thiamin…)" is flour, not thiamin: the name
  // before the list wins, unless something inside the list is rated worse.
  const open = matchText.indexOf("(");
  if (whole && open > 0 && matchText.indexOf(",", open) > 0) {
    const head = matchIngredientDbEntry(matchText.slice(0, open).trim());
    if (head && impactRank(head.impact) <= impactRank(whole.impact)) return head;
  }
  return whole;
}

type IngredientNames = { text: string; rule?: string; library?: string };
const namesCache = new Map<string, IngredientNames>();

/** The names one ingredient goes by: as written, in the rules, and in the library. */
function ingredientNames(raw: string): IngredientNames {
  const hit = namesCache.get(raw);
  if (hit) return hit;
  const names: IngredientNames = {
    text: stripIngredientMarkup(raw).toLowerCase().replace(/\s+/g, " ").trim(),
    rule: matchIngredientPattern(raw)?.displayName.toLowerCase(),
    library: lookupIngredient(raw)?.name.toLowerCase(),
  };
  if (namesCache.size > 2000) namesCache.clear();
  namesCache.set(raw, names);
  return names;
}

/**
 * True when two names mean the same ingredient: "Yellow 6 (Sunset Yellow)" and
 * "Sunset Yellow FCF", "Cornstarch" and "Corn Starch". Two specific foods that only
 * share a group name ("Strawberry" and "Blueberry", both "Berries") are not the same.
 */
export function isSameIngredient(a: string, b: string): boolean {
  const x = ingredientNames(a);
  const y = ingredientNames(b);
  if (!x.text || !y.text) return false;
  if (x.text === y.text) return true;
  if (x.library && (x.library === y.library || x.library === y.text)) return true;
  if (y.library && y.library === x.text) return true;
  return (x.rule !== undefined && x.rule === y.text) || (y.rule !== undefined && y.rule === x.text);
}

function nameWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 ? w.replace(/ies$/, "y").replace(/s$/, "") : w));
}

/** Of several names for one ingredient, the one closest to what the label says. */
function closestToLabel(label: string, names: string[]): string {
  const open = label.search(/[([]/);
  const printed = new Set(nameWords(open > 0 ? label.slice(0, open) : label));
  let best = names[0];
  let bestShared = 0;
  for (const name of names) {
    const words = nameWords(name);
    const shared = words.filter((w) => printed.has(w)).length;
    if (shared > bestShared) {
      best = name;
      bestShared = shared;
    }
  }
  return best;
}

function isClearlyBeneficialWholeFood(name: string): boolean {
  const match = matchIngredientPattern(name);
  return match?.impact === "positive";
}

/** English display name for a raw or translated ingredient token. */
export function englishIngredientDisplayName(raw: string): string {
  const match = matchIngredientPattern(raw);
  if (match) return match.displayName;
  return cleanIngredientName(translateIngredientToken(raw));
}

function cleanIngredientName(raw: string): string {
  return toTitleCase(
    stripIngredientMarkup(raw)
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/\([^)]{0,80}\)/g, " ")
      .replace(/\b\d+(?:\.\d+)?\s*%?\b/g, " ")
      .replace(/[*†‡]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/**
 * Deterministic, offline ingredient classifier. Used as both a fallback when
 * the AI analysis fails and as an augmentation pass to catch high-impact
 * ingredients the AI may have missed or soft-pedalled. Never throws.
 */
export function ruleBasedAnalyzeIngredients(
  ingredients: string[],
  productName?: string
): IngredientAnalysisResult {
  const cleaned = ingredients
    .map((s) => (typeof s === "string" ? s.trim() : ""))
    .filter((s) => s.length > 0 && !/^(?:contains|ingredients?)\s*:/i.test(s));

  const emptyResult: IngredientAnalysisResult = {
    items: [],
    redCount: 0,
    yellowCount: 0,
    greenCount: 0,
    tierCounts: { main: 0, supporting: 0, micro: 0 },
  };
  if (cleaned.length === 0) return emptyResult;

  const seen = new Map<string, AnalyzedIngredient>();

  cleaned.forEach((raw, index) => {
    const translated = translateIngredientToken(stripIngredientMarkup(raw));
    const lower = translated.toLowerCase();
    const matchText = lower.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ");

    const matched = matchIngredientPattern(raw);

    if (matched) {
      const key = matched.displayName.toLowerCase();
      if (seen.has(key)) return;
      // Position-aware tier promotion/demotion so mains stay first.
      let tier: IngredientTier = matched.tier;
      if (index < 3 && tier === "supporting") tier = "main";
      else if (index > 10 && tier === "main") tier = "supporting";
      seen.set(key, {
        displayName: matched.displayName,
        impact: matched.impact,
        whyMatters: enrichWhyMatters(matched.displayName, matched.impact, matched.why),
        tier,
      });
      return;
    }

    // Unknown ingredient fallback — never default to beneficial.
    const name = cleanIngredientName(translated);
    if (!name || name.length < 2) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;

    const ultraProcessed = isUltraProcessedProductName(productName);

    if (VITAMIN_MINERAL_RE.test(lower)) {
      seen.set(key, {
        displayName: name,
        impact: ultraProcessed ? "moderate" : "positive",
        whyMatters: enrichWhyMatters(
          name,
          ultraProcessed ? "moderate" : "positive",
          ultraProcessed
            ? "Fortifying vitamin or mineral added to an ultra-processed product; doses may exceed dietary needs and mainly signal engineered formulation."
            : "Added vitamin or mineral that supports general nutritional needs; impact depends on dose and your overall diet.",
        ),
        tier: "micro",
      });
      return;
    }

    // Unknown ingredients are never "neutral" — anything with a physiological
    // effect gets at least "moderate" until it's in the database.
    seen.set(key, {
      displayName: englishIngredientDisplayName(raw),
      impact: "moderate",
      whyMatters: enrichWhyMatters(
        name,
        "moderate",
        ultraProcessed
          ? "Unrecognized ingredient in an ultra-processed product; treat with caution until you know what it is."
          : "Limited public data for this ingredient — treated with caution until verified.",
      ),
      tier: index < 3 ? "main" : index < 8 ? "supporting" : "micro",
    });
  });

  const items = [...seen.values()];
  let redCount = 0;
  let yellowCount = 0;
  let greenCount = 0;
  const tierCounts = { main: 0, supporting: 0, micro: 0 };
  for (const it of items) {
    if (it.impact === "negative") redCount++;
    else if (it.impact === "moderate") yellowCount++;
    else if (it.impact === "positive") greenCount++;
    if (it.tier) tierCounts[it.tier]++;
  }
  return { items, redCount, yellowCount, greenCount, tierCounts };
}

function buildCounts(items: AnalyzedIngredient[]): IngredientAnalysisResult {
  let redCount = 0;
  let yellowCount = 0;
  let greenCount = 0;
  const tierCounts = { main: 0, supporting: 0, micro: 0 };
  for (const it of items) {
    if (it.impact === "negative") redCount++;
    else if (it.impact === "moderate") yellowCount++;
    else if (it.impact === "positive") greenCount++;
    if (it.tier) tierCounts[it.tier]++;
  }
  return { items, redCount, yellowCount, greenCount, tierCounts };
}

function findPatternForAiItem(item: AnalyzedIngredient, prepared: string[]): PatternEntry | null {
  const direct = matchIngredientPattern(item.displayName);
  if (direct) return direct;

  const itemLower = item.displayName.toLowerCase();
  for (const raw of prepared) {
    const cleaned = cleanIngredientName(translateIngredientToken(stripIngredientMarkup(raw)));
    if (!cleaned) continue;
    const cl = cleaned.toLowerCase();
    if (cl === itemLower || (cl.length > 3 && itemLower.length > 3 && (cl.includes(itemLower) || itemLower.includes(cl)))) {
      const match = matchIngredientPattern(raw);
      if (match) return match;
    }
  }
  return null;
}

function mergeAiWithRuleCorrections(
  aiItems: AnalyzedIngredient[],
  prepared: string[],
  productName?: string,
): AnalyzedIngredient[] {
  const ultraProcessed = isUltraProcessedProductName(productName);

  const corrected = aiItems.map((item) => {
    const pattern = findPatternForAiItem(item, prepared);

    if (pattern && impactRank(pattern.impact) < impactRank(item.impact)) {
      return {
        ...item,
        displayName: pattern.displayName,
        impact: pattern.impact,
        whyMatters: enrichWhyMatters(pattern.displayName, pattern.impact, pattern.why),
        tier: item.tier ?? pattern.tier,
      };
    }

    if (ultraProcessed && item.impact === "positive" && !isClearlyBeneficialWholeFood(item.displayName)) {
      return {
        ...item,
        impact: "moderate" as const,
        whyMatters: enrichWhyMatters(
          item.displayName,
          "moderate",
          "Common in ultra-processed drinks; frequent intake adds sugar, acidity, or stimulants that strain metabolic and digestive health.",
        ),
      };
    }

    return item;
  });

  if (
    ultraProcessed &&
    corrected.length >= 3 &&
    corrected.every((item) => item.impact === "positive")
  ) {
    return ruleBasedAnalyzeIngredients(prepared, productName).items;
  }

  const ruleResult = ruleBasedAnalyzeIngredients(prepared, productName);
  const aiNames = new Set(corrected.map((i) => i.displayName.toLowerCase()));
  const additions = ruleResult.items.filter(
    (r) => r.impact !== "positive" && !aiNames.has(r.displayName.toLowerCase()),
  );

  const merged = additions.length > 0 ? [...corrected, ...additions] : corrected;
  const finalized = merged.map((item) => ({
    ...item,
    displayName: englishIngredientDisplayName(item.displayName),
    impact: enforceInertOnlyNeutral(item.impact, item.displayName),
  }));

  const hasRiskRated = finalized.some(
    (item) => item.impact === "negative" || item.impact === "moderate",
  );
  const ruleHasRiskRated = ruleResult.items.some(
    (item) => item.impact === "negative" || item.impact === "moderate",
  );
  if (!hasRiskRated && ruleHasRiskRated && finalized.length >= 2) {
    return ruleResult.items.map((item) => ({
      ...item,
      displayName: englishIngredientDisplayName(item.displayName),
    }));
  }

  return finalized;
}

/** Re-apply rule-based corrections to stored analysis (fixes cached scans on display). */
export function reconcileAnalysisItems(
  items: AnalyzedIngredient[],
  rawIngredients: string[] | undefined,
  productName?: string,
): AnalyzedIngredient[] {
  if (items.length === 0) return items;
  const label = (rawIngredients ?? []).map((s) => String(s)).flatMap(splitOutBromate).filter((s) => s.trim() && !isNotAnIngredient(s));
  if (label.length === 0) return oneRowEach(mergeAiWithRuleCorrections(items, items.map((i) => i.displayName), productName));

  // Items written from this label already follow the rules: pair each with its label
  // line, so the rules don't add the same ingredient again under another name.
  // A second record can repeat the flour's added vitamins as lines of their own.
  const prepared = translateIngredientList(label).flatMap(splitOilBlend).filter(
    (token, i, all) => !(VITAMIN_MINERAL_RE.test(token.toLowerCase()) && isInsideLabelLine(token, all.slice(0, i))),
  );
  const left = [...items];
  const rows = prepared.flatMap((token, i): AnalyzedIngredient[] => {
    const at = left.findIndex((item) => isSameIngredient(item.displayName, token));
    const rule = matchIngredientPattern(token);
    let item: AnalyzedIngredient | undefined;
    if (at >= 0) {
      [item] = left.splice(at, 1);
    } else {
      // The rules keep one item per group ("Berries"), so a second berry has none yet.
      item = libraryAnalyze([token], productName).result.items[0];
      if (!item) return [];
      if (i >= 3) item = { ...item, tier: rule?.tier ?? (i < 8 ? "supporting" : "micro") };
    }
    // On a tie the item keeps its own name: renamed, the display step would add it a second time.
    const names = [item.displayName, rule?.displayName, lookupIngredient(token)?.name].filter((n): n is string => Boolean(n));
    const displayName = closestToLabel(token, names);
    const impact = enforceInertOnlyNeutral(item.impact, displayName);
    if (rule && impactRank(rule.impact) < impactRank(impact)) {
      return [{ ...item, displayName, impact: rule.impact, whyMatters: enrichWhyMatters(displayName, rule.impact, rule.why) }];
    }
    return [{ ...item, displayName, impact }];
  });

  // Part of another line ("enriched flour (niacin, …)"): that line's row covers it, unless it's a risk.
  const extra = left.filter(
    (item) => item.impact === "negative" || !isInsideLabelLine(item.displayName, prepared),
  );
  // Items that match no label line (older AI scans renamed some) are checked as before.
  const rest = extra.length > 0 ? mergeAiWithRuleCorrections(extra, extra.map((item) => item.displayName), productName) : [];
  return oneRowEach([...rows, ...rest]);
}

/** True when an ingredient is only printed inside another line's brackets: "enriched flour (niacin, …)". */
export function isInsideLabelLine(name: string, label: string[]): boolean {
  return label.some((line) => {
    const open = line.search(/[([]/);
    if (open <= 0) return false;
    return line.slice(open).split(/[,;()[\]]+/).some((part) => part.trim() && isSameIngredient(name, part.trim()));
  });
}

/** Keeps the first row for each ingredient, at the more cautious of the ratings. */
function oneRowEach(items: AnalyzedIngredient[]): AnalyzedIngredient[] {
  const rows: AnalyzedIngredient[] = [];
  for (const item of items) {
    const at = rows.findIndex((row) => isSameIngredient(row.displayName, item.displayName));
    if (at < 0) rows.push(item);
    else if (impactRank(item.impact) < impactRank(rows[at].impact)) rows[at] = { ...item, displayName: rows[at].displayName };
  }
  return rows;
}

/**
 * Single Groq request. Throws on network/parse failure so the caller can
 * decide whether to retry or fall back.
 */
async function callGroqForIngredients(
  ingredients: string[],
  productName?: string
): Promise<AnalyzedIngredient[]> {
  const listText = ingredients.map((ing, i) => `${i + 1}. ${ing}`).join("\n");
  const userContent = productName
    ? `Product: ${productName}\n\nIngredients (raw from label):\n${listText}\n\nReturn the JSON object with "items" array as specified.`
    : `Ingredients (raw from label):\n${listText}\n\nReturn the JSON object with "items" array as specified.`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetchGroqChat(
      {
        model: GROQ_TEXT_MODEL,
        messages: [
          { role: "system", content: JSON_SCHEMA },
          { role: "user", content: userContent },
        ],
        max_tokens: 3800,
        temperature: 0.2,
        feature: "ingredients",
      },
      controller.signal,
    );
  } catch (fetchErr) {
    clearTimeout(timeout);
    const msg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
    if (msg.includes("aborted")) throw new Error("Request timed out.");
    throw fetchErr;
  }
  clearTimeout(timeout);

  let data: Record<string, unknown>;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new Error(`Groq returned invalid response (status ${res.status}).`);
  }

  if (!res.ok) {
    const errMsg =
      (data?.error as { message?: string })?.message ??
      (data?.error as { code?: string })?.code ??
      JSON.stringify(data);
    throw new Error(`Groq error ${res.status}: ${errMsg}`);
  }

  const rawContent = (data?.choices as Array<{ message?: { content?: string } }>)?.[0]?.message?.content;
  const content = typeof rawContent === "string" ? rawContent : "";

  const parsed = safeParse<{
    items?: Array<{
      displayName?: string;
      impact?: string;
      whyMatters?: string;
      whatItIs?: string;
      concerns?: string[];
      positives?: string[];
      tier?: string;
      estimatedGrams?: number;
    }>;
  }>(content);

  if (!parsed?.items || !Array.isArray(parsed.items)) return [];

  return parsed.items
    .filter((x) => x && (x.displayName ?? x.whyMatters ?? x.whatItIs))
    .map((x) => {
      const rawDisplayName = typeof x.displayName === "string" ? x.displayName.trim() || "Unknown" : "Unknown";
      const displayName = toTitleCase(rawDisplayName);
      const impact = enforceInertOnlyNeutral(normalizeImpact(x.impact), displayName);
      const whyMattersBase =
        typeof x.whyMatters === "string" ? x.whyMatters.trim() || "Relevant to overall health." : "Relevant to overall health.";
      const enriched = enrichIngredientCopy(displayName, impact, {
        whatItIs: typeof x.whatItIs === "string" ? x.whatItIs.trim() : undefined,
        concerns: Array.isArray(x.concerns)
          ? x.concerns.map((c) => String(c).trim()).filter(Boolean)
          : undefined,
        positives: Array.isArray(x.positives)
          ? x.positives.map((p) => String(p).trim()).filter(Boolean)
          : undefined,
      });

      return {
        displayName,
        impact,
        whyMatters: enrichWhyMatters(displayName, impact, whyMattersBase),
        whatItIs: enriched.whatItIs || undefined,
        concerns: enriched.concerns.length ? enriched.concerns : undefined,
        positives: enriched.positives.length ? enriched.positives : undefined,
        tier: normalizeTier(x.tier),
        estimatedGrams:
          typeof x.estimatedGrams === "number" && Number.isFinite(x.estimatedGrams)
            ? Math.max(0, x.estimatedGrams)
            : undefined,
      };
    });
}

const NORMALIZE_JSON_SCHEMA = `Return exactly one JSON object with key "ingredients" (array of strings). Translate and normalize each raw label line to standard English ingredient names in title case. Input may be French, German, Italian, Spanish, Dutch, Portuguese, Polish, Norwegian, or Swedish. Preserve E-numbers and additive codes. Merge obvious duplicates. Valid JSON only.`;

async function normalizeIngredientsWithLlm(
  ingredients: string[],
  productName?: string,
): Promise<string[] | null> {
  const listText = ingredients.map((ing, i) => `${i + 1}. ${ing}`).join("\n");
  const userContent = productName
    ? `Product: ${productName}\n\nRaw label ingredients (may be French, German, Italian, Spanish, Dutch, etc.):\n${listText}`
    : `Raw label ingredients:\n${listText}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetchGroqChat(
      {
        model: GROQ_TEXT_MODEL,
        messages: [
          { role: "system", content: NORMALIZE_JSON_SCHEMA },
          { role: "user", content: userContent },
        ],
        max_tokens: 1200,
        temperature: 0.1,
        feature: "ingredients_translate",
      },
      controller.signal,
    );
    clearTimeout(timeout);
    if (!res.ok) return null;

    const data = (await res.json()) as Record<string, unknown>;
    const rawContent = (data?.choices as Array<{ message?: { content?: string } }>)?.[0]?.message
      ?.content;
    const parsed = safeParse<{ ingredients?: string[] }>(
      typeof rawContent === "string" ? rawContent : "",
    );
    if (!Array.isArray(parsed?.ingredients)) return null;
    return parsed.ingredients.map((s) => String(s).trim()).filter(Boolean);
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

async function prepareIngredientsForAnalysis(
  ingredients: string[],
  productName?: string,
): Promise<string[]> {
  let prepared = translateIngredientList(ingredients);
  const joined = ingredients.join(", ");
  const stillForeign =
    ingredientLabelNeedsLlmNormalize(joined) ||
    prepared.some(ingredientTokenNeedsEnglishNormalization);

  if (stillForeign && isGroqAvailable()) {
    const llmNormalized = await normalizeIngredientsWithLlm(ingredients, productName);
    if (llmNormalized && llmNormalized.length > 0) {
      prepared = llmNormalized.map((token) => translateIngredientToken(token));
    }
  }

  return prepared.filter((s) => s.length > 0);
}

/**
 * Rules rate, the ingredient library writes: no AI call.
 *
 * Gutsy's rules decide every rating, exactly as in the rule-based fallback.
 * Each item then takes its card text from the bundled ingredient library:
 *  - the full text (why, positives, concerns) only when the library entry's
 *    rating matches the rating the rules gave here, so the words always agree
 *    with the score (an ultra-processed demotion, say, keeps the rules' line);
 *  - otherwise just the neutral "what it is" and regulatory lines.
 * An ingredient the rules don't know takes the library's rating only when a
 * person reviewed it (source "rules"); unreviewed AI ratings never ship.
 */
export function libraryAnalyzeIngredients(tokens: string[], productName?: string): IngredientAnalysisResult {
  return libraryAnalyze(tokens, productName).result;
}

function libraryAnalyze(
  tokens: string[],
  productName?: string,
): { result: IngredientAnalysisResult; labels: (string | undefined)[] } {
  // Allergen and facility statements, nutrition-panel OCR text, lone marketing words.
  const prepared = tokens.flatMap(splitOutBromate).filter((t) => !isNotAnIngredient(t));
  const ruled = ruleBasedAnalyzeIngredients(prepared, productName);

  // Label token for each item, keyed the way ruleBasedAnalyzeIngredients keys items.
  const tokenByKey = new Map<string, string>();
  for (const raw of prepared) {
    const matched = matchIngredientPattern(raw);
    const key = (matched ? matched.displayName : englishIngredientDisplayName(raw)).toLowerCase();
    if (!tokenByKey.has(key)) tokenByKey.set(key, raw);
  }

  const labels: (string | undefined)[] = [];
  const items = ruled.items.map((item): AnalyzedIngredient => {
    const raw = tokenByKey.get(item.displayName.toLowerCase());
    labels.push(raw);
    // The printed text first: it is more specific than the rules' display name
    // ("coconut water" must not read as "Coconut").
    const byLabel = raw ? lookupIngredient(raw) : null;
    const entry: IngredientLibraryEntry | null = byLabel ?? lookupIngredient(item.displayName);
    if (!entry) return item;

    const ruleKnown = raw ? matchIngredientPattern(raw) !== null : matchIngredientPattern(item.displayName) !== null;
    const vitaminFallback = VITAMIN_MINERAL_RE.test((raw ?? item.displayName).toLowerCase());
    let impact = item.impact;
    // The label matched a library entry directly: its name is the more specific one.
    let displayName = byLabel ? byLabel.name : item.displayName;
    if (!ruleKnown && !vitaminFallback && entry.rating.source === "rules") {
      // The rules only had their "unknown ingredient" caution; a reviewed rating is better.
      impact = enforceInertOnlyNeutral(entry.rating.impact, entry.name);
      displayName = entry.name;
    }

    const shared = {
      ...item,
      displayName,
      impact,
      whatItIs: entry.whatItIs,
      riskContext: entry.riskContext,
      regulatoryStatus: entry.regulatoryStatus,
    };
    if (impact !== entry.rating.impact) return shared;
    return {
      ...shared,
      whyMatters: enrichWhyMatters(displayName, impact, entry.why),
      positives: entry.positives,
      concerns: entry.concerns,
    };
  });

  return { result: buildCounts(items), labels };
}

/** Built-in text the card would use for an item the library doesn't know. */
function hasBuiltInCopy(name: string): boolean {
  if (getStapleWhatItIs(name)) return true;
  const additive = lookupAdditiveProfile(name);
  return Boolean(additive?.whatItIs && additive.whatItIs.trim().length >= 80);
}

/**
 * Library path plus the shared fallback: items with no library entry and no
 * built-in text get card text from public.ingredient_copy (written once per
 * ingredient by the AI, for every user). The rules' rating is kept; the text
 * was written to agree with it. Anything slow or missing keeps its category text.
 */
async function libraryAnalyzeWithFallback(tokens: string[], productName?: string): Promise<IngredientAnalysisResult> {
  return fillIngredientCards(analyzeWithLibrary(tokens, productName));
}

/** The label text behind each item, kept so the shared cards can be looked up later. */
const labelsOf = new WeakMap<IngredientAnalysisResult, (string | undefined)[]>();

function analyzeWithLibrary(tokens: string[], productName?: string): IngredientAnalysisResult {
  const { result, labels } = libraryAnalyze(tokens, productName);
  labelsOf.set(result, labels);
  return result;
}

/**
 * Add the shared card text to a library result (see above). The server may write a
 * new card for this, which takes seconds, so a product page shows the library result
 * first (`analyzeIngredients` with `sharedCards: false`) and calls this meanwhile.
 */
export async function fillIngredientCards(result: IngredientAnalysisResult): Promise<IngredientAnalysisResult> {
  const labels = labelsOf.get(result);
  if (!labels) return result;
  const needs = result.items
    .map((item, i) => ({ item, label: labels[i] ?? item.displayName }))
    .filter(({ item }) => !item.whatItIs && !hasBuiltInCopy(item.displayName));
  if (needs.length === 0) return result;

  const copies = await getIngredientFallbacks(
    needs.map(({ item, label }) => ({ label, impact: item.impact, tier: item.tier })),
  );
  if (copies.size === 0) return result;

  const byItem = new Map(needs.map(({ item, label }) => [item, copies.get(fallbackKey(label, item.impact))]));
  const items = result.items.flatMap((item): AnalyzedIngredient[] => {
    const copy = byItem.get(item);
    if (!copy) return [item];
    // The label fragment wasn't an ingredient (a slogan, an address): drop it, unless the rules flagged it.
    if (copy.notIngredient) return item.impact === "negative" ? [item] : [];
    return [
      {
        ...item,
        displayName: copy.name || item.displayName,
        whatItIs: copy.whatItIs,
        whyMatters: copy.why ? enrichWhyMatters(copy.name || item.displayName, item.impact, copy.why) : item.whyMatters,
        positives: copy.positives,
        concerns: copy.concerns,
        riskContext: copy.riskContext,
        regulatoryStatus: copy.regulatoryStatus,
      },
    ];
  });
  return buildCounts(items);
}

/**
 * Analyze raw ingredients and return a populated `IngredientAnalysisResult`.
 *
 * Resilience strategy:
 *   1. Try Groq with up to 2 attempts (short backoff).
 *   2. If AI fails or returns no items, fall back to the rule-based classifier.
 *   3. If AI succeeds, augment its output with any high-impact (negative or
 *      moderate) ingredients the rules caught but the AI missed.
 *
 * This guarantees the UI never shows "all ingredients safe" when the product
 * actually contains known health-concerning ingredients.
 */
export async function analyzeIngredients(
  ingredients: string[],
  productName?: string,
  _profile?: OnboardingProfile | null,
  options?: { sharedCards?: boolean },
): Promise<IngredientAnalysisResult> {
  const nonEmpty = ingredients.filter((s) => typeof s === "string" && s.trim().length > 0);
  if (nonEmpty.length === 0) {
    return { items: [], redCount: 0, yellowCount: 0, greenCount: 0, tierCounts: { main: 0, supporting: 0, micro: 0 } };
  }

  const prepared = await prepareIngredientsForAnalysis(nonEmpty, productName);

  if (INGREDIENT_TEXT_SOURCE === "library") {
    return options?.sharedCards === false
      ? analyzeWithLibrary(prepared, productName)
      : libraryAnalyzeWithFallback(prepared, productName);
  }

  // No AI proxy configured → deterministic rule-based analysis only.
  if (!isGroqAvailable()) {
    console.warn("[ingredient-analysis] AI proxy not configured; using rule-based analysis.");
    return ruleBasedAnalyzeIngredients(prepared, productName);
  }

  let aiItems: AnalyzedIngredient[] = [];
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      aiItems = await callGroqForIngredients(prepared, productName);
      if (aiItems.length > 0) break;
    } catch (err) {
      lastError = err;
      console.warn(`[ingredient-analysis] AI attempt ${attempt + 1} failed:`, err);
      if (attempt === 0) await new Promise((r) => setTimeout(r, 600));
    }
  }

  if (aiItems.length === 0) {
    if (lastError) {
      console.warn("[ingredient-analysis] AI failed after retries; using rule-based fallback.");
    } else {
      console.warn("[ingredient-analysis] AI returned zero items; using rule-based fallback.");
    }
    return ruleBasedAnalyzeIngredients(prepared, productName);
  }

  // Augment AI output with rule-based corrections and any high-impact ingredients
  // the AI missed or incorrectly marked as beneficial.
  const merged = mergeAiWithRuleCorrections(aiItems, prepared, productName);
  return buildCounts(merged);
}
