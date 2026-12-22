import { FadeIn } from "@/components/SkeletonCard";
import { ScanResultSkeleton } from "@/components/scan-result/ScanResultSkeleton";
import { isOwnThumbFor } from "@/lib/search-thumbs";
import { Colors, Fonts } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { analyzeScan, ProductNotFoundError } from "@/lib/analyze-scan";
import { isOpenFoodFactsRateLimited } from "@/lib/product-lookup";
import { loadAlternativesForScanResult, prefetchAlternativesForScan } from "@/lib/alternatives-loader";
import { parseDiscoverScanRouteParams } from "@/lib/curated-product-resolve";
import { prefetchBarcodeScan } from "@/lib/discover-scan-prefetch";
import { prefetchMenuItemImage } from "@/lib/prefetch-discover-assets";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import { persistMealScan, resolveAuthUserForPersist } from "@/lib/persist-meal-scan";
import { checkAndTriggerScanAchievements } from "@/lib/notification-integration";
import { checkAndTriggerReview } from "@/lib/review-prompt";
import { ReviewPromptModal } from "@/components/ReviewPromptModal";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import { getPreparedSwaps, openProductPage, peekPreparedProduct } from "@/lib/preload/prepared-products";
import { loadSavedScan, peekSavedScan, peekSavedScanSwaps, rescoreSavedAlternatives } from "@/lib/saved-scan";
import { track } from "@/lib/analytics";
import { markProductTiming } from "@/lib/product-timing";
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
  // Loaded ahead by the card that was tapped (lib/preload): on screen from the first frame.
  const [ready] = useState(() => {
    if (params.id) {
      const scan = peekSavedScan(String(params.id));
      return scan ? { result: scan.result, swaps: null, profile: null } : null;
    }
    return params.barcode && !params.chainId ? peekPreparedProduct(String(params.barcode)) : null;
  });
  const [result, setResult] = useState<ScanResult | null>(ready?.result ?? null);
  const [loading, setLoading] = useState(!ready);
  const [profile, setProfile] = useState<OnboardingProfile | null>(ready?.profile ?? null);
  const [savedAlternatives, setSavedAlternatives] = useState<AlternativeProduct[] | null>(ready?.swaps ?? null);
  const firstLoadRef = useRef(true);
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
    const prepared = scanResult.barcode ? getPreparedSwaps(scanResult.barcode, userProfile) : null;
    if (prepared) {
      alternativesRequestIdRef.current += 1;
      setSavedAlternatives(prepared);
      setAlternativesLoading(false);
      track("swaps_loaded", { first_ms: 0, first_source: "preloaded", final_ms: 0, count: prepared.length });
      if (options?.persist !== false) void saveScanToHistory(scanResult, prepared, options?.existingScanId);
      return;
    }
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
    // A page that was ready stays on screen while this checks it's still current.
    if (!(firstLoadRef.current && ready)) setLoading(true);
    firstLoadRef.current = false;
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
        // Always the current answers: a page made ready before a diet change is rebuilt.
        const activeProfile = await getOnboardingProfile();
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
        if (!ready) {
          prefetchBarcodeScan(
            discoverScan.barcode,
            {
              name: discoverScan.curated_product?.name ?? "",
              brand: discoverScan.curated_product?.brand,
              imageUrl: discoverScan.curated_display?.imageUrl,
            },
            { curated: discoverScan.curated_product != null, via: "product page" },
          );
        }
        let quickShown = false;
        const scanResult = await openProductPage(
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
        if (ready) markProductTiming(discoverScan.barcode, "opened from preload");
        if (!getPreparedSwaps(discoverScan.barcode, activeProfile)) setSavedAlternatives(null);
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
        const scanId = String(params.id);
        const saved = await loadSavedScan(scanId);
        if (saved) {
          const { result: scanResult, savedAlternatives: cachedAlternatives } = saved;
          setResult(scanResult);
          setLoading(false);
          const activeProfile = profile ?? (await getOnboardingProfile());
          if (!profile) setProfile(activeProfile);
          const preparedSwaps = peekSavedScanSwaps(scanId, activeProfile);
          if (preparedSwaps) {
            setSavedAlternatives(preparedSwaps);
          } else if (cachedAlternatives.length > 0) {
            // Re-scored first, with a loading state meanwhile, rather than showing
            // numbers that might change on tap.
            setSavedAlternatives(null);
            setAlternativesLoading(true);
            void rescoreSavedAlternatives(cachedAlternatives, activeProfile, scanResult)
              .then((rescored) => {
                if (isMountedRef.current) setSavedAlternatives(rescored);
              })
              .catch(() => {
                if (isMountedRef.current) setSavedAlternatives([]);
              })
              .finally(() => {
                if (isMountedRef.current) setAlternativesLoading(false);
              });
          }
          // No swaps saved with it: find some, and save them to the scan.
          if (cachedAlternatives.length === 0) {
            if (preparedSwaps) void saveScanToHistory(scanResult, preparedSwaps, scanId);
            else void loadAlternativesForResult(scanResult, activeProfile, { existingScanId: scanId });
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
    <FadeIn visible={true} duration={ready ? 1 : undefined} style={{ flex: 1 }}>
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
