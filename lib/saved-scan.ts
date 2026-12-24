/**
 * A scan saved in History, turned back into the result its page shows, and a small
 * in-memory store of the ones loaded ahead (see lib/preload).
 */
import { finalizeAlternativesForDisplay } from "@/lib/alternative-display-filter";
import { loadAlternativesForScanResult } from "@/lib/alternatives-loader";
import { reconcileAlternatives } from "@/lib/canonical-alternatives";
import { loadCanonicalThroughServer } from "@/lib/canonical-product";
import { prefetchProductImage } from "@/lib/off-image";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { enrichAlternativeProductsWithImages, type AlternativeProduct } from "@/lib/product-alternatives";
import { supabase } from "@/lib/supabase";
import type { ScanResult } from "@/types/scan";

const KEEP_MS = 30 * 60_000;
const MAX_SCANS = 120;

export type SavedScan = {
  result: ScanResult;
  /** Swaps as they were saved with the scan, with the scores of that day. */
  savedAlternatives: AlternativeProduct[];
};
type Entry = SavedScan & { at: number; swaps: AlternativeProduct[] | null; swapsProfile: string | null };

const scans = new Map<string, Entry>();

/** Normalize analysis from DB: parse JSON if needed, preserve all keys so the scan result page shows the same forecast, key insights, and "what you can do now" as the original scan (single source of truth). */
function normalizeAnalysis(raw: unknown): ScanResult["analysis"] {
  if (raw == null) return { summary: "", tips: [] };
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return { summary: "", tips: [] };
    }
  }
  if (typeof raw !== "object" || Array.isArray(raw)) return { summary: "", tips: [] };
  const a = raw as Record<string, unknown>;
  // Ensure nested AI content is objects (in case DB returned stringified JSON)
  const goalPrediction = a.goalPrediction;
  const parsedGoalPrediction =
    goalPrediction != null && typeof goalPrediction === "object" && !Array.isArray(goalPrediction)
      ? goalPrediction
      : typeof goalPrediction === "string"
        ? (() => {
            try {
              const p = JSON.parse(goalPrediction);
              return p && typeof p === "object" ? p : undefined;
            } catch {
              return undefined;
            }
          })()
        : undefined;
  const personalizedInsights = a.personalizedInsights;
  const parsedInsights =
    Array.isArray(personalizedInsights)
      ? personalizedInsights
      : typeof personalizedInsights === "string"
        ? (() => {
            try {
              const p = JSON.parse(personalizedInsights);
              return Array.isArray(p) ? p : [];
            } catch {
              return undefined;
            }
          })()
        : undefined;
  const ingredientAnalysisRaw = a.ingredientAnalysis;
  const parsedIngredientAnalysis =
    ingredientAnalysisRaw != null && typeof ingredientAnalysisRaw === "object" && !Array.isArray(ingredientAnalysisRaw)
      ? ingredientAnalysisRaw
      : typeof ingredientAnalysisRaw === "string"
        ? (() => {
            try {
              const p = JSON.parse(ingredientAnalysisRaw);
              return p && typeof p === "object" && Array.isArray(p.items) ? p : undefined;
            } catch {
              return undefined;
            }
          })()
        : undefined;
  return {
    ...a,
    summary: typeof a.summary === "string" ? a.summary : "",
    tips: Array.isArray(a.tips) ? a.tips : [],
    ...(parsedGoalPrediction != null ? { goalPrediction: parsedGoalPrediction } : {}),
    ...(parsedInsights != null ? { personalizedInsights: parsedInsights } : {}),
    ...(parsedIngredientAnalysis != null ? { ingredientAnalysis: parsedIngredientAnalysis } : {}),
    serving_size_display: typeof a.serving_size_display === "string" ? a.serving_size_display : undefined,
    servings_per_container: typeof a.servings_per_container === "number" ? a.servings_per_container : undefined,
  } as ScanResult["analysis"];
}

function normalizeNutrition(raw: unknown): ScanResult["nutrition"] {
  if (raw == null) return {};
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw) as object;
    } catch {
      return {};
    }
  }
  if (typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as ScanResult["nutrition"];
}

