import { rememberMyProduct } from "@/lib/live-search";
import {
  serializeAlternativesForStorage,
  type AlternativeProduct,
} from "@/lib/product-alternatives";
import { forgetSavedScan } from "@/lib/saved-scan";
import { ensureUserProfileRow } from "@/lib/subscription-access";
import { updateUserStreak } from "@/lib/streak-calculator";
import { supabase } from "@/lib/supabase";
import type { ScanResult } from "@/types/scan";
import type { QueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";

export type PersistMealScanResult = {
  ok: boolean;
  scanId: string | null;
  error?: string;
  code?: string;
  usedCoreColumnsOnly?: boolean;
};

export type PersistMealScanOptions = {
  result: ScanResult;
  alternatives?: AlternativeProduct[];
  existingScanId?: string | null;
  queryClient?: QueryClient;
  /** Skip extended columns (for manual retry or DBs missing newer migrations). */
  forceCoreColumns?: boolean;
};

const EXTENDED_PAYLOAD_KEYS = new Set([
  "capture_method",
  "image_urls",
  "confidence",
  "ingredient_analysis",
  "alternatives",
]);

function roundScore(value: number | undefined | null): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null;
}

function isMissingColumnError(code: string | undefined, message: string): boolean {
  if (code === "PGRST204") return true;
  return /could not find the .* column/i.test(message);
}

/**
 * Resolve auth user from the locally persisted session first (instant), only
 * hitting the network getUser() validation when no session exists. RLS
 * enforces user_id server-side regardless, and this avoids stacking 5s-timeout
 * network calls on the cold-start path.
 */
export async function resolveAuthUserForPersist(): Promise<User | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session?.user) return session.user;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ?? null;
}

export function invalidateScanQueries(queryClient: QueryClient, userId?: string): void {
  queryClient.invalidateQueries({ queryKey: ["scansForDay"] });
  queryClient.invalidateQueries({ queryKey: ["allScans"] });
  queryClient.invalidateQueries({ queryKey: ["recentScans"] });
  queryClient.invalidateQueries({ queryKey: ["userStats"] });
  queryClient.invalidateQueries({ queryKey: ["userProfile"] });
  queryClient.invalidateQueries({ queryKey: ["gutScore"] });
  queryClient.invalidateQueries({ queryKey: ["weekData"] });
  if (userId) {
    queryClient.invalidateQueries({ queryKey: ["userProfile", userId] });
    queryClient.invalidateQueries({ queryKey: ["allScans", userId] });
    queryClient.invalidateQueries({ queryKey: ["recentScans", userId] });
  }
  void queryClient.refetchQueries({ queryKey: ["recentScans"] });
  void queryClient.refetchQueries({ queryKey: ["userStats"] });
  void queryClient.refetchQueries({ queryKey: ["gutScore"] });
  void queryClient.refetchQueries({ queryKey: ["weekData"] });
}

function buildMealScanPayload(
  result: ScanResult,
  alternatives?: AlternativeProduct[],
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    scan_type: result.scan_type,
    food_name: result.food_name || result.product_name || "Scanned item",
    product_name: result.product_name ?? result.food_name ?? null,
    identified_foods: Array.isArray(result.identified_foods) ? result.identified_foods : [],
    barcode: result.barcode ?? null,
    image_url: result.image_url ?? null,
    image_storage_path: result.image_storage_path ?? null,
    image_urls: result.image_urls ?? null,
    capture_method: result.capture_method ?? null,
    confidence: result.confidence ?? null,
    gut_score: roundScore(result.gut_score),
    bloat_score: roundScore(result.bloat_score),
    skin_score: roundScore(result.skin_score),
    energy_score: roundScore(result.energy_score),
    digestion_score: roundScore(result.digestion_score),
    analysis: {
      ...result.analysis,
      manufacturer: result.manufacturer,
      ingredients: result.ingredients,
      gut_score: result.gut_score,
    },
    ingredient_analysis: result.analysis.ingredientAnalysis ?? null,
    nutrition: result.nutrition ?? {},
    ai_confidence:
      typeof result.ai_confidence === "number" && Number.isFinite(result.ai_confidence)
        ? result.ai_confidence
        : null,
  };

  if (alternatives !== undefined) {
    payload.alternatives = serializeAlternativesForStorage(alternatives);
  }

  return payload;
}

