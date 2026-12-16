import { FadeIn } from "@/components/SkeletonCard";
import { ScanResultSkeleton } from "@/components/scan-result/ScanResultSkeleton";
import { isOwnThumbFor } from "@/lib/search-thumbs";
import { Colors, Fonts } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { analyzeScan, ProductNotFoundError } from "@/lib/analyze-scan";
import { isOpenFoodFactsRateLimited } from "@/lib/product-lookup";
import { loadAlternativesForScanResult, prefetchAlternativesForScan } from "@/lib/alternatives-loader";
import { reconcileAlternatives } from "@/lib/canonical-alternatives";
import { parseDiscoverScanRouteParams } from "@/lib/curated-product-resolve";
import { prefetchBarcodeScan } from "@/lib/discover-scan-prefetch";
import { prefetchMenuItemImage } from "@/lib/prefetch-discover-assets";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import { persistMealScan, resolveAuthUserForPersist } from "@/lib/persist-meal-scan";
import { checkAndTriggerScanAchievements } from "@/lib/notification-integration";
import { checkAndTriggerReview } from "@/lib/review-prompt";
import { ReviewPromptModal } from "@/components/ReviewPromptModal";
import {
  enrichAlternativeProductsWithImages,
  type AlternativeProduct,
} from "@/lib/product-alternatives";
import { finalizeAlternativesForDisplay } from "@/lib/alternative-display-filter";
import { resolveProductImageUrl } from "@/lib/product-image-recovery";
import { getPendingScanResult } from "@/lib/scan-result-store";
import { isNetworkRequestFailure } from "@/lib/network-errors";
import { supabase } from "@/lib/supabase";
import type { ScanResult } from "@/types/scan";
import { rememberMyProduct } from "@/lib/live-search";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { ScanResultSheet } from "@/components/scan-result/ScanResultSheet";
import { TRIP_DECISION_BAR_HEIGHT, TripDecisionBar } from "@/components/trip/TripDecisionBar";
import { getProductInsightFromScan } from "@/lib/scan-result/map-legacy-scan";
import { closeCartSheet } from "@/lib/trip/cart-sheet-state";
import { gotItems } from "@/lib/trip/trip-logic";
import { swapInTrip } from "@/lib/trip/trip-store";
import { useActiveTrip } from "@/lib/trip/use-active-trip";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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

async function checkAchievementsAfterScan(
  userId: string,
  gutScore: number | null | undefined,
  onShowReview: () => void,
) {
  await new Promise<void>((r) => setTimeout(r, 1500));
  const { data } = await supabase
    .from("user_profiles")
    .select("current_streak, total_scans")
    .eq("id", userId)
    .single();
  if (!data) return;
  await checkAndTriggerScanAchievements(
    data.total_scans ?? 0,
    data.current_streak ?? 0,
    gutScore ?? undefined,
  );
  // Reuse the already-fetched (post-delay) profile so total_scans is fresh.
  void checkAndTriggerReview(
    data.total_scans ?? 0,
    gutScore ?? undefined,
    onShowReview,
  );
}