function normalizeImageUrls(raw: unknown): ScanResult["image_urls"] | undefined {
  if (raw == null) return undefined;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  if (typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const urls = {
    front: typeof obj.front === "string" ? obj.front : undefined,
    ingredients: typeof obj.ingredients === "string" ? obj.ingredients : undefined,
    nutrition: typeof obj.nutrition === "string" ? obj.nutrition : undefined,
  };
  return urls.front || urls.ingredients || urls.nutrition ? urls : undefined;
}

function normalizeIngredientAnalysis(raw: unknown): ScanResult["analysis"]["ingredientAnalysis"] | undefined {
  if (raw == null) return undefined;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  if (typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const parsed = raw as {
    items?: Array<{ displayName?: unknown; impact?: unknown; whyMatters?: unknown }>;
    redCount?: unknown;
    yellowCount?: unknown;
    greenCount?: unknown;
  };
  if (!Array.isArray(parsed.items)) return undefined;
  return {
    items: parsed.items
      .filter((it) => it && typeof it === "object")
      .map((it) => ({
        displayName: typeof it.displayName === "string" ? it.displayName : "Unknown",
        impact:
          it.impact === "negative" || it.impact === "moderate" || it.impact === "positive"
            ? it.impact
            : "moderate",
        whyMatters: typeof it.whyMatters === "string" ? it.whyMatters : "Relevant to overall health.",
      })),
    redCount: typeof parsed.redCount === "number" ? parsed.redCount : 0,
    yellowCount: typeof parsed.yellowCount === "number" ? parsed.yellowCount : 0,
    greenCount: typeof parsed.greenCount === "number" ? parsed.greenCount : 0,
  };
}

/** Normalize saved alternatives from DB (product + scores + whyBetter + mode). */
function normalizeAlternatives(raw: unknown): AlternativeProduct[] {
  if (raw == null) return [];
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is AlternativeProduct => {
      if (!item || typeof item !== "object") return false;
      const o = item as Record<string, unknown>;
      return (
        o.product != null &&
        typeof o.product === "object" &&
        o.scores != null &&
        typeof o.scores === "object"
      );
    }) as AlternativeProduct[];
}


// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToResult(data: any): ScanResult {
  const analysis = normalizeAnalysis(data.analysis);
  const ingredientAnalysis =
    analysis.ingredientAnalysis ?? normalizeIngredientAnalysis(data.ingredient_analysis);
  const analysisWithIngredient = ingredientAnalysis
    ? { ...analysis, ingredientAnalysis }
    : analysis;
  const nutrition = normalizeNutrition(data.nutrition);
  const analysisAny = analysisWithIngredient as unknown as Record<string, unknown>;
  const manufacturer = (typeof analysisAny?.manufacturer === "string" ? analysisAny.manufacturer : null) ?? null;
  const ingredients = Array.isArray(analysisAny?.ingredients) ? analysisAny.ingredients as string[] : [];
  const gutFromAnalysis = typeof analysisAny?.gut_score === "number" ? analysisAny.gut_score : undefined;
  return {
    scan_type: data.scan_type as "photo" | "barcode" | "manual",
    food_name: data.food_name,
    product_name: data.product_name ?? undefined,
    identified_foods: Array.isArray(data.identified_foods) ? data.identified_foods : [],
    bloat_score: typeof data.bloat_score === "number" ? data.bloat_score : 50,
    skin_score: typeof data.skin_score === "number" ? data.skin_score : 5,
    energy_score: typeof data.energy_score === "number" ? data.energy_score : 5,
    digestion_score: typeof data.digestion_score === "number" ? data.digestion_score : 5,
    gut_score: typeof data.gut_score === "number" ? data.gut_score : gutFromAnalysis ?? (typeof data.bloat_score === "number" ? data.bloat_score : 50),
    analysis: analysisWithIngredient,
    nutrition,
    image_url: data.image_url ?? null,
    image_urls: normalizeImageUrls(data.image_urls),
    capture_method:
      data.capture_method === "multi_step_product" || data.capture_method === "instant_photo"
        ? data.capture_method
        : undefined,
    confidence:
      data.confidence === "high" || data.confidence === "medium" || data.confidence === "low"
        ? data.confidence
        : undefined,
    barcode: data.barcode ?? null,
    manufacturer: manufacturer ?? undefined,
    ingredients: ingredients.length > 0 ? ingredients : undefined,
  };
}

