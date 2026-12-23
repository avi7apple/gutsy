/**
 * Builds ProductInsight for packaged product scans (Groq + deterministic at-a-glance).
 * Uses two parallel LLM calls — summary (small/fast) and ingredients (rich) — so scans
 * stay reliable without one oversized token budget or long single-request timeout.
 */

import { buildAtAGlance, gutsyScoreToHealthGrade } from "@/lib/product-at-a-glance";
import { AI_SUMMARY_WAIT_MS, getAiScanSummaryWithin } from "@/lib/ai-scan-summary";
import { INGREDIENT_TEXT_SOURCE } from "@/lib/ingredient-library/config";
import { SCAN_TEXT_SOURCE } from "@/lib/scan-text-config";
import { buildScanDescription } from "@/lib/scan-description";
import { buildSummaryFacts } from "@/lib/ai-scan-summary-facts";
import { lookupParentCompany } from "@/lib/brand-owners";
import { getUserAdjustments } from "@/lib/scoring-engine";
import { buildHealthFlags } from "@/lib/health-flags";
import { stripIngredientMarkup } from "@/lib/ingredient-normalize";
import { enrichIngredientCopy } from "@/lib/ingredient-staple-copy";
import type { ProductInfo } from "@/lib/product-lookup";
import { checkProductRecall, RECALL_MATCH_VERSION, type RecallCheckResult } from "@/lib/product-recalls";
import type { ComputedScores } from "@/lib/scoring-engine";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { SCORE_TIER_BREAKS } from "@/lib/scan-result/score-tiers";
import type {
  HealthFlag,
  IngredientLevel,
  ProductIngredient,
  ProductInsight,
} from "@/types/product-scan";

import type { SummaryFacts } from "@/types/product-scan";
import type { AnalysisWaiting } from "@/types/scan";
import { type AiFeature, fetchGroqChat, GROQ_TEXT_MODEL, isGroqAvailable } from "@/lib/groq-client";

/** Fast overview: grade, summary, flags. */
const SUMMARY_MAX_TOKENS = 1_400;
const SUMMARY_TIMEOUT_MS = 12_000;

/** Ingredient detail copy for the ingredient info screen. */
const INGREDIENTS_MAX_TOKENS = 6_000;
const INGREDIENTS_TIMEOUT_MS = 18_000;

const PRODUCT_SUMMARY_SCHEMA = `Respond with exactly one JSON object, no markdown. Keys:
gutReaction (string, one opinionated sentence about overall health impact — cancer, metabolic, cardiovascular, inflammatory, or regulatory risks; mention digestion only when central),
healthGrade (string: "Excellent"|"Good"|"Okay"|"Poor"|"Avoid"),
parentCompany (string, parent corp if different from brand, else same as brand),
healthFlags (array of up to 5 objects: name, severity as "High"|"Medium"|"Low"|"Low–Med"|"Benefit", dotColor as "red"|"amber"|"green", detail string, isRelevant boolean).
healthFlags detail: 2 sentences each — systemic risk first, gut secondarily when relevant.
Prefer flags such as: Ultra-processed, Blood sugar spike risk, Inflammatory seed oils, Gut barrier risk, High sodium, Probiotic-rich, High fiber, Mostly real food — only mark isRelevant true when clearly supported by the product data.
Be specific to THIS product. Valid JSON only.`;

