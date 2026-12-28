/**
 * Scan analysis pipeline:
 *
 * BARCODE FLOW:
 *   1. Look up product in databases (Open Food Facts → UPC ItemDB)
 *   2. If not found → throw "Product not found" (no LLM guessing)
 *      If its ingredients couldn't be loaded → throw IngredientsUnavailableError (no score)
 *   3. Compute scores deterministically from nutrition/ingredients
 *   4. Send verified product + scores to LLM for explanation text only
 *   5. Return ScanResult with real data + LLM explanations
 *
 * INSTANT PHOTO FLOW (live camera, no shutter):
 *   1. Read each frame (name + any legible label); skip frames with no product
 *   2. Ingredients from the label in frame, else Open Food Facts by name
 *   3. Same merge/score tail as the 3-step flow
 *
 * PHOTO FLOW (3-step product label scan — kept for fallback):
 *   1. OCR product front, ingredients panel, nutrition label (separate vision calls)
 *   2. Merge with optional Open Food Facts enrichment
 *   3. Compute scores + build product insight
 */
import { analyzeIngredients, fillIngredientCards, type IngredientAnalysisResult } from "@/lib/ingredient-analysis";
import {
  dedupeIngredientList,
  normalizeProductForScoring,
  parseProductIngredientList,
  preprocessIngredientLabel,
  splitIngredientsRespectingParens,
} from "@/lib/ingredient-normalize";
import { curatedMenuItemToProductInfo, getCuratedMenuItem } from "@/lib/discover-menus";
import { resolveMenuItemImageUri } from "@/lib/menu-item-assets";
import { getChainById } from "@/lib/discover-content";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { getCuratedIdentityForBarcode, resolveDiscoverScanDisplay } from "@/lib/curated-product-resolve";
import {
  IngredientsUnavailableError,
  nameMatchScore,
  searchProductByName,
  type ProductInfo,
} from "@/lib/product-lookup";
import { mapAnalysisItemsToProductIngredients, mergeProductIngredients } from "@/lib/product-ingredients";
import { buildProductInsight } from "@/lib/product-insight-generation";
import { buildChipExplanations } from "@/lib/chip-explanations";
import { INGREDIENT_TEXT_SOURCE } from "@/lib/ingredient-library/config";
import { SCAN_TEXT_SOURCE } from "@/lib/scan-text-config";
import { buildScanDescription } from "@/lib/scan-description";
import { buildHealthFlags } from "@/lib/health-flags";
import { buildAtAGlance } from "@/lib/product-at-a-glance";
import {
  fetchGroqChat,
  type AiFeature,
  GROQ_TEXT_MODEL,
  GROQ_VISION_MODEL,
  isGroqAvailable,
  warmUpGroqProxy,
} from "@/lib/groq-client";
import { resolveCanonicalProduct } from "@/lib/canonical-product";
import {
  getCachedProductImageUrl,
  pickBestAlternativeImage,
  resolveProductImageUrl,
} from "@/lib/product-image-recovery";
import { checkProductRecall } from "@/lib/product-recalls";
import { isHeuristicOffImageUrl, prefetchProductImage } from "@/lib/off-image";
import { markProductTiming } from "@/lib/product-timing";
import {
  computeScoresWithBreakdown,
  getUserAdjustments,
  type ComputedScores,
  type ScoreBreakdown,
} from "@/lib/scoring-engine";
import type {
  AnalyzeScanRequest,
  InstantProductCapturePayload,
  InstantProductFrame,
  PhotoStepValidationResult,
  PhotoWizardStep,
  ProductPhotoCaptureImages,
  ProductPhotoCaptureMethod,
  ScanNutrition,
  ScanResult,
} from "@/types/scan";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

// Groq is reached only through the groq-proxy Edge Function (lib/groq-client.ts).

const MAX_RETRIES = 1;
const RETRY_DELAY_MS = 600;
/**
 * The finished result waits this long at most for a better photo. OFF's image server
 * can take 5+ s; the card fetches a missing photo itself, so the page needn't wait.
 */
const IMAGE_RECOVERY_WAIT_MS = 1_500;
const REQUEST_TIMEOUT_MS = 8_000;
const STEP_VALIDATION_TIMEOUT_MS = 3_500;
const INSTANT_FRAME_TIMEOUT_MS = 6_000;

type PhotoAnalysisStageUpdate = {
  stage: "detect" | "analyze" | "portion" | "validate";
  progress: number;
  message: string;
};

const ANALYSIS_JSON_SCHEMA = `Respond with exactly one JSON object, no markdown or extra text. You are NOT computing scores — the scores are already calculated. Your job is to explain WHY the product got these scores and give personalized advice. Keys (all required):
summary (string, 1-2 sentence overview of how this product affects overall health — metabolic, cardiovascular, inflammatory, or regulatory risks first; mention digestion only when central),
tips (array of 2-3 actionable strings specific to THIS product),
skin (string, how this product affects skin and why),
digestion (string, how this product affects digestion and metabolic load and why),
mood (string, how this product affects energy/mood and why),
bloatDetails (object: expectedTime string e.g. "2-3 hours", tip string with a specific actionable tip),
impactDetails (object: skin object {description string, learnMore {title string, content string, sensitivity string}}, bloating object {description string, learnMore {title string, content string, timing string}}, digestion object {description string, learnMore {title string, content string}}, energy object {description string, learnMore {title string, content string}}). For impactDetails: lead with metabolic, inflammatory, cardiovascular, or endocrine framing; mention gut/microbiome only when directly relevant to that area.
goalPrediction (object: forecast array of {time string, risk string, description string}, improvements array of {action string, newScore string, impact string}),
personalizedInsights (array of 3 objects: type "trigger"|"quick_win"|"pattern"|"great_choice"|"warning", title string, detail string, tip string optional, stat string optional, swap object optional {from string, to string, scoreChange string}),
ingredientAnalysis (object: items array of {displayName string, impact string "negative"|"moderate"|"positive", whyMatters string}, redCount number, yellowCount number, greenCount number).
Output valid JSON only: no trailing commas, no unescaped newlines inside string values.`;

// ---------------------------------------------------------------------------
// JSON helpers
// ---------------------------------------------------------------------------

function extractJsonFromText(text: string): string {
  const trimmed = text.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return trimmed;
  return trimmed.slice(start, end + 1);
}

function repairJson(jsonStr: string): string {
  let out = jsonStr;
  out = out.replace(/,(\s*[}\]])/g, "$1");
  out = out.replace(/,(\s*),/g, ",");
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

// Ingredient parsing/normalization helpers now live in @/lib/ingredient-normalize
// so discover/card surfaces can score with the exact same pipeline (see
// normalizeProductForScoring). Do not reintroduce local copies here.