/** The user signed in on this phone, without a network call. */
async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  if (data.session?.user) return data.session.user.id;
  const { data: checked } = await supabase.auth.getUser();
  return checked.user?.id ?? null;
}

async function fetchScans(ids: string[]): Promise<Map<string, SavedScan>> {
  const found = new Map<string, SavedScan>();
  const userId = await currentUserId();
  if (!userId || ids.length === 0) return found;
  const { data, error } = await supabase.from("meal_scans").select("*").in("id", ids).eq("user_id", userId);
  if (error) throw error;
  for (const row of data ?? []) {
    found.set(String(row.id), { result: rowToResult(row), savedAlternatives: normalizeAlternatives(row.alternatives) });
  }
  return found;
}

function getEntry(id: string): Entry | null {
  const entry = scans.get(id);
  if (!entry) return null;
  if (Date.now() - entry.at > KEEP_MS) {
    scans.delete(id);
    return null;
  }
  return entry;
}

/** The scan if it was loaded ahead, right now, or null. */
export function peekSavedScan(id: string): SavedScan | null {
  return getEntry(id);
}

/** A saved scan's swaps, already re-scored for these answers, or null. */
export function peekSavedScanSwaps(id: string, profile: OnboardingProfile | null): AlternativeProduct[] | null {
  const entry = getEntry(id);
  return entry?.swaps && entry.swapsProfile === JSON.stringify(profile) ? entry.swaps : null;
}

/** Load several saved scans in one query. */
export async function preloadSavedScans(ids: string[]): Promise<void> {
  const wanted = ids.filter((id) => !getEntry(id));
  const found = await fetchScans(wanted);
  for (const [id, scan] of found) {
    scans.set(id, { ...scan, at: Date.now(), swaps: null, swapsProfile: null });
    prefetchProductImage(scan.result.image_url ?? undefined);
  }
  while (scans.size > MAX_SCANS) scans.delete(scans.keys().next().value as string);
}

/** One saved scan for its page. Null when it isn't there; throws when it can't be loaded. */
export async function loadSavedScan(id: string): Promise<SavedScan | null> {
  const ready = getEntry(id);
  if (ready) return ready;
  return (await fetchScans([id])).get(id) ?? null;
}

/**
 * Saved alternatives carry the scores from when the scan was made. Re-score them from
 * the canonical product records so each card matches the page it opens.
 */
export async function rescoreSavedAlternatives(
  saved: AlternativeProduct[],
  profile: OnboardingProfile | null,
  result: ScanResult,
): Promise<AlternativeProduct[]> {
  const rescored = await reconcileAlternatives(saved, profile, result);
  const enriched = await enrichAlternativeProductsWithImages(rescored, result.barcode ?? undefined);
  const shown = finalizeAlternativesForDisplay(result, enriched);
  // None fit any more (they added an allergy or a diet since): look for ones that do.
  return shown.length > 0 ? shown : loadAlternativesForScanResult(result, profile, { maxCount: 6 });
}

/** Get a loaded scan's swaps ready too. */
export async function preloadSavedScanSwaps(id: string, profile: OnboardingProfile | null): Promise<void> {
  const entry = getEntry(id);
  if (!entry || peekSavedScanSwaps(id, profile)) return;
  if (entry.savedAlternatives.length > 0) {
    await loadCanonicalThroughServer(entry.savedAlternatives.map((a) => a.product.barcode ?? ""));
  }
  const swaps =
    entry.savedAlternatives.length > 0
      ? await rescoreSavedAlternatives(entry.savedAlternatives, profile, entry.result)
      : await loadAlternativesForScanResult(entry.result, profile, { maxCount: 6 });
  if (swaps.length === 0) return;
  entry.swaps = swaps;
  entry.swapsProfile = JSON.stringify(profile);
  for (const s of swaps) prefetchProductImage(s.product.imageUrl);
}

/** The saved row changed (or the user signed out): load it again next time. */
export function forgetSavedScan(id?: string | null): void {
  if (id) scans.delete(id);
  else if (id === undefined) scans.clear();
}