export default function ScanResultScreen() {
  // Verify user has paid access before rendering
  const hasPremiumAccess = usePremiumAccessGuard();

  const router = useRouter();
  const scanNext = () => {
    // The page may have been opened from the cart, which would still cover the camera.
    closeCartSheet();
    router.push("/(tabs)/scan");
  };
  // Opened from a link, a notification or a restored app, this page can be the only
  // screen: there is nothing to go back to, so back goes Home instead of doing nothing.
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  };
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    id?: string;
    barcode?: string;
    productName?: string;
    brandName?: string;
    imageUrl?: string;
    gutScore?: string;
    bloatScore?: string;
    skinScore?: string;
    digestionScore?: string;
    energyScore?: string;
    scoreConfidence?: string;
    chainId?: string;
    menuItemId?: string;
    viewOnly?: string;
    /** What the search row showed: only used to say which product failed to load, never for scoring. */
    hintName?: string;
    hintBrand?: string;
    hintImage?: string;
    /** Set when opened from Better Alternatives during a shopping trip: the scanned product this could replace. */
    swapFromName?: string;
    swapFromBrand?: string;
    swapFromBarcode?: string;
    swapFromScore?: string;
  }>();
  const insets = useSafeAreaInsets();
  const activeTrip = useActiveTrip();
  const [swapping, setSwapping] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const [savedAlternatives, setSavedAlternatives] = useState<AlternativeProduct[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [alternativesLoading, setAlternativesLoading] = useState(false);
  const [reviewPromptVisible, setReviewPromptVisible] = useState(false);
  const alternativesRequestIdRef = useRef(0);
  const savedScanIdRef = useRef<string | null>(null);
  const [savedScanId, setSavedScanId] = useState<string | null>(null);
  const pendingResultConsumedRef = useRef(false);
  // saveScanToHistory can run twice for the same scan (once immediately, once
  // again when alternatives finish loading) — only check achievements once
  // per scan id so milestone notifications don't fire twice.
  const achievementsCheckedScanIdsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  async function saveScanToHistory(
    scanResult: ScanResult,
    alternatives?: AlternativeProduct[],
    existingScanId?: string | null,
  ): Promise<string | null> {
    const scanId = existingScanId ?? savedScanIdRef.current;
    const outcome = await persistMealScan({
      result: scanResult,
      alternatives,
      existingScanId: scanId,
      queryClient,
    });
    if (outcome.ok && outcome.scanId) {
      savedScanIdRef.current = outcome.scanId;
      if (isMountedRef.current) setSavedScanId(outcome.scanId);
      if (!achievementsCheckedScanIdsRef.current.has(outcome.scanId)) {
        achievementsCheckedScanIdsRef.current.add(outcome.scanId);
        void resolveAuthUserForPersist().then((user) => {
          if (!user) return;
          void checkAchievementsAfterScan(
            user.id,
            scanResult.gut_score,
            () => {
              if (isMountedRef.current) setReviewPromptVisible(true);
            },
          );
        });
      }
      return outcome.scanId;
    }
    if (!outcome.ok) {
      console.warn("[scan-result] Failed to persist scan:", outcome.error);
    }
    return savedScanIdRef.current;
  }

  async function loadAlternativesForResult(
    scanResult: ScanResult,
    userProfile: OnboardingProfile | null,
    options?: { persist?: boolean; existingScanId?: string | null },
  ) {
    const requestId = alternativesRequestIdRef.current + 1;
    alternativesRequestIdRef.current = requestId;

    setAlternativesLoading(true);
    try {
      const alts = await loadAlternativesForScanResult(scanResult, userProfile, {
        maxCount: 6,
        onEarlyResults: (partial) => {
          if (alternativesRequestIdRef.current === requestId) {
            setSavedAlternatives(partial);
          }
        },
      });
      if (alternativesRequestIdRef.current !== requestId) return;
      if (isMountedRef.current) setSavedAlternatives(alts);
      if (alts.length > 0 && options?.persist !== false) {
        void saveScanToHistory(scanResult, alts, options?.existingScanId);
      }
    } catch {
      if (alternativesRequestIdRef.current !== requestId) return;
      setSavedAlternatives([]);
    } finally {
      if (alternativesRequestIdRef.current === requestId) {
        setAlternativesLoading(false);
      }
    }
  }

  useEffect(() => {
    loadScanResult();
    getOnboardingProfile().then(setProfile);
  }, [
    params.id,
    params.barcode,
    params.productName,
    params.brandName,
    params.imageUrl,
    params.gutScore,
    params.chainId,
    params.menuItemId,
    params.viewOnly,
  ]);

  async function loadScanResult() {
    setLoading(true);
    setLoadError(null);
    savedScanIdRef.current = params.id ? String(params.id) : null;
    setSavedScanId(savedScanIdRef.current);
    try {
      if (params.chainId && params.menuItemId) {
        const activeProfile = profile ?? (await getOnboardingProfile());
        if (!profile) setProfile(activeProfile);
        const chainId = String(params.chainId);
        const menuItemId = String(params.menuItemId);
        prefetchMenuItemImage(chainId, menuItemId);
        let quickShown = false;
        const scanResult = await analyzeScan(
          {
            scan_type: "chain_menu",
            chain_id: chainId,
            menu_item_id: menuItemId,
          },
          activeProfile,
          (quick) => {
            if (!quickShown) {
              quickShown = true;
              setResult(quick);
              setLoading(false);
            }
          },
        );
        setResult(scanResult);
        setSavedAlternatives(null);
        setLoading(false);
        const viewOnly = params.viewOnly === "1";
        if (viewOnly) {
          void loadAlternativesForResult(scanResult, activeProfile, { persist: false });
        } else {
          const scanId = await saveScanToHistory(scanResult);
          void loadAlternativesForResult(scanResult, activeProfile, { existingScanId: scanId });
        }
        return;
      }

      if (params.barcode) {
        const activeProfile = profile ?? (await getOnboardingProfile());
        if (!profile) setProfile(activeProfile);
        const barcode = String(params.barcode);
        const viewOnly = params.viewOnly === "1";
        const discoverScan = parseDiscoverScanRouteParams({
          barcode,
          productName: params.productName ? String(params.productName) : undefined,
          brandName: params.brandName ? String(params.brandName) : undefined,
          imageUrl: params.imageUrl ? String(params.imageUrl) : undefined,
          gutScore: params.gutScore ? String(params.gutScore) : undefined,
          bloatScore: params.bloatScore ? String(params.bloatScore) : undefined,
          skinScore: params.skinScore ? String(params.skinScore) : undefined,
          digestionScore: params.digestionScore ? String(params.digestionScore) : undefined,
          energyScore: params.energyScore ? String(params.energyScore) : undefined,
          scoreConfidence: params.scoreConfidence ? String(params.scoreConfidence) : undefined,
        });
        prefetchBarcodeScan(
          discoverScan.barcode,
          {
            name: discoverScan.curated_product?.name ?? "",
            brand: discoverScan.curated_product?.brand,
            imageUrl: discoverScan.curated_display?.imageUrl,
          },
          { curated: discoverScan.curated_product != null, via: "product page" },
        );
        let quickShown = false;
        const scanResult = await analyzeScan(
          {
            scan_type: "barcode",
            barcode: discoverScan.barcode,
            ...(discoverScan.curated_product ? { curated_product: discoverScan.curated_product } : {}),
            ...(discoverScan.curated_display ? { curated_display: discoverScan.curated_display } : {}),
          },
          activeProfile,
          (quick) => {
            // Start finding swaps now, while the rest of the scan finishes.
            prefetchAlternativesForScan(quick, activeProfile);
            setResult(quick);
            if (!quickShown) {
              quickShown = true;
              setLoading(false);
            }
          },
        );
        setResult(scanResult);
        setLoading(false);
        setSavedAlternatives(null);
        // Opened products show first in search next time, straight from the phone.
        rememberMyProduct({
          barcode: scanResult.barcode ?? discoverScan.barcode,
          name: scanResult.product_name ?? scanResult.food_name ?? "",
          brand: scanResult.manufacturer ?? "",
          imageUrl: scanResult.image_url,
        });
        if (viewOnly) {
          void loadAlternativesForResult(scanResult, activeProfile, {
            persist: false,
          });
        } else {
          const scanId = await saveScanToHistory(scanResult);
          void loadAlternativesForResult(scanResult, activeProfile, { existingScanId: scanId });
        }
        return;
      }

      if (params.id) {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          setLoading(false);
          return;
        }

        const { data, error } = await supabase
          .from("meal_scans")
          .select("*")
          .eq("id", params.id)
          .eq("user_id", user.id)
          .single();

        if (error) throw error;

        if (data) {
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
          const scanResult: ScanResult = {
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
          setResult(scanResult);
          const cachedAlternatives = normalizeAlternatives(data.alternatives);
          const activeProfile = profile ?? (await getOnboardingProfile());
          if (!profile) setProfile(activeProfile);
          if (cachedAlternatives.length > 0) {
            // Saved alternatives carry the scores from when this scan was made.
            // Re-score them from the canonical product records so each card
            // matches the scan page it opens. Show a loading state meanwhile
            // rather than numbers that might change on tap.
            setSavedAlternatives(null);
            setAlternativesLoading(true);
            void reconcileAlternatives(cachedAlternatives, activeProfile, scanResult)
              .then((reconciled) =>
                enrichAlternativeProductsWithImages(reconciled, scanResult.barcode ?? undefined),
              )
              .then((enriched) => {
                if (!isMountedRef.current) return;
                setSavedAlternatives(finalizeAlternativesForDisplay(scanResult, enriched));
              })
              .catch(() => {
                if (isMountedRef.current) setSavedAlternatives([]);
              })
              .finally(() => {
                if (isMountedRef.current) setAlternativesLoading(false);
              });
          } else {
            setSavedAlternatives(cachedAlternatives);
          }
          if (cachedAlternatives.length === 0) {
            void loadAlternativesForResult(scanResult, activeProfile, {
              existingScanId: String(params.id),
            });
          }

          if (scanResult.barcode && scanResult.scan_type === "barcode") {
            void resolveProductImageUrl({
              barcode: scanResult.barcode,
              name: scanResult.product_name ?? scanResult.food_name ?? "",
              brand: scanResult.manufacturer ?? "",
              existingUrl: scanResult.image_url ?? undefined,
            }).then((recovered) => {
              if (!recovered || recovered === scanResult.image_url) return;
              setResult((prev) => (prev ? { ...prev, image_url: recovered } : prev));
            });
          }
        }
      } else if (!pendingResultConsumedRef.current) {
        const pending = getPendingScanResult();
        if (pending) pendingResultConsumedRef.current = true;
        setResult(pending);
        setSavedAlternatives(null);
      }
    } catch (err) {
      if (err instanceof ProductNotFoundError) console.warn("Scan result: product not found", params.barcode);
      else console.error("Error loading scan result:", err);
      if (isNetworkRequestFailure(err)) {
        setLoadError("We couldn't load this scan. Check your connection and try again.");
      } else if (err instanceof ProductNotFoundError && params.barcode) {
        // Never a silent dead end: say what happened and offer a retry.
        setLoadError(
          isOpenFoodFactsRateLimited()
            ? "The product database is busy right now. Try again in a few seconds."
            : "We couldn't find ingredients or nutrition for this product yet.",
        );
      }
    } finally {
      setLoading(false);
    }
  }

  if (!hasPremiumAccess || loading) {
    return (
      <ScanResultSkeleton
        onBack={() => goBack()}
        onScanAgain={params.swapFromName ? undefined : scanNext}
        preview={
          hasPremiumAccess && params.hintName
            ? {
                name: String(params.hintName),
                brand: params.hintBrand ? String(params.hintBrand) : null,
                imageUrl: params.hintImage ? String(params.hintImage) : null,
              }
            : undefined
        }
      />
    );
  }

  if (!result) {
    const hintName = params.hintName ? String(params.hintName) : null;
    const hintBrand = params.hintBrand ? String(params.hintBrand) : null;
    const hintImage = params.hintImage ? String(params.hintImage) : null;
    return (
      <View style={styles.container}>
        {hintName ? (
          <View style={styles.hintCard}>
            {hintImage ? <Image source={{ uri: hintImage }} style={styles.hintImage} resizeMode="contain" /> : null}
            <View style={styles.hintText}>
              <Text style={styles.hintName} numberOfLines={2}>
                {hintName}
              </Text>
              {hintBrand ? <Text style={styles.hintBrand}>{hintBrand}</Text> : null}
            </View>
          </View>
        ) : null}
        <Text style={styles.message}>
          {loadError ?? "No scan result found."}
        </Text>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (loadError ? loadScanResult() : goBack())}
        >
          <Text style={styles.backBtnText}>{loadError ? "Try Again" : "Go Back"}</Text>
        </TouchableOpacity>
        {loadError ? (
          <TouchableOpacity style={styles.backBtn} onPress={() => goBack()}>
            <Text style={styles.backBtnText}>Go Back</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  // Opened from a trip's Better Alternatives: offer to swap the scanned product for this one.
  const swapFrom =
    activeTrip && params.swapFromName
      ? {
          name: String(params.swapFromName),
          brand: params.swapFromBrand ? String(params.swapFromBrand) : null,
          barcode: params.swapFromBarcode ? String(params.swapFromBarcode) : null,
          score: params.swapFromScore && Number.isFinite(Number(params.swapFromScore)) ? Number(params.swapFromScore) : null,
        }
      : null;

  const handleSwapHere = async () => {
    if (!swapFrom || swapping) return;
    setSwapping(true);
    try {
      const insight = getProductInsightFromScan(result, null, profile);
      await swapInTrip(swapFrom, {
        name: insight.productName || result.product_name || result.food_name,
        brand: insight.brandName || result.manufacturer || null,
        barcode: result.barcode ?? null,
        score: Number.isFinite(insight.gutsyScore) ? Math.round(insight.gutsyScore) : null,
      });
      // Back to the scanned product, which now shows the swap with Undo.
      goBack();
    } catch (error) {
      console.warn("[trip] swap failed:", error);
    } finally {
      setSwapping(false);
    }
  };

  // Opened from search with our CDN copy of this product's photo: keep showing it (already
  // on screen and cached) instead of downloading the same photo again from OFF.
  const hintPhoto = params.hintImage ? String(params.hintImage) : undefined;
  const shownResult = isOwnThumbFor(hintPhoto, result.barcode) ? { ...result, image_url: hintPhoto! } : result;

  return (
    <FadeIn visible={true} style={{ flex: 1 }}>
      <ScanResultSheet
        variant="page"
        result={shownResult}
        profile={profile}
        onDismiss={() => goBack()}
        onContinue={() => {}}
        savedScanId={savedScanId}
        onScanAgain={scanNext}
        fromOnboarding={false}
        savedAlternatives={savedAlternatives}
        // Show swaps as soon as any are ready; the skeleton only while there are none yet.
        alternativesLoading={savedAlternatives === null || (alternativesLoading && savedAlternatives.length === 0)}
        footerOverlayHeight={swapFrom ? TRIP_DECISION_BAR_HEIGHT + insets.bottom : undefined}
      />
      {swapFrom && activeTrip ? (
        <TripDecisionBar
          cartCount={gotItems(activeTrip).length}
          bottomInset={insets.bottom}
          disabled={swapping}
          swapOffer={{
            originalShortName: swapFrom.brand || swapFrom.name,
            onKeep: () => goBack(),
            onSwap: () => void handleSwapHere(),
          }}
        />
      ) : null}
      <ReviewPromptModal
        visible={reviewPromptVisible}
        onClose={() => setReviewPromptVisible(false)}
      />
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Colors.background,
    padding: rp(24),
  },
  message: {
    marginTop: rs(12),
    fontSize: rf(16),
    color: Colors.textSecondary,
  },
  backBtn: {
    marginTop: rs(16),
    paddingVertical: rs(12),
    paddingHorizontal: rs(24),
  },
  backBtnText: {
    fontSize: rf(16),
    color: Colors.primary,
    fontWeight: "600",
  },
  hintCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    alignSelf: "stretch",
    padding: rs(12),
    borderRadius: rs(16),
    backgroundColor: "#FFFFFF",
  },
  hintImage: { width: rs(56), height: rs(56), borderRadius: rs(10) },
  hintText: { flex: 1, minWidth: 0, gap: rs(2) },
  hintName: { fontFamily: Fonts.cardTitle, fontSize: rf(16), color: Colors.text },
  hintBrand: { fontFamily: Fonts.body, fontSize: rf(13), color: Colors.textSecondary },
});