function toCorePayload(payload: Record<string, unknown>): Record<string, unknown> {
  const core: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (!EXTENDED_PAYLOAD_KEYS.has(key)) {
      core[key] = value;
    }
  }
  return core;
}

type WriteScanOutcome = {
  ok: boolean;
  scanId: string | null;
  error?: string;
  code?: string;
};

async function writeMealScanRow(
  userId: string,
  payload: Record<string, unknown>,
  existingScanId: string | null | undefined,
): Promise<WriteScanOutcome> {
  if (existingScanId) {
    const { data, error } = await supabase
      .from("meal_scans")
      .update(payload)
      .eq("id", existingScanId)
      .eq("user_id", userId)
      .select("id")
      .single();

    if (error) {
      return {
        ok: false,
        scanId: existingScanId,
        error: error.message,
        code: error.code,
      };
    }

    return { ok: true, scanId: data?.id ?? existingScanId };
  }

  const { data, error } = await supabase
    .from("meal_scans")
    .insert({ ...payload, user_id: userId, logged_as_eaten: false })
    .select("id")
    .single();

  if (error) {
    return {
      ok: false,
      scanId: null,
      error: error.message,
      code: error.code,
    };
  }

  return { ok: true, scanId: data?.id ?? null };
}

export async function persistMealScan(
  options: PersistMealScanOptions,
): Promise<PersistMealScanResult> {
  const { result, alternatives, existingScanId, queryClient, forceCoreColumns } = options;
  if (result.barcode) {
    // Scanned products show first in search, straight from the phone.
    rememberMyProduct({
      barcode: result.barcode,
      name: result.product_name ?? result.food_name ?? "",
      brand: result.manufacturer ?? "",
      imageUrl: result.image_url,
    });
  }

  try {
    const user = await resolveAuthUserForPersist();
    if (!user) {
      console.warn("[scan-persist] No authenticated user — scan not saved");
      return {
        ok: false,
        scanId: existingScanId ?? null,
        error: "Not signed in",
        code: "no_user",
      };
    }

    try {
      await ensureUserProfileRow(user.id);
    } catch (profileError) {
      console.warn(
        "[scan-persist] ensureUserProfileRow failed (continuing):",
        profileError instanceof Error ? profileError.message : profileError,
      );
    }

    const fullPayload = buildMealScanPayload(result, alternatives);
    const initialPayload = forceCoreColumns ? toCorePayload(fullPayload) : fullPayload;
    let usedCoreColumnsOnly = forceCoreColumns;

    let write = await writeMealScanRow(user.id, initialPayload, existingScanId);

    if (
      !write.ok &&
      !forceCoreColumns &&
      write.error &&
      isMissingColumnError(write.code, write.error)
    ) {
      console.warn("[scan-persist] Retrying with core columns only:", write.error);
      write = await writeMealScanRow(
        user.id,
        toCorePayload(fullPayload),
        existingScanId,
      );
      if (write.ok) {
        usedCoreColumnsOnly = true;
        console.log("[scan-persist] Saved with core columns only");
      }
    }

    if (!write.ok) {
      console.warn("[scan-persist] Write failed:", write.error, write.code);
      return {
        ok: false,
        scanId: write.scanId,
        error: write.error,
        code: write.code,
      };
    }

    if (existingScanId) forgetSavedScan(existingScanId);
    if (queryClient) {
      invalidateScanQueries(queryClient, user.id);
    }
    void updateUserStreak(user.id);

    return {
      ok: true,
      scanId: write.scanId,
      usedCoreColumnsOnly,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn("[scan-persist] Unexpected error:", message);
    return {
      ok: false,
      scanId: existingScanId ?? null,
      error: message,
      code: "unexpected",
    };
  }
}