const PRODUCT_INGREDIENTS_SCHEMA = `Respond with exactly one JSON object, no markdown. Single key:
ingredients (array up to 10 objects — prioritize the most health-relevant ingredients on THIS label for deep copy; each object has: name, role, level as "hi"|"med"|"lo"|"ben"|"neutral", badge, whatItIs, positives, concerns, riskContext, regulatoryStatus array of {body, flag emoji, status}).

FIELD RULES — zero overlap between fields:

whatItIs (string): REQUIRED 2–3 full sentences (min 40 words). Educational overview ONLY:
  Sentence 1: What the ingredient is and its natural/industrial source (e.g. cane sugar, soybeans, wheat endosperm).
  Sentence 2: How it is extracted, refined, fermented, or manufactured for food use.
  Sentence 3: Its functional role in products like this (texture, flavor, preservation, structure).
  NEVER write generic filler like "is used in processed foods". NEVER include health risks or benefits here.

concerns (string array): REQUIRED 2–4 bullets for level "hi", "med", or "lo".
  Each bullet = one distinct health downside (metabolic, cardiovascular, inflammatory, carcinogenic, endocrine, allergen).
  Include at least one gut/digestion/microbiome point when applicable (bloating, IBS, emulsifiers, lactose, FODMAPs).

positives (string array): REQUIRED 2–3 bullets for EVERY ingredient including "hi" level.
  Each bullet = honest upside: quick energy, flavor balance, GRAS/regulatory acceptance, functional food role, small-portion safety, or natural occurrence.
  For high-concern ingredients use truthful mitigating points (e.g. "Provides carbohydrate energy in small amounts") — never invent medical benefits.

riskContext (string): ONE sentence — regulatory status or typical exposure only.

regulatoryStatus: 1–2 brief entries.

EXAMPLE for Sugar:
whatItIs: "Sucrose is a disaccharide refined from sugar cane or sugar beets through crushing, juicing, clarification, and crystallization. The crystals dissolve readily in seasoning blends. In instant noodles it sweetens the broth and balances salt and umami."
concerns: ["Spikes blood glucose and insulin when eaten in large portions", "Frequent intake linked to weight gain and metabolic strain", "Can worsen energy crashes and gut discomfort when combined with other refined carbs"]
positives: ["Provides fast carbohydrate energy in modest amounts", "Improves flavor balance in savory seasoning blends", "GRAS-approved for food use worldwide"]

role and badge: concise labels.
Valid JSON only.`;

interface LlmProductIngredient extends Omit<ProductIngredient, "gutImpact"> {
  gutImpact?: string;
  healthImpact?: string;
}

interface LlmProductSummary {
  gutReaction?: string;
  healthSummary?: string;
  healthGrade?: ProductInsight["healthGrade"];
  parentCompany?: string;
  healthFlags?: HealthFlag[];
}

interface LlmProductIngredients {
  ingredients?: LlmProductIngredient[];
}

function extractJsonFromText(text: string): string {
  const trimmed = text.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end === -1) return trimmed;
  return trimmed.slice(start, end + 1);
}

function safeParse<T>(text: string): T | null {
  try {
    return JSON.parse(extractJsonFromText(text)) as T;
  } catch {
    return null;
  }
}

async function callGroq(
  messages: { role: string; content: string }[],
  maxTokens: number,
  timeoutMs: number,
  feature: AiFeature,
): Promise<string> {
  if (!isGroqAvailable()) throw new Error("AI proxy not configured");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchGroqChat(
      { model: GROQ_TEXT_MODEL, messages, max_tokens: maxTokens, temperature: 0.15, feature },
      controller.signal,
    );
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(`Groq ${res.status}`);
    }
    const content = (data?.choices as { message?: { content?: string } }[])?.[0]?.message?.content;
    if (!content) throw new Error("Empty Groq response");
    return content;
  } finally {
    clearTimeout(timeout);
  }
}

function buildUserContext(
  product: ProductInfo,
  gutsyScore: number,
  atAGlance: ProductInsight["atAGlance"],
): string {
  return `Product: ${product.name}
Brand: ${product.brand || "Unknown brand"}
Gutsy score: ${gutsyScore}/100 (overall product health — weighted from ingredient quality, processing level, nutrition, positive signals, and a small gut-personal hint)
Ingredients: ${product.ingredients ?? "unknown"}
Categories: ${product.categories ?? ""}
At-a-glance: ${JSON.stringify(atAGlance)}`;
}

function normalizeLevel(raw: string): IngredientLevel {
  if (raw === "hi" || raw === "med" || raw === "lo" || raw === "ben" || raw === "neutral") return raw;
  return "neutral";
}

function normalizeIngredients(raw: LlmProductIngredient[] | undefined): ProductIngredient[] {
  if (!Array.isArray(raw)) return [];
  const mapped = raw.slice(0, 10).map((item) => {
    const name = stripIngredientMarkup(item.name ?? "Unknown");
    const level = normalizeLevel(item.level as string);
    const enriched = enrichIngredientCopy(name, level, {
      whatItIs: item.whatItIs?.trim(),
      positives: Array.isArray(item.positives)
        ? item.positives.map((p) => String(p).trim()).filter(Boolean)
        : undefined,
      concerns: Array.isArray(item.concerns)
        ? item.concerns.map((c) => String(c).trim()).filter(Boolean)
        : undefined,
    });
    return {
      name,
      role: item.role ?? "Ingredient",
      level,
      badge: item.badge ?? "Neutral",
      whatItIs: stripIngredientMarkup(enriched.whatItIs),
      gutImpact: stripIngredientMarkup((item.healthImpact ?? item.gutImpact ?? "").trim()),
      healthImpact: stripIngredientMarkup((item.healthImpact ?? item.gutImpact ?? "").trim()),
      positives: enriched.positives,
      concerns: enriched.concerns,
      riskContext: item.riskContext?.trim() ?? "",
      regulatoryStatus: Array.isArray(item.regulatoryStatus)
        ? item.regulatoryStatus.slice(0, 3)
        : [],
    };
  });

  return mapped;
}