function unifyProductInsightIngredients(
  productInsight: Awaited<ReturnType<typeof buildProductInsight>> | undefined,
  ingredientAnalysis: IngredientAnalysisResult | undefined,
  productName: string,
  ingredientCountOnLabel?: number,
) {
  if (!productInsight) return productInsight;
  const items = ingredientAnalysis?.items ?? [];
  if (items.length === 0 && productInsight.ingredients.length === 0) return productInsight;

  const fromAnalysis = mapAnalysisItemsToProductIngredients(items, productName);
  const merged = mergeProductIngredients(productInsight.ingredients, fromAnalysis);
  const totalAnalyzed = Math.max(items.length, ingredientCountOnLabel ?? 0, merged.length);

  return {
    ...productInsight,
    ingredients: merged,
    ingredientsAnalyzedCount: totalAnalyzed,
  };
}

// ---------------------------------------------------------------------------
// Groq API
// ---------------------------------------------------------------------------

type GroqMessage =
  | { role: "system"; content: string }
  | {
      role: "user";
      content: string | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[];
    };

export async function callGroqRaw(
  messages: GroqMessage[],
  model: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
  feature?: AiFeature,
): Promise<string> {
  if (!isGroqAvailable()) {
    throw new Error("AI is not configured: EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY are missing.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetchGroqChat({ model, messages, max_tokens: 2048, temperature: 0.1, feature }, controller.signal);
  } catch (fetchErr) {
    clearTimeout(timeout);
    const msg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
    if (msg.includes("aborted")) throw new Error("Request timed out. Try again.");
    throw fetchErr;
  } finally {
    clearTimeout(timeout);
  }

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

  const text = (data?.choices as { message?: { content?: string } }[] | undefined)?.[0]?.message?.content;
  if (!text) throw new Error("Empty response from Groq");
  return text;
}

// ---------------------------------------------------------------------------
// Barcode: LLM generates explanations only (product + scores are known)
// ---------------------------------------------------------------------------

function buildProfileContext(profile?: OnboardingProfile | null): string {
  if (!profile) return "";
  const allergies = profile.allergies?.filter((a) => a !== "none").join(", ") || "none";
  const sensitivities = profile.sensitivities?.filter((s) => s !== "unsure").join(", ") || "none";
  return `User profile: Goal="${profile.goal || "none"}", Allergies="${allergies}", Sensitivities="${sensitivities}", Diet="${profile.diet || "none"}", Household="${profile.household || "none"}", Bloating baseline="${profile.bloating || "none"}". `;
}

interface AnalysisText {
  summary?: string;
  tips?: string[];
  skin?: string;
  digestion?: string;
  mood?: string;
  bloatDetails?: { expectedTime?: string; tip?: string };
  impactDetails?: ScanResult["analysis"]["impactDetails"];
  goalPrediction?: ScanResult["analysis"]["goalPrediction"];
  personalizedInsights?: ScanResult["analysis"]["personalizedInsights"];
  ingredientAnalysis?: ScanResult["analysis"]["ingredientAnalysis"];
}

async function generateAnalysisText(
  product: ProductInfo,
  scores: ComputedScores,
  profile?: OnboardingProfile | null,
  breakdown?: ScoreBreakdown,
  options?: { sharedCards?: boolean },
): Promise<AnalysisText> {
  const ctx = buildProfileContext(profile);

  const productDesc = [
    `Product: ${product.name}`,
    product.brand ? `Brand: ${product.brand}` : "",
    product.ingredients ? `Ingredients: ${product.ingredients}` : "",
    product.categories ? `Categories: ${product.categories}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const nutritionDesc = Object.entries(product.nutrition)
    .filter(([, v]) => v != null)
    .map(([k, v]) => `${k}: ${v}`)
    .join(", ");

  const pillarDesc = breakdown
    ? ` Gutsy pillar breakdown (ingredient quality ${breakdown.ingredientQuality}, processing ${breakdown.processingLevel}, nutrition ${breakdown.nutritionalProfile}, positive signals ${breakdown.positiveSignals}, gut hint ${breakdown.gutHint} — all 0-100).`
    : "";
  const scoresDesc = `Personal impact chips — Bloat: ${scores.bloat_score}/10, Skin: ${scores.skin_score}/10, Energy: ${scores.energy_score}/10, Digestion: ${scores.digestion_score}/10. Overall product health (Gutsy Score): ${scores.gut_score}/100.${pillarDesc}`;

  // Analyze ingredients in parallel with the main analysis LLM call.
  const ingredientPromise: Promise<IngredientAnalysisResult | null> = product.ingredients
    ? (async () => {
        try {
          const ingredientList =
            parseProductIngredientList(product.ingredients) ??
            dedupeIngredientList(splitIngredientsRespectingParens(product.ingredients!));
          return await analyzeIngredients(ingredientList, product.name, profile, options);
        } catch (error) {
          console.warn("[ingredient-analysis] Failed to analyze ingredients:", error);
          return null;
        }
      })()
    : Promise.resolve(null);

  const rulesText = SCAN_TEXT_SOURCE === "rules";
  const system = `You are a holistic food health analyst for the Gutsy app. The product and scores are already determined — do NOT change them. Your job is to explain WHY the product received these scores from an overall health perspective (metabolic, cardiovascular, inflammatory, endocrine, carcinogenic) and give personalized, actionable advice. Mention digestion only when directly relevant. ${ctx}${ANALYSIS_JSON_SCHEMA}`;

  const userText = `${productDesc}\nNutrition per 100g: ${nutritionDesc || "not available"}\nComputed scores: ${scoresDesc}\n\nExplain why this product got these scores. Be specific about which ingredients or nutritional values drive each score. All tips and insights must be specific to "${product.name}", not generic.`;

  const [ingredientAnalysis, raw] = await Promise.all([
    ingredientPromise,
    (() => {
      // Rules mode: no AI call; the summary is the same verdict the card shows (lib/verdict.ts).
      if (rulesText) return Promise.resolve("");
      return callGroqRaw(
        [
          { role: "system", content: system },
          { role: "user", content: userText },
        ],
        GROQ_TEXT_MODEL,
        REQUEST_TIMEOUT_MS,
        "scan_explain",
      );
    })(),
  ]);

  const analysisText = safeParse<AnalysisText>(raw) ?? { summary: `${product.name} analysis completed.`, tips: [] };

  if (rulesText) {
    // Written from the scoring engine's own reasons, so the words match the chip numbers.
    analysisText.impactDetails = buildChipExplanations(product, profile);
    const atAGlance = buildAtAGlance(product);
    analysisText.summary = buildScanDescription({
      score: scores.gut_score,
      flags: buildHealthFlags({
        atAGlance,
        ingredientsText: product.ingredients ?? "",
        nutrition: product.nutrition ?? {},
        scores,
        profile,
      }),
      adjustments: getUserAdjustments(product, profile),
      product,
    });
    delete analysisText.tips;
    delete analysisText.skin;
    delete analysisText.digestion;
    delete analysisText.mood;
    delete analysisText.bloatDetails;
    delete analysisText.goalPrediction;
    delete analysisText.personalizedInsights;
  }

  // Use our dedicated ingredient analysis if available, otherwise use LLM's attempt
  if (ingredientAnalysis) {
    analysisText.ingredientAnalysis = ingredientAnalysis;
  }

  return analysisText;
}

// ---------------------------------------------------------------------------
// Photo: multi-step label OCR → merge → score
// ---------------------------------------------------------------------------

/** Vision result merged from multi-step capture. */
interface VisionProductResult {
  product_name: string;
  brand?: string;
  ingredients?: string;
  serving_size_g?: number;
  serving_size_display?: string;
  servings_per_container?: number;
  nutrition?: {
    calories?: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
    fiber_g?: number;
    sugar_g?: number;
    sodium_mg?: number;
    saturated_fat_g?: number;
  };
}

type VisionNutrition = NonNullable<VisionProductResult["nutrition"]>;

function visionImageUrl(imageBase64: string, mimeType: string): string {
  return `data:${mimeType};base64,${imageBase64}`;
}

function pickNutritionValue(obj: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (v == null) continue;
    const n = typeof v === "number" ? v : parseFloat(String(v));
    if (isFinite(n)) return n;
  }
  return undefined;
}

function parseVisionNutrition(rawNut?: Record<string, unknown>): VisionNutrition | undefined {
  if (!rawNut || typeof rawNut !== "object") return undefined;
  const nutrition: VisionNutrition = {
    calories: pickNutritionValue(rawNut, "calories", "energy_kcal", "kcal", "energy"),
    protein_g: pickNutritionValue(rawNut, "protein_g", "protein", "proteins"),
    carbs_g: pickNutritionValue(
      rawNut,
      "carbs_g",
      "carbs",
      "carbohydrates_g",
      "carbohydrates",
      "total_carbs",
      "total_carbohydrates",
    ),
    fat_g: pickNutritionValue(rawNut, "fat_g", "fat", "total_fat", "total_fat_g", "fats"),
    fiber_g: pickNutritionValue(rawNut, "fiber_g", "fiber", "dietary_fiber", "dietary_fiber_g"),
    sugar_g: pickNutritionValue(rawNut, "sugar_g", "sugar", "sugars", "sugars_g", "total_sugar", "total_sugars"),
    sodium_mg: pickNutritionValue(rawNut, "sodium_mg", "sodium"),
    saturated_fat_g: pickNutritionValue(rawNut, "saturated_fat_g", "saturated_fat", "sat_fat", "sat_fat_g"),
  };
  if (!Object.values(nutrition).some((v) => v !== undefined)) return undefined;

  if (nutrition.calories && nutrition.calories > 5000) {
    // Likely a misread/mislabeled kJ value (labels list kJ before kcal) — convert down.
    nutrition.calories = Math.round(nutrition.calories / 4.184);
  }
  if (nutrition.calories && nutrition.calories > 5000) nutrition.calories = 5000;
  if (nutrition.protein_g && nutrition.protein_g > 200) nutrition.protein_g = 200;
  if (nutrition.carbs_g && nutrition.carbs_g > 200) nutrition.carbs_g = 200;
  if (nutrition.fat_g && nutrition.fat_g > 200) nutrition.fat_g = 200;
  if (nutrition.sodium_mg && nutrition.sodium_mg > 10000) nutrition.sodium_mg = 10000;
  return nutrition;
}

function parseServingSizeG(raw: unknown): number | undefined {
  if (raw == null) return undefined;
  const n = typeof raw === "number" ? raw : parseFloat(String(raw));
  return isFinite(n) && n > 0 ? n : undefined;
}

function parseServingsPerContainer(raw: unknown): number | undefined {
  if (raw == null) return undefined;
  if (typeof raw === "number" && isFinite(raw) && raw > 0) return raw;
  if (typeof raw === "string") {
    const n = parseFloat(raw);
    return isFinite(n) && n > 0 ? n : undefined;
  }
  return undefined;
}

async function extractProductFrontFromImage(
  imageBase64: string,
  mimeType: string,
): Promise<Pick<VisionProductResult, "product_name" | "brand">> {
  const imageUrl = visionImageUrl(imageBase64, mimeType);
  const raw = await callGroqRaw(
    [
      {
        role: "system",
        content:
          'You read packaged food product fronts. Reply with ONLY JSON: {"product_name": string (full name on package, "" if unreadable), "brand": string (brand if visible, else "")}.',
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Extract the product name and brand from this package front. JSON only." },
          { type: "image_url", image_url: { url: imageUrl } },
        ],
      },
    ],
    GROQ_VISION_MODEL,
    REQUEST_TIMEOUT_MS,
    "photo_front",
  );
  const parsed = safeParse<{ product_name?: string; brand?: string }>(raw);
  return {
    product_name: (parsed?.product_name ?? "").trim(),
    brand: (parsed?.brand ?? "").trim() || undefined,
  };
}

async function extractIngredientsFromImage(imageBase64: string, mimeType: string): Promise<string | undefined> {
  const imageUrl = visionImageUrl(imageBase64, mimeType);
  const raw = await callGroqRaw(
    [
      {
        role: "system",
        content:
          'You transcribe food ingredient lists from packaging. Reply with ONLY JSON: {"ingredients": string}. Copy the COMPLETE ingredients list in order, including sub-ingredients in parentheses. Use "" if unreadable.',
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Transcribe the full ingredients list from this label photo. JSON only." },
          { type: "image_url", image_url: { url: imageUrl } },
        ],
      },
    ],
    GROQ_VISION_MODEL,
    REQUEST_TIMEOUT_MS,
    "photo_ingredients",
  );
  const parsed = safeParse<{ ingredients?: string | string[] }>(raw);
  const rawIngredients = parsed?.ingredients;
  const ingredients =
    typeof rawIngredients === "string"
      ? rawIngredients.trim()
      : Array.isArray(rawIngredients)
        ? rawIngredients
            .map((s) => String(s).trim())
            .filter(Boolean)
            .join(", ")
        : "";
  return ingredients || undefined;
}

async function extractNutritionFromImage(
  imageBase64: string,
  mimeType: string,
): Promise<
  Pick<VisionProductResult, "serving_size_g" | "serving_size_display" | "servings_per_container" | "nutrition">
> {
  const imageUrl = visionImageUrl(imageBase64, mimeType);
  const raw = await callGroqRaw(
    [
      {
        role: "system",
        content:
          "You read Nutrition Facts panels. Reply with ONLY JSON keys: serving_size_g (number grams; 100 if per 100g), serving_size_display (string), servings_per_container (number or null), nutrition (object per serving: calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, saturated_fat_g). Use null for missing fields.",
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Extract serving size and all nutrition facts from this label. JSON only." },
          { type: "image_url", image_url: { url: imageUrl } },
        ],
      },
    ],
    GROQ_VISION_MODEL,
    REQUEST_TIMEOUT_MS,
    "photo_nutrition",
  );
  const parsed = safeParse<{
    serving_size_g?: unknown;
    serving_size_display?: string;
    servings_per_container?: unknown;
    nutrition?: Record<string, unknown>;
  }>(raw);

  return {
    serving_size_g: parseServingSizeG(parsed?.serving_size_g),
    serving_size_display:
      typeof parsed?.serving_size_display === "string" ? parsed.serving_size_display.trim() || undefined : undefined,
    servings_per_container: parseServingsPerContainer(parsed?.servings_per_container),
    nutrition: parseVisionNutrition(parsed?.nutrition),
  };
}

/** Quick validation before advancing wizard steps. */
export async function validatePhotoStepImage(
  step: PhotoWizardStep,
  imageBase64: string,
  mimeType = "image/jpeg",
): Promise<PhotoStepValidationResult> {
  try {
    const imageUrl = visionImageUrl(imageBase64, mimeType);
    const prompts: Record<PhotoWizardStep, string> = {
      1: 'Is this a packaged food product front (not a meal/plate)? Reply JSON only: {"valid": boolean, "reason": string}',
      2: 'Is this an ingredients list on food packaging? Reply JSON only: {"valid": boolean, "reason": string}',
      3: 'Is this a Nutrition Facts panel? Reply JSON only: {"valid": boolean, "reason": string}',
    };
    const raw = await callGroqRaw(
      [
        { role: "system", content: prompts[step] },
        {
          role: "user",
          content: [
            { type: "text", text: "Validate this capture." },
            { type: "image_url", image_url: { url: imageUrl } },
          ],
        },
      ],
      GROQ_VISION_MODEL,
      STEP_VALIDATION_TIMEOUT_MS,
      "photo_check",
    );
    const parsed = safeParse<{ valid?: boolean; reason?: string }>(raw);
    if (parsed?.valid === false) {
      const warnings: Record<PhotoWizardStep, string> = {
        1: "This doesn't look like a product front — try again.",
        2: "This doesn't look like an ingredients list — try again.",
        3: "This doesn't look like a nutrition label — try again.",
      };
      return { valid: false, warning: parsed.reason?.trim() || warnings[step] };
    }
    return { valid: true };
  } catch {
    return { valid: true };
  }
}

/**
 * Instant photo mode: read one live camera frame. Says whether a packaged food
 * is the subject and reads only what identifies it — name, brand, flavor. The
 * product itself (ingredients, nutrition, photo) then comes from the database
 * record, exactly as for a barcode scan.
 */
/** The words read on the phone are short; a text model answers well under this. */
const PACKAGE_TEXT_TIMEOUT_MS = 4_000;

/**
 * On-device Photo mode: the phone already read the printed words (Apple Vision),
 * so only the words go to a quick text model, which picks out brand / name /
 * flavor. Much faster and cheaper than sending the photo. `linesForAi` is the
 * output of formatLinesForAi (biggest print first, with print sizes).
 */
export async function readProductFromPackageText(linesForAi: string): Promise<InstantProductFrame> {
  const empty: InstantProductFrame = { is_product: false, product_name: "" };
  if (!linesForAi.trim()) return empty;
  try {
    const raw = await callGroqRaw(
      [
        {
          role: "system",
          content:
            'These are the words a phone camera read off one object in a US grocery app, one line each, biggest print first ("size" = print height as a percent of the photo). Decide if they are the front of a packaged food or drink, and pick out the product. Reply with ONLY JSON: {"is_product": boolean (false for a screen, book, sign, receipt, menu, or words that name no product), "brand": string ("" if none), "product_name": string (the product name without the brand, "" if none), "variant": string (flavor, variety or style, e.g. "Peanut Butter Dark Chocolate", "" if none)}. Use only words in the list; fix obvious misreadings (e.g. "0REO" is "OREO") but never add words that are not there. Ignore claims and marketing ("Gluten Free", "New!", "20g Protein") unless they are part of the name.',
        },
        { role: "user", content: linesForAi },
      ],
      GROQ_TEXT_MODEL,
      PACKAGE_TEXT_TIMEOUT_MS,
      "photo_text",
    );
    const parsed = safeParse<{ is_product?: boolean; product_name?: string; brand?: string; variant?: string }>(raw);
    if (!parsed) return empty;
    const productName = String(parsed.product_name ?? "").trim();
    const brand = String(parsed.brand ?? "").trim();
    const variant = String(parsed.variant ?? "").trim();
    return {
      is_product: parsed.is_product === true && (productName.length > 0 || brand.length > 0),
      product_name: productName || brand,
      brand: brand || undefined,
      variant: variant || undefined,
    };
  } catch {
    return empty;
  }
}

export async function readInstantProductFrame(
  imageBase64: string,
  mimeType = "image/jpeg",
): Promise<InstantProductFrame> {
  const empty: InstantProductFrame = { is_product: false, product_name: "" };
  try {
    const raw = await callGroqRaw(
      [
        {
          role: "system",
          content:
            'You look at one camera frame from a US grocery app. Decide if a packaged food or drink product is clearly the subject (not a meal, plate, person, shelf of many items, or empty scene). Reply with ONLY JSON: {"is_product": boolean, "brand": string (brand as printed, "" if not visible), "product_name": string (product name as printed on the front, without the brand, "" if unreadable), "variant": string (flavor, variety or style as printed, e.g. "Peanut Butter Dark Chocolate", "" if none)}. Never guess text you cannot read.',
        },
        {
          role: "user",
          content: [
            { type: "text", text: "Read this frame. JSON only." },
            { type: "image_url", image_url: { url: visionImageUrl(imageBase64, mimeType) } },
          ],
        },
      ],
      GROQ_VISION_MODEL,
      INSTANT_FRAME_TIMEOUT_MS,
      "photo_frame",
    );
    const parsed = safeParse<{ is_product?: boolean; product_name?: string; brand?: string; variant?: string }>(raw);
    if (!parsed) return empty;
    const productName = String(parsed.product_name ?? "").trim();
    const brand = String(parsed.brand ?? "").trim();
    const variant = String(parsed.variant ?? "").trim();
    return {
      is_product: parsed.is_product === true && (productName.length > 0 || brand.length > 0),
      product_name: productName || brand,
      brand: brand || undefined,
      variant: variant || undefined,
    };
  } catch {
    return empty;
  }
}

function toPer100gNutrition(nutrition: VisionNutrition | undefined, servingG?: number): ScanNutrition | undefined {
  if (!nutrition) return undefined;
  const toPer100g = (perServing: number | undefined): number | undefined => {
    if (perServing == null) return undefined;
    if (servingG && servingG > 0) {
      const per100g = (perServing * 100) / servingG;
      if (per100g > 10000) return undefined;
      return +per100g.toFixed(2);
    }
    if (perServing > 10000) return undefined;
    return perServing;
  };

  const per100g: ScanNutrition = {
    calories: toPer100g(nutrition.calories),
    protein_g: toPer100g(nutrition.protein_g),
    carbs_g: toPer100g(nutrition.carbs_g),
    fat_g: toPer100g(nutrition.fat_g),
    fiber_g: toPer100g(nutrition.fiber_g),
    sugar_g: toPer100g(nutrition.sugar_g),
    sodium_mg: toPer100g(nutrition.sodium_mg),
    saturated_fat_g: toPer100g(nutrition.saturated_fat_g),
  };
  if (per100g.calories && per100g.calories > 2000) per100g.calories = 2000;
  return per100g;
}

function derivePhotoScanConfidence(vision: VisionProductResult): "high" | "medium" | "low" {
  const hasName = !!vision.product_name?.trim();
  const hasIngredients = !!vision.ingredients?.trim();
  const hasNutrition = !!vision.nutrition && Object.values(vision.nutrition).some((v) => v != null);
  if (hasName && hasIngredients && hasNutrition) return "high";
  if (hasName && (hasIngredients || hasNutrition)) return "medium";
  return "low";
}

async function processMultiStepProductPhotoScan(
  capture: NonNullable<AnalyzeScanRequest["productPhotoCapture"]>,
  profile?: OnboardingProfile | null,
  onQuickResult?: (result: ScanResult) => void,
  onPhotoStageUpdate?: (update: PhotoAnalysisStageUpdate) => void,
): Promise<ScanResult> {
  const mimeType = "image/jpeg";

  onPhotoStageUpdate?.({ stage: "detect", progress: 15, message: "Reading label photos" });
  const [front, ingredientsText, nutritionBlock] = await Promise.all([
    extractProductFrontFromImage(capture.front_base64, mimeType),
    extractIngredientsFromImage(capture.ingredients_base64, mimeType),
    extractNutritionFromImage(capture.nutrition_base64, mimeType),
  ]);
  if (!front.product_name) throw new ProductNotFoundError("photo");

  const visionResult: VisionProductResult = {
    product_name: front.product_name,
    brand: front.brand,
    ingredients: ingredientsText,
    serving_size_g: nutritionBlock.serving_size_g,
    serving_size_display: nutritionBlock.serving_size_display,
    servings_per_container: nutritionBlock.servings_per_container,
    nutrition: nutritionBlock.nutrition,
  };

  onPhotoStageUpdate?.({ stage: "validate", progress: 75, message: "Matching database" });

  const bestMatchProduct = await searchProductByName(visionResult.product_name, visionResult.brand ?? null);

  return scoreVisionProduct(
    visionResult,
    bestMatchProduct,
    {
      front: capture.front_url,
      ingredients: capture.ingredients_url,
      nutrition: capture.nutrition_url,
    },
    "multi_step_product",
    profile,
    onQuickResult,
    onPhotoStageUpdate,
  );
}

/** A name match below this is a different product — never borrow its ingredients. */
const INSTANT_DB_NAME_MATCH_MIN = 0.5;

/**
 * Instant photo mode: score from the frames read so far. The package front names
 * the product; ingredients come from the label (if it was in frame) or from Open
 * Food Facts when the name clearly matches. With neither, throws
 * InstantScanNeedsLabelError so the camera keeps looking for the ingredients panel.
 */
async function processInstantProductPhotoScan(
  capture: InstantProductCapturePayload,
  profile?: OnboardingProfile | null,
  onQuickResult?: (result: ScanResult) => void,
  onPhotoStageUpdate?: (update: PhotoAnalysisStageUpdate) => void,
): Promise<ScanResult> {
  const { frame } = capture;
  if (!frame.product_name) throw new ProductNotFoundError("photo");

  onPhotoStageUpdate?.({ stage: "validate", progress: 40, message: "Matching database" });
  const searched = capture.skip_db_match ? null : await searchProductByName(frame.product_name, frame.brand ?? null);
  const bestMatchProduct =
    searched && nameMatchScore(frame.product_name, searched.name) >= INSTANT_DB_NAME_MATCH_MIN ? searched : null;

  if (!frame.ingredients?.trim() && !bestMatchProduct?.ingredients?.trim()) {
    throw new InstantScanNeedsLabelError(frame.product_name, frame.brand);
  }

  const visionResult: VisionProductResult = {
    product_name: frame.product_name,
    brand: frame.brand,
    ingredients: frame.ingredients,
    serving_size_g: frame.serving_size_g,
    serving_size_display: frame.serving_size_display,
    servings_per_container: frame.servings_per_container,
    nutrition: frame.nutrition,
  };

  return scoreVisionProduct(
    visionResult,
    bestMatchProduct,
    { front: capture.image_url },
    "instant_photo",
    profile,
    onQuickResult,
    onPhotoStageUpdate,
  );
}

/** Shared tail of both photo flows: merge vision + database match, score, explain. */
async function scoreVisionProduct(
  visionResult: VisionProductResult,
  bestMatchProduct: ProductInfo | null,
  imageUrls: ProductPhotoCaptureImages,
  captureMethod: ProductPhotoCaptureMethod,
  profile?: OnboardingProfile | null,
  onQuickResult?: (result: ScanResult) => void,
  onPhotoStageUpdate?: (update: PhotoAnalysisStageUpdate) => void,
): Promise<ScanResult> {
  const visionNutPer100g = toPer100gNutrition(visionResult.nutrition, visionResult.serving_size_g);
  const parsedVision = (() => {
    const raw = visionResult.ingredients?.trim();
    if (!raw) return undefined;
    const split = splitIngredientsRespectingParens(raw);
    return split.length > 0 ? split : [raw];
  })();

  const visionOnlyProduct: ProductInfo = {
    name: visionResult.product_name,
    brand: visionResult.brand ?? "",
    barcode: "",
    imageUrl: undefined,
    ingredients: visionResult.ingredients ?? undefined,
    categories: undefined,
    nutrition: visionNutPer100g ?? {},
    source: "openfoodfacts",
    serving_size_display: visionResult.serving_size_display,
    servings_per_container: visionResult.servings_per_container,
  };

  const scoringProduct: ProductInfo = bestMatchProduct
    ? {
        ...bestMatchProduct,
        name: visionResult.product_name || bestMatchProduct.name,
        brand: visionResult.brand || bestMatchProduct.brand,
        ingredients: visionResult.ingredients || bestMatchProduct.ingredients || undefined,
        nutrition:
          visionNutPer100g && Object.values(visionNutPer100g).some((v) => typeof v === "number")
            ? visionNutPer100g
            : Object.values(bestMatchProduct.nutrition ?? {}).some((v) => typeof v === "number")
              ? bestMatchProduct.nutrition
              : (visionNutPer100g ?? bestMatchProduct.nutrition),
        serving_size_display: visionResult.serving_size_display ?? bestMatchProduct.serving_size_display,
        servings_per_container: visionResult.servings_per_container ?? bestMatchProduct.servings_per_container,
      }
    : visionOnlyProduct;

  const scoringProductNormalized = normalizeProductForScoring(scoringProduct);
  // Instant scans usually read only the front, so judge confidence on the merged
  // record (label + database match) rather than on what the camera alone read.
  const photoConfidence =
    captureMethod === "instant_photo"
      ? derivePhotoScanConfidence({
          ...visionResult,
          ingredients: scoringProductNormalized.ingredients,
          nutrition: scoringProductNormalized.nutrition as VisionNutrition | undefined,
        })
      : derivePhotoScanConfidence(visionResult);
  const scores = computeScoresWithBreakdown(scoringProductNormalized, profile);
  const confidence = photoConfidence === "high" ? scores.confidence : photoConfidence;

  const parsedIngredients = parseProductIngredientList(scoringProductNormalized.ingredients) ?? parsedVision;

  const sourceNote = captureMethod === "instant_photo" ? "Scanned from a photo." : "Scanned from label photos.";
  const summaryBase = `${scoringProductNormalized.name}${scoringProductNormalized.brand ? ` by ${scoringProductNormalized.brand}` : ""}.`;
  const summary =
    confidence === "low"
      ? `${summaryBase} Some label details were unclear — scores may be less precise.`
      : confidence === "medium"
        ? `${summaryBase} ${sourceNote}`
        : `${summaryBase} ${sourceNote}`;

  const baseResult: ScanResult = {
    scan_type: "photo",
    food_name: scoringProductNormalized.name,
    product_name: scoringProductNormalized.name,
    manufacturer: scoringProductNormalized.brand || undefined,
    identified_foods: [scoringProductNormalized.name],
    gut_score: scores.gut_score,
    bloat_score: scores.bloat_score,
    skin_score: scores.skin_score,
    energy_score: scores.energy_score,
    digestion_score: scores.digestion_score,
    confidence,
    capture_method: captureMethod,
    analysis: {
      summary,
      tips: [],
      serving_size_display: scoringProductNormalized.serving_size_display ?? visionResult.serving_size_display,
      servings_per_container: scoringProductNormalized.servings_per_container ?? visionResult.servings_per_container,
    },
    nutrition: scoringProductNormalized.nutrition ?? {},
    image_url: imageUrls.front ?? scoringProductNormalized.imageUrl,
    image_urls: imageUrls,
    barcode: scoringProductNormalized.barcode || undefined,
    ingredients: parsedIngredients ?? [],
  };

  if (onQuickResult) onQuickResult(baseResult);

  onPhotoStageUpdate?.({ stage: "validate", progress: 90, message: "Building your report" });

  let analysis: AnalysisText = { summary: baseResult.analysis.summary, tips: [] };
  let productInsight: Awaited<ReturnType<typeof buildProductInsight>> | undefined;
  try {
    const [analysisResult, insightResult] = await Promise.all([
      generateAnalysisText(scoringProductNormalized, scores, profile, scores.breakdown),
      buildProductInsight(scoringProductNormalized, scores, profile, parsedIngredients),
    ]);
    analysis = analysisResult;
    productInsight = insightResult;
  } catch (llmErr) {
    const msg = llmErr instanceof Error ? llmErr.message : String(llmErr);
    if (!isQuotaError(msg)) {
      console.warn("[analyze-scan] Photo product LLM explanation failed, using defaults:", msg);
    }
    try {
      analysis = await generateAnalysisText(scoringProductNormalized, scores, profile, scores.breakdown);
    } catch {
      /* keep defaults */
    }
    productInsight = await buildProductInsight(scoringProductNormalized, scores, profile, parsedIngredients).catch(
      () => undefined,
    );
  }

  productInsight = unifyProductInsightIngredients(
    productInsight,
    analysis.ingredientAnalysis,
    scoringProductNormalized.name,
    parsedIngredients?.length ?? analysis.ingredientAnalysis?.items?.length,
  );

  if (productInsight && baseResult.image_url && !productInsight.productImageUrl) {
    productInsight = { ...productInsight, productImageUrl: baseResult.image_url };
  }

  return {
    ...baseResult,
    analysis: {
      summary: analysis.summary ?? baseResult.analysis.summary,
      tips: analysis.tips ?? [],
      skin: analysis.skin,
      digestion: analysis.digestion,
      mood: analysis.mood,
      bloatDetails: analysis.bloatDetails,
      impactDetails: analysis.impactDetails,
      goalPrediction: analysis.goalPrediction,
      personalizedInsights: analysis.personalizedInsights,
      ingredientAnalysis: analysis.ingredientAnalysis,
      productInsight,
      serving_size_display: baseResult.analysis.serving_size_display,
      servings_per_container: baseResult.analysis.servings_per_container,
    },
  };
}

function isRetryableError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /network request failed|timed out|timeout|failed to fetch|aborted/i.test(msg);
}

function isQuotaError(msg: string): boolean {
  return /429|quota|resource_exhausted|rate.?limit/i.test(msg);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function warmUpLlm(): void {
  warmUpGroqProxy();
}

export class ProductNotFoundError extends Error {
  constructor(barcode: string) {
    super(
      barcode === "photo"
        ? "We couldn't read the product name — retake the front photo."
        : `Product not found for barcode ${barcode}. Try scanning a different product.`,
    );
    this.name = "ProductNotFoundError";
  }
}

/** Instant mode recognised the product but has no ingredients for it yet — keep the camera looking. */
export class InstantScanNeedsLabelError extends Error {
  constructor(
    readonly productName: string,
    readonly brand?: string,
  ) {
    super(`Found ${productName} — turn it to show the ingredients list.`);
    this.name = "InstantScanNeedsLabelError";
  }
}

export class ChainMenuItemNotFoundError extends Error {
  constructor(chainId: string, menuItemId: string) {
    super(`Menu item not found (${chainId}/${menuItemId}). Try another item or check for app updates.`);
    this.name = "ChainMenuItemNotFoundError";
  }
}

export async function analyzeScan(
  request: AnalyzeScanRequest,
  profile?: OnboardingProfile | null,
  onQuickResult?: (result: ScanResult) => void,
  onPhotoStageUpdate?: (update: PhotoAnalysisStageUpdate) => void,
): Promise<ScanResult> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      if (attempt > 0) await delay(RETRY_DELAY_MS * attempt);

      // ── BARCODE FLOW ────────────────────────────────────────────
      if (request.scan_type === "barcode") {
        if (!request.barcode) throw new Error("Barcode is required");

        console.log("[analyze-scan] Looking up barcode:", request.barcode);
        const curatedIdentity =
          request.curated_product != null
            ? {
                barcode: request.barcode,
                name: request.curated_product.name,
                brand: request.curated_product.brand,
              }
            : getCuratedIdentityForBarcode(request.barcode);

        // Canonical resolution: product cards elsewhere score this same record,
        // so the scan page and every card agree on the Gutsy score.
        const product = await resolveCanonicalProduct(request.barcode, curatedIdentity, {
          priority: !request.background,
        });
        console.log("[analyze-scan] Lookup result:", product ? `Found: ${product.name}` : "Not found");
        if (!product) throw new ProductNotFoundError(request.barcode);

        const curatedDisplay = resolveDiscoverScanDisplay(request.barcode, request.curated_display);

        const productForPipeline = normalizeProductForScoring(product);

        const cachedImageUrl = getCachedProductImageUrl(request.barcode);
        const optimisticImageUrl = pickBestAlternativeImage(
          cachedImageUrl,
          curatedDisplay?.imageUrl,
          productForPipeline.imageUrl,
        );
        let imageUrl =
          optimisticImageUrl && !isHeuristicOffImageUrl(optimisticImageUrl) ? optimisticImageUrl : undefined;
        if (imageUrl) prefetchProductImage(imageUrl);

        const imageRecoveryPromise = resolveProductImageUrl({
          barcode: productForPipeline.barcode,
          name: productForPipeline.name,
          brand: productForPipeline.brand,
          existingUrl: imageUrl,
        }).catch(() => undefined);

        const recallPromise = checkProductRecall({
          barcode: productForPipeline.barcode,
          productName: productForPipeline.name,
          brandName: productForPipeline.brand || "",
          background: request.background,
        }).catch(() => ({ status: "unknown" as const }));

        const computedScores = computeScoresWithBreakdown(productForPipeline, profile);
        const scores = computedScores;

        // 3. Build result with basic analysis (no LLM yet)
        const parsedIngredients = parseProductIngredientList(productForPipeline.ingredients);

        const baseResult: ScanResult = {
          scan_type: "barcode",
          food_name: productForPipeline.name,
          product_name: productForPipeline.name,
          manufacturer: productForPipeline.brand || undefined,
          identified_foods: [product.name],
          gut_score: scores.gut_score,
          bloat_score: scores.bloat_score,
          skin_score: scores.skin_score,
          energy_score: scores.energy_score,
          digestion_score: scores.digestion_score,
          confidence: scores.confidence,
          analysis: {
            summary: `${productForPipeline.name} by ${productForPipeline.brand || "unknown brand"}.`,
            tips: [],
          },
          nutrition: {
            calories: productForPipeline.nutrition.calories,
            protein_g: productForPipeline.nutrition.protein_g,
            carbs_g: productForPipeline.nutrition.carbs_g,
            fat_g: productForPipeline.nutrition.fat_g,
            fiber_g: productForPipeline.nutrition.fiber_g,
            sugar_g: productForPipeline.nutrition.sugar_g,
            sodium_mg: productForPipeline.nutrition.sodium_mg,
            saturated_fat_g: productForPipeline.nutrition.saturated_fat_g,
          },
          barcode: request.barcode,
          image_url: imageUrl,
          ingredients: parsedIngredients,
        };

        // 4. The finished page, from whatever is known so far.
        const assemble = (
          analysis: AnalysisText,
          insight: Awaited<ReturnType<typeof buildProductInsight>> | undefined,
          url: string | undefined,
        ): ScanResult => {
          let productInsight = unifyProductInsightIngredients(
            insight,
            analysis.ingredientAnalysis,
            productForPipeline.name,
            parsedIngredients?.length ?? analysis.ingredientAnalysis?.items?.length,
          );
          if (productInsight && url && !productInsight.productImageUrl) {
            productInsight = { ...productInsight, productImageUrl: url };
          }
          return {
            ...baseResult,
            image_url: url,
            analysis: {
              summary: analysis.summary ?? baseResult.analysis.summary,
              tips: analysis.tips ?? [],
              skin: analysis.skin,
              digestion: analysis.digestion,
              mood: analysis.mood,
              bloatDetails: analysis.bloatDetails,
              impactDetails: analysis.impactDetails,
              goalPrediction: analysis.goalPrediction,
              personalizedInsights: analysis.personalizedInsights,
              ingredientAnalysis: analysis.ingredientAnalysis,
              productInsight,
              serving_size_display: productForPipeline.serving_size_display,
              servings_per_container: productForPipeline.servings_per_container,
            },
          };
        };

        // 5. Show it now: the score, flags and ingredients are final and come from the phone.
        // Only the description and the recall row wait for outside services, each with its
        // own placeholder. (With AI-written text switched on nothing is ready yet, so the
        // screen shows the full skeleton: no insight in the pending result.)
        const allLocal = SCAN_TEXT_SOURCE === "rules" && INGREDIENT_TEXT_SOURCE === "library";
        let finished = false;
        let shown: ScanResult = { ...baseResult, analysis_pending: true };
        const show = (next: ScanResult) => {
          shown = next;
          if (!finished) onQuickResult?.(next);
        };

        // A better photo found while the rest loads updates the page. Once the finished
        // result is out, a late photo must not put it back to loading.
        void imageRecoveryPromise.then((recovered) => {
          const best = imageUrl ? pickBestAlternativeImage(imageUrl, recovered) : recovered;
          if (finished || !best || best === imageUrl) return;
          imageUrl = best;
          show({ ...shown, image_url: best });
        });

        let analysis: AnalysisText = { summary: baseResult.analysis.summary, tips: [] };
        let productInsight: Awaited<ReturnType<typeof buildProductInsight>> | undefined;
        const writeAnalysis = () =>
          generateAnalysisText(productForPipeline, scores, profile, scores.breakdown, { sharedCards: !allLocal });
        const writeInsight = (onPart?: NonNullable<Parameters<typeof buildProductInsight>[4]>["onPart"]) =>
          buildProductInsight(productForPipeline, scores, profile, parsedIngredients, { recallPromise, onPart });

        if (allLocal) {
          analysis = await writeAnalysis().catch(() => analysis);
        } else {
          show(shown);
        }

        const [recoveredImageUrl] = await Promise.all([
          Promise.race([
            imageRecoveryPromise,
            new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), IMAGE_RECOVERY_WAIT_MS)),
          ]),
          (async () => {
            if (allLocal) {
              const local = analysis;
              // Card text for ingredients the app doesn't know may be written by the server
              // right now, which takes seconds: it joins the finished result, nothing waits for it.
              const [insight, cards] = await Promise.all([
                writeInsight((part, waiting) => {
                  if (shown.analysis.productInsight == null) {
                    markProductTiming(request.barcode, "card shown", `score ${scores.gut_score}`);
                  }
                  if (!waiting.summary && !waiting.recall) markProductTiming(request.barcode, "everything shown");
                  show({ ...assemble(local, part, imageUrl), analysis_pending: true, analysis_waiting: waiting });
                }).catch(() => undefined),
                local.ingredientAnalysis ? fillIngredientCards(local.ingredientAnalysis).catch(() => undefined) : undefined,
              ]);
              productInsight = insight;
              if (cards) analysis = { ...local, ingredientAnalysis: cards };
              return;
            }
            try {
              [analysis, productInsight] = await Promise.all([writeAnalysis(), writeInsight()]);
            } catch (llmErr) {
              const msg = llmErr instanceof Error ? llmErr.message : String(llmErr);
              if (!isQuotaError(msg)) {
                console.warn("[analyze-scan] LLM explanation failed, using defaults:", msg);
              }
              analysis = await writeAnalysis().catch(() => analysis);
              productInsight = await writeInsight().catch(() => undefined);
            }
          })(),
        ]);
        finished = true;
        markProductTiming(request.barcode, "finished");

        if (recoveredImageUrl) imageUrl = pickBestAlternativeImage(imageUrl, recoveredImageUrl) ?? imageUrl;
        return assemble(analysis, productInsight, imageUrl);
      }

      // ── CHAIN MENU FLOW ─────────────────────────────────────────
      if (request.scan_type === "chain_menu") {
        if (!request.chain_id || !request.menu_item_id) {
          throw new Error("chain_id and menu_item_id are required");
        }

        const menuItem = getCuratedMenuItem(request.chain_id, request.menu_item_id);
        if (!menuItem) {
          throw new ChainMenuItemNotFoundError(request.chain_id, request.menu_item_id);
        }

        const chainGuide = getChainById(request.chain_id);
        const chainName = chainGuide?.name ?? request.chain_id;
        const product = curatedMenuItemToProductInfo(menuItem, chainName, request.chain_id);
        const productForPipeline = normalizeProductForScoring(product);
        const scores = computeScoresWithBreakdown(productForPipeline, profile);
        const parsedIngredients = parseProductIngredientList(productForPipeline.ingredients);
        const menuImageUri = resolveMenuItemImageUri(request.chain_id, request.menu_item_id);

        const baseResult: ScanResult = {
          scan_type: "chain_menu",
          food_name: productForPipeline.name,
          product_name: productForPipeline.name,
          manufacturer: productForPipeline.brand || undefined,
          identified_foods: [product.name],
          gut_score: scores.gut_score,
          bloat_score: scores.bloat_score,
          skin_score: scores.skin_score,
          energy_score: scores.energy_score,
          digestion_score: scores.digestion_score,
          confidence: scores.confidence,
          analysis: {
            summary: `${productForPipeline.name} from ${chainName}.`,
            tips: [],
          },
          nutrition: {
            calories: productForPipeline.nutrition.calories,
            protein_g: productForPipeline.nutrition.protein_g,
            carbs_g: productForPipeline.nutrition.carbs_g,
            fat_g: productForPipeline.nutrition.fat_g,
            fiber_g: productForPipeline.nutrition.fiber_g,
            sugar_g: productForPipeline.nutrition.sugar_g,
            sodium_mg: productForPipeline.nutrition.sodium_mg,
            saturated_fat_g: productForPipeline.nutrition.saturated_fat_g,
          },
          chain_id: request.chain_id,
          menu_item_id: request.menu_item_id,
          source_url: menuItem.sourceUrl,
          chain_allergens: menuItem.allergens,
          image_url: menuImageUri || undefined,
          ingredients: parsedIngredients,
        };

        if (onQuickResult) onQuickResult(baseResult);

        let analysis: AnalysisText = {
          summary: baseResult.analysis.summary,
          tips: [],
        };
        let productInsight: Awaited<ReturnType<typeof buildProductInsight>> | undefined;
        try {
          const [analysisResult, insightResult] = await Promise.all([
            generateAnalysisText(productForPipeline, scores, profile, scores.breakdown),
            buildProductInsight(productForPipeline, scores, profile, parsedIngredients),
          ]);
          analysis = analysisResult;
          productInsight = insightResult;
        } catch (llmErr) {
          const msg = llmErr instanceof Error ? llmErr.message : String(llmErr);
          if (!isQuotaError(msg)) {
            console.warn("[analyze-scan] Chain menu LLM explanation failed, using defaults:", msg);
          }
          try {
            analysis = await generateAnalysisText(productForPipeline, scores, profile, scores.breakdown);
          } catch {
            /* keep defaults */
          }
          productInsight = await buildProductInsight(productForPipeline, scores, profile, parsedIngredients).catch(
            () => undefined,
          );
        }

        productInsight = unifyProductInsightIngredients(
          productInsight,
          analysis.ingredientAnalysis,
          productForPipeline.name,
          parsedIngredients?.length ?? analysis.ingredientAnalysis?.items?.length,
        );

        return {
          ...baseResult,
          analysis: {
            summary: analysis.summary ?? baseResult.analysis.summary,
            tips: analysis.tips ?? [],
            skin: analysis.skin,
            digestion: analysis.digestion,
            mood: analysis.mood,
            bloatDetails: analysis.bloatDetails,
            impactDetails: analysis.impactDetails,
            goalPrediction: analysis.goalPrediction,
            personalizedInsights: analysis.personalizedInsights,
            ingredientAnalysis: analysis.ingredientAnalysis,
            productInsight,
            serving_size_display: productForPipeline.serving_size_display,
            servings_per_container: productForPipeline.servings_per_container,
          },
        };
      }

      // ── INSTANT PHOTO FLOW: live frames, no shutter ──
      if (request.productInstantCapture) {
        onPhotoStageUpdate?.({ stage: "detect", progress: 10, message: "Product found" });
        const instantResult = await processInstantProductPhotoScan(
          request.productInstantCapture,
          profile,
          onQuickResult,
          onPhotoStageUpdate,
        );
        onPhotoStageUpdate?.({ stage: "validate", progress: 96, message: "Finishing analysis" });
        return instantResult;
      }

      // ── PHOTO FLOW: 3-step product label scan ──
      if (!request.productPhotoCapture) {
        throw new Error("productPhotoCapture is required for photo scan");
      }

      onPhotoStageUpdate?.({ stage: "detect", progress: 5, message: "Starting analysis" });
      const photoResult = await processMultiStepProductPhotoScan(
        request.productPhotoCapture,
        profile,
        onQuickResult,
        onPhotoStageUpdate,
      );
      onPhotoStageUpdate?.({ stage: "validate", progress: 96, message: "Finishing analysis" });
      return photoResult;
    } catch (e) {
      lastError = e;

      if (
        e instanceof ProductNotFoundError ||
        // The lookup already asked twice; the user decides when to try again.
        e instanceof IngredientsUnavailableError ||
        e instanceof ChainMenuItemNotFoundError ||
        e instanceof InstantScanNeedsLabelError
      )
        throw e;

      const msg = e instanceof Error ? e.message : String(e);

      if (isQuotaError(msg)) throw e;

      if (!isRetryableError(e) || attempt >= MAX_RETRIES) throw e;
    }
  }
  throw lastError;
}