function defaultHealthFlags(
  atAGlance: ProductInsight["atAGlance"],
  ingredientsText: string,
  scores: ComputedScores,
  nutrition: ProductInfo["nutrition"],
  profile: OnboardingProfile | null | undefined,
  recall: RecallCheckResult,
): HealthFlag[] {
  return buildHealthFlags({
    atAGlance,
    ingredientsText,
    nutrition: nutrition ?? {},
    scores: {
      gut_score: scores.gut_score,
      bloat_score: scores.bloat_score,
      skin_score: scores.skin_score,
      energy_score: scores.energy_score,
      digestion_score: scores.digestion_score,
    },
    profile,
    recallStatus: recall.status,
    recallSummary: recall.details?.healthRiskSummary ?? recall.details?.reason,
  });
}

async function fetchProductSummaryLlm(
  product: ProductInfo,
  gutsyScore: number,
  atAGlance: ProductInsight["atAGlance"],
  profileCtx: string,
): Promise<LlmProductSummary | null> {
  try {
    const raw = await callGroq(
      [
        {
          role: "system",
          content: `You are a holistic food health analyst for the Gutsy app. ${profileCtx} ${PRODUCT_SUMMARY_SCHEMA}`,
        },
        {
          role: "user",
          content: buildUserContext(product, gutsyScore, atAGlance),
        },
      ],
      SUMMARY_MAX_TOKENS,
      SUMMARY_TIMEOUT_MS,
      "product_summary",
    );
    return safeParse<LlmProductSummary>(raw);
  } catch {
    return null;
  }
}

async function fetchProductIngredientsLlm(
  product: ProductInfo,
  gutsyScore: number,
  atAGlance: ProductInsight["atAGlance"],
  profileCtx: string,
): Promise<LlmProductIngredients | null> {
  try {
    const raw = await callGroq(
      [
        {
          role: "system",
          content: `You are a holistic food health analyst for the Gutsy app. ${profileCtx} ${PRODUCT_INGREDIENTS_SCHEMA}`,
        },
        {
          role: "user",
          content: buildUserContext(product, gutsyScore, atAGlance),
        },
      ],
      INGREDIENTS_MAX_TOKENS,
      INGREDIENTS_TIMEOUT_MS,
      "ingredient_details",
    );
    return safeParse<LlmProductIngredients>(raw);
  } catch {
    return null;
  }
}

export async function buildProductInsight(
  product: ProductInfo,
  scores: ComputedScores,
  profile: OnboardingProfile | null | undefined,
  parsedIngredients?: string[],
  options?: {
    recallPromise?: Promise<RecallCheckResult>;
    /**
     * Rules mode: called at once with everything but the description and recall check,
     * then again as each of those arrives, so the page needn't wait for the slower one.
     */
    onPart?: (insight: ProductInsight, waiting: AnalysisWaiting) => void;
  },
): Promise<ProductInsight> {
  const productName = product.name;
  const brandName = product.brand || "Unknown brand";
  const gutsyScore = scores.gut_score;
  const atAGlance = buildAtAGlance(product, parsedIngredients);

  const recallPromise =
    options?.recallPromise ??
    checkProductRecall({
      barcode: product.barcode,
      productName,
      brandName,
    }).catch(() => ({ status: "unknown" as const }));

  const profileCtx = profile
    ? `User goal: ${profile.goal ?? "none"}. Trigger: ${profile.trigger ?? "none"}. When writing ingredient healthImpact and concerns, emphasize angles relevant to this user's goal when applicable.`
    : "";

  // In library mode the ingredient cards are written from the bundled library (see
  // libraryAnalyzeIngredients), so the per-product ingredient AI call is skipped.
  const hasIngredientText = Boolean(product.ingredients?.trim()) && INGREDIENT_TEXT_SOURCE === "ai";
  // Rules mode: the verdict and owner are written below from the score, flags and brand table.
  const rulesText = SCAN_TEXT_SOURCE === "rules";
  const [summaryLlm, ingredientsLlm] = await Promise.all([
    rulesText ? Promise.resolve(null) : fetchProductSummaryLlm(product, gutsyScore, atAGlance, profileCtx),
    hasIngredientText
      ? fetchProductIngredientsLlm(product, gutsyScore, atAGlance, profileCtx)
      : Promise.resolve(null),
  ]);

  const healthGrade = gutsyScoreToHealthGrade(gutsyScore);

  const parentCo = rulesText ? lookupParentCompany(product.brand) : summaryLlm?.parentCompany?.trim();
  const showParent =
    parentCo && parentCo.toLowerCase() !== brandName.toLowerCase() ? parentCo : undefined;

  const ingredients = normalizeIngredients(ingredientsLlm?.ingredients);

  const adjustments = rulesText ? getUserAdjustments(product, profile) : [];
  const describe = (flags: HealthFlag[]) => {
    const ruleText = rulesText ? buildScanDescription({ score: gutsyScore, flags, adjustments, product }) : "";
    // The card may show an AI rewrite of the rule text, grounded in these facts only.
    const facts = ruleText
      ? buildSummaryFacts({ product, flags, score: gutsyScore, adjustments, goal: profile?.goal, ruleText })
      : undefined;
    return { ruleText, facts };
  };
  const flagsFor = (recall: RecallCheckResult) =>
    defaultHealthFlags(atAGlance, product.ingredients ?? "", scores, product.nutrition, profile, recall);

  // The recall check only changes the flags when a recall is found (rare), so the AI
  // description starts now from the no-recall flags instead of waiting on the check.
  const early = describe(flagsFor({ status: "unknown" }));
  const earlyAi = early.facts ? getAiScanSummaryWithin(early.facts, AI_SUMMARY_WAIT_MS) : Promise.resolve(null);

  const compose = (
    recall: RecallCheckResult,
    text: { ruleText: string; facts?: SummaryFacts },
    aiSummary: string | null | undefined,
  ): ProductInsight => {
    const healthSummary =
      text.ruleText ||
      summaryLlm?.healthSummary?.trim() ||
      summaryLlm?.gutReaction?.trim() ||
      `A Gutsy score of ${gutsyScore} suggests this product has ${gutsyScore >= SCORE_TIER_BREAKS.good ? "solid" : gutsyScore >= SCORE_TIER_BREAKS.okay ? "mixed" : "concerning"} effects on your overall health profile.`;
    return {
      productName,
      brandName,
      parentCompany: showParent,
      productImageUrl: product.imageUrl,
      gutsyScore,
      healthGrade,
      gutReaction: healthSummary,
      healthSummary,
      summaryFacts: text.facts,
      ...(aiSummary ? { aiSummary } : {}),
      recallStatus: recall.status,
      recallDetails: "details" in recall ? recall.details : undefined,
      recallHistory: "history" in recall ? recall.history : undefined,
      recallMatchKind: "matchKind" in recall ? recall.matchKind : undefined,
      recallMatchVersion: RECALL_MATCH_VERSION,
      atAGlance,
      ingredients,
      healthFlags: flagsFor(recall),
      alternatives: [],
    };
  };

  if (options?.onPart && rulesText) {
    const onPart = options.onPart;
    let ai: string | null | undefined;
    let recallNow: RecallCheckResult | undefined;
    const send = () =>
      onPart(compose(recallNow ?? { status: "unknown" }, early, ai), {
        summary: ai === undefined,
        recall: recallNow === undefined,
      });
    send();
    void earlyAi.then((text) => {
      // A recall changes the description: leave the placeholder up for the new one.
      if (recallNow?.status === "found") return;
      ai = text;
      send();
    });
    void recallPromise.then((r) => {
      recallNow = r;
      send();
    });
  }

  const recall = await recallPromise;
  const recallFound = recall.status === "found";
  const text = recallFound ? describe(flagsFor(recall)) : early;
  // Waited for here, so the description appears once with its final words instead of
  // swapping text in front of the user. Past the cap the rule text is used (the
  // call still finishes and is saved on the phone for the next view).
  const aiSummary = recallFound
    ? text.facts
      ? await getAiScanSummaryWithin(text.facts, AI_SUMMARY_WAIT_MS)
      : null
    : await earlyAi;
  return compose(recall, text, aiSummary);
}
