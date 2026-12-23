import { ScanResultColors } from "@/constants/theme";
import { getCachedCanonicalProduct } from "@/lib/canonical-product";
import type { ProductInfo } from "@/lib/product-lookup";
import { getProductInsightFromScan } from "@/lib/scan-result/map-legacy-scan";
import { checkProductRecall, RECALL_MATCH_VERSION, type RecallCheckResult } from "@/lib/product-recalls";
import { getScanFavoriteStatus, setScanFavorite } from "@/lib/favorites";
import { isProductSaved, saveProduct, unsaveProduct } from "@/lib/saved-products";
import { useQueryClient } from "@tanstack/react-query";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import type { ProductAlternative, ProductInsight } from "@/types/product-scan";
import type { ScanResult } from "@/types/scan";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AdditiveRouteParams } from "./AtAGlanceCard";
import type { AlternativeSwapControls } from "./BetterAlternativesCard";
import { BestSwapCard } from "./BestSwapCard";
import { DesignIcon } from "./DesignIcons";
import { FlagListCard, splitFlags } from "./FlagListCard";
import { RecallAlertBanner } from "./RecallAlertBanner";
import type { IngredientRouteParams } from "./IngredientAnalysisCard";
import { IngredientsDropdown } from "./IngredientsDropdown";
import { NutritionFactsDropdown } from "./NutritionFactsDropdown";
import { ProductInfoCard, type RecallRouteParams } from "./ProductInfoCard";
import { ChainMenuSourceCard } from "./ChainMenuSourceCard";
import { ProductFeedbackButton } from "./ProductFeedbackButton";
import { ScanResultCTAs } from "./ScanResultCTAs";
import { ScanResultSkeletonSections } from "./ScanResultSkeleton";
import { ShareScanButton } from "./ShareScanButton";
import { hasNutrition } from "@/lib/scan-result/nutrition-facts";
import { H_PAD, SECTION_GAP } from "./scan-result-styles";
import { rp, rs } from "@/lib/hooks/use-responsive";

/** Space above the header when nothing (no status bar) sits over the top. */
export const SHEET_TOP_PADDING = 8;

interface ProductScanResultScreenProps {
  result: ScanResult;
  profile?: OnboardingProfile | null;
  /** Ad/marketing hook ingredient to surface first on the scan result. */
  hookIngredient?: string;
  /** Id of the persisted meal_scans row, once saved — enables the favorite toggle. */
  savedScanId?: string | null;
  savedAlternatives: AlternativeProduct[] | null;
  alternativesLoading?: boolean;
  scrollEnabled?: boolean;
  /**
   * Pad the top past the status bar. Off inside a drag sheet, which adds that
   * room itself as its top slides under the status bar.
   */
  clearStatusBar?: boolean;
  dragHandlers?: any;
  onDismiss: () => void;
  onExpand?: () => void;
  /** The user started scrolling the content (a collapsed sheet opens to full screen). */
  onContentScrollStart?: () => void;
  onScanAgain?: () => void;
  onContinue?: () => void;
  onSelectAlternative: (alt: ProductAlternative) => void;
  onRecallPress: (params: RecallRouteParams) => void;
  onAdditivePress: (params: AdditiveRouteParams) => void;
  onIngredientPress: (params: IngredientRouteParams) => void;
  fromOnboarding?: boolean;
  alternativesLocked?: boolean;
  onLockedAlternativePress?: () => void;
  /** Extra space at the end of the scroll for an overlaid footer (e.g. shopping-trip bar). */
  extraBottomPadding?: number;
  /** Shopping trip only: Swap buttons in the Better Alternatives dropdowns. */
  alternativeSwap?: AlternativeSwapControls;
  /** Rendered above the product card (onboarding's "rescored for you" card). */
  topSlot?: React.ReactNode;
  /** Rendered right under the product card (onboarding's "isn't about you yet" card). */
  afterScoreSlot?: React.ReactNode;
  /** Only the product card and slots: onboarding's first scan saves the rest for after the questions. */
  hideDetails?: boolean;
  /** Onboarding demo scan: no header actions, feedback or bottom CTAs — the demo screen owns those. */
  demo?: boolean;
}

export function ProductScanResultScreen({
  result,
  profile,
  hookIngredient,
  savedScanId,
  savedAlternatives,
  alternativesLoading,
  scrollEnabled = true,
  clearStatusBar = true,
  dragHandlers,
  onDismiss,
  onExpand,
  onContentScrollStart,
  onScanAgain,
  onContinue,
  onSelectAlternative,
  onRecallPress,
  onAdditivePress,
  onIngredientPress,
  fromOnboarding = false,
  alternativesLocked = false,
  onLockedAlternativePress,
  extraBottomPadding = 0,
  alternativeSwap,
  topSlot,
  afterScoreSlot,
  hideDetails = false,
  demo = false,
}: ProductScanResultScreenProps) {
  const insets = useSafeAreaInsets();
  // Nothing to show yet but the name and photo. Normally the first result already has the
  // whole page, with placeholders only for the rows in `analysis_waiting`.
  const pending = Boolean(result.analysis_pending) && !result.analysis.productInsight;

  const baseInsight: ProductInsight = useMemo(
    () => getProductInsightFromScan(result, savedAlternatives, profile),
    [result, savedAlternatives, profile],
  );

  // When the stored insight was built with an old matching version, re-run the recall
  // check live and override the display — this corrects stale DB results (e.g. a Mars bar
  // showing the Combos recall because the old code matched on company name alone).
  const [liveRecall, setLiveRecall] = useState<RecallCheckResult | null>(null);
  useEffect(() => {
    if (baseInsight.recallMatchVersion === RECALL_MATCH_VERSION) return;
    const barcode = result.barcode ?? undefined;
    const productName = result.product_name ?? result.food_name ?? "";
    const brandName = result.manufacturer ?? baseInsight.brandName ?? "";
    if (!barcode && !productName) return;
    let cancelled = false;
    void checkProductRecall({ barcode, productName, brandName }).then((r) => {
      if (!cancelled) setLiveRecall(r);
    });
    return () => {
      cancelled = true;
    };
  }, [
    baseInsight.recallMatchVersion,
    result.barcode,
    result.product_name,
    result.food_name,
    result.manufacturer,
    baseInsight.brandName,
  ]);

  const insight: ProductInsight = useMemo(() => {
    if (!liveRecall) return baseInsight;
    return {
      ...baseInsight,
      recallStatus: liveRecall.status,
      recallDetails: liveRecall.details,
      recallHistory: liveRecall.history,
      recallMatchKind: liveRecall.matchKind,
      recallMatchVersion: RECALL_MATCH_VERSION,
    };
  }, [baseInsight, liveRecall]);

  const alternatives = insight.alternatives;
  // The main action stays pinned at the bottom, except in trips / onboarding where other footers own that space.
  const stickyScan = Boolean(onScanAgain) && !fromOnboarding && !demo && extraBottomPadding === 0;
  // The first real scan has no back button, so its way forward can't sit at the end of a long page.
  const stickyContinue = fromOnboarding && !demo && Boolean(onContinue);
  const { concerns, positives } = useMemo(() => splitFlags(insight.healthFlags), [insight.healthFlags]);

  // The scanned product's record for the "vs" facts: the same canonical record
  // its score came from. Without one (photo scans), compare on ingredients only.
  const scannedProduct: ProductInfo | null = useMemo(() => {
    const cached = result.barcode ? getCachedCanonicalProduct(result.barcode) : null;
    if (cached) return cached;
    const ingredients = result.ingredients?.join(", ");
    if (!ingredients) return null;
    return {
      name: insight.productName,
      brand: insight.brandName,
      barcode: result.barcode ?? "",
      ingredients,
      nutrition: {},
      source: "openfoodfacts",
    };
  }, [result.barcode, result.ingredients, insight.productName, insight.brandName]);
  const scannedShortName = insight.brandName || insight.productName;

  // A scanned product is saved by flagging its scan; a product only opened (from a swap, Discover…)
  // has no scan, so it goes in the separate saved-products list. Either way the bookmark works.
  const barcode = result.barcode || undefined;
  // Saving needs an account, which doesn't exist yet on the first onboarding scan.
  const canSave = !fromOnboarding && (Boolean(savedScanId) || Boolean(barcode));
  const [isFavorite, setIsFavorite] = useState(false);
  const [favoritePending, setFavoritePending] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    const read = savedScanId
      ? getScanFavoriteStatus(savedScanId)
      : barcode
        ? isProductSaved(barcode)
        : Promise.resolve(false);
    setIsFavorite(false);
    void read.then((value) => {
      if (!cancelled) setIsFavorite(value);
    });
    return () => {
      cancelled = true;
    };
  }, [savedScanId, barcode, demo]);

  const handleToggleFavorite = async () => {
    if (!canSave || favoritePending) return;
    const next = !isFavorite;
    setIsFavorite(next); // optimistic
    setFavoritePending(true);
    try {
      if (savedScanId) {
        await setScanFavorite(savedScanId, next);
        void queryClient.invalidateQueries({ queryKey: ["allScans"] });
      } else if (barcode) {
        if (next) {
          await saveProduct({
            barcode,
            productName: insight.productName,
            brandName: insight.brandName,
            imageUrl: insight.productImageUrl,
            gutScore: insight.gutsyScore,
          });
        } else {
          await unsaveProduct(barcode);
        }
        void queryClient.invalidateQueries({ queryKey: ["savedProducts"] });
      }
    } catch (error) {
      console.error("[ProductScanResultScreen] Failed to update favorite:", error);
      setIsFavorite(!next); // revert on failure
      Alert.alert(next ? "Couldn't save" : "Couldn't remove", "Something went wrong. Please try again.");
    } finally {
      setFavoritePending(false);
    }
  };

  return (
    <View
      style={[
        styles.root,
        { paddingTop: clearStatusBar ? Math.max(insets.top, SHEET_TOP_PADDING) : SHEET_TOP_PADDING },
      ]}
    >
      {demo ? null : (
        <View style={styles.header}>
          {fromOnboarding ? (
            <View style={styles.headerSpacer} />
          ) : (
            <Pressable
              style={styles.iconBtn}
              onPress={onDismiss}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <DesignIcon name="back" color={ScanResultColors.textPrimary} size={rp(20)} />
            </Pressable>
          )}
          <View style={styles.headerActions}>
            {canSave ? (
              <Pressable
                style={styles.iconBtn}
                onPress={handleToggleFavorite}
                disabled={favoritePending}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={isFavorite ? "Remove from saved products" : "Save this product"}
              >
                <DesignIcon
                  name="bookmark"
                  color={isFavorite ? ScanResultColors.primary : ScanResultColors.textPrimary}
                  fill={isFavorite ? ScanResultColors.primary : "none"}
                  size={rp(19)}
                />
              </Pressable>
            ) : null}
            <ShareScanButton insight={insight} variant="icon" />
          </View>
        </View>
      )}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: (stickyScan || stickyContinue ? 110 : 44) + insets.bottom + extraBottomPadding },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={scrollEnabled}
        onScrollBeginDrag={onContentScrollStart}
      >
        {pending ? (
          <ScanResultSkeletonSections
            preview={{ name: insight.productName, brand: insight.brandName, imageUrl: insight.productImageUrl ?? null }}
          />
        ) : (
          <>
          {topSlot ? (
            <>
              {topSlot}
              <View style={styles.gap} />
            </>
          ) : null}
          {insight.recallStatus === "found" && insight.recallDetails ? (
            <>
              <RecallAlertBanner insight={insight} onRecallPress={onRecallPress} />
              <View style={styles.gap} />
            </>
          ) : null}
          <ProductInfoCard
            hideImpact={hideDetails}
            recallLocked={hideDetails}
            insight={insight}
            waiting={result.analysis_pending ? result.analysis_waiting : undefined}
            barcode={result.barcode ?? undefined}
            hookIngredient={hookIngredient}
            bloatScore={result.bloat_score}
            skinScore={result.skin_score}
            digestionScore={result.digestion_score}
            energyScore={result.energy_score}
            impactDetails={result.analysis.impactDetails}
            captureMethod={result.capture_method}
            scanConfidence={result.confidence}
              onRecallPress={onRecallPress}
          />
          <View style={styles.gap} />
          {afterScoreSlot ? (
            <>
              {afterScoreSlot}
              <View style={styles.gap} />
            </>
          ) : null}
          {hideDetails ? null : (
            <>
              {concerns.length > 0 ? (
                <>
                  <FlagListCard title="What's not great" flags={concerns} tone="concern" />
                  <View style={styles.gap} />
                </>
              ) : null}
              {positives.length > 0 ? (
                <>
                  <FlagListCard title="What's good" flags={positives} tone="positive" />
                  <View style={styles.gap} />
                </>
              ) : null}
              <BestSwapCard
                alternatives={alternatives}
                currentScore={insight.gutsyScore}
                loading={alternativesLoading}
                alternativesLocked={alternativesLocked}
                onSelectAlternative={onSelectAlternative}
                onLockedAlternativePress={onLockedAlternativePress}
                scannedProduct={scannedProduct}
                scannedShortName={scannedShortName}
                scannedImageUrl={insight.productImageUrl}
                scannedBarcode={result.barcode ?? undefined}
                scannedFullName={insight.productName}
                scannedImageSource={insight.productImageSource}
                swap={alternativeSwap}
                canFavorite={canSave}
                isFavorite={isFavorite}
                onToggleFavorite={handleToggleFavorite}
              />
              <View style={styles.gap} />
              {result.scan_type === "chain_menu" && result.source_url ? (
                <>
                  <ChainMenuSourceCard
                    chainName={result.manufacturer ?? "chain"}
                    sourceUrl={result.source_url}
                    allergens={result.chain_allergens}
                  />
                  <View style={styles.gap} />
                </>
              ) : null}
              {insight.ingredients.length > 0 || (result.ingredients?.length ?? 0) > 0 ? (
                <>
                  <IngredientsDropdown
                    ingredients={insight.ingredients}
                    rawLabelIngredients={result.ingredients}
                    additivesCount={insight.atAGlance.additivesCount}
                    seedOils={insight.atAGlance.seedOils}
                    realFoodRatio={insight.atAGlance.realFoodRatio}
                    productContext={{
                      productName: insight.productName,
                      brandName: insight.brandName,
                      gutsyScore: insight.gutsyScore,
                      hasAlternatives: alternatives.length > 0,
                      productImageUrl: insight.productImageUrl,
                    }}
                    onIngredientPress={onIngredientPress}
                  />
                  <View style={styles.gap} />
                </>
              ) : null}
              {hasNutrition(result.nutrition) ? (
                <>
                  <NutritionFactsDropdown
                    nutrition={result.nutrition}
                    servingDisplay={result.analysis.serving_size_display}
                  />
                  <View style={styles.gap} />
                </>
              ) : null}
            </>
          )}
          {demo ? null : (
            <ProductFeedbackButton
              context={{
                scanId: savedScanId,
                barcode: result.barcode,
                productName: insight.productName,
                brandName: insight.brandName,
                gutsyScore: insight.gutsyScore,
              }}
            />
          )}
          {stickyScan || stickyContinue || demo ? null : (
            <>
              <View style={styles.gap} />
              <ScanResultCTAs onScanAgain={onScanAgain} />
            </>
          )}
          </>
        )}
      </ScrollView>
      {stickyScan || stickyContinue ? (
        <LinearGradient
          colors={["rgba(248,249,246,0)", ScanResultColors.background]}
          locations={[0, 0.35]}
          style={[styles.stickyBar, { paddingBottom: 14 + insets.bottom }]}
          pointerEvents="box-none"
        >
          <ScanResultCTAs
            onContinue={stickyContinue ? onContinue : undefined}
            onScanAgain={stickyContinue ? undefined : onScanAgain}
          />
        </LinearGradient>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ScanResultColors.background,
  },
  header: {
    width: "100%",
    maxWidth: rp(640),
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: H_PAD,
    paddingBottom: rs(8),
    minHeight: rs(52),
  },
  iconBtn: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    backgroundColor: ScanResultColors.card,
    borderWidth: 1,
    borderColor: "#E3E8E4",
    alignItems: "center",
    justifyContent: "center",
  },
  headerActions: { flex: 1, flexDirection: "row", justifyContent: "flex-end", gap: rs(8) },
  headerSpacer: { width: rs(44) },
  stickyBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: rs(24),
    paddingHorizontal: H_PAD,
    alignItems: "center",
  },
  scroll: { flex: 1 },
  scrollContent: {
    width: "100%",
    maxWidth: rp(640),
    alignSelf: "center",
    paddingHorizontal: H_PAD,
    paddingTop: rs(8),
  },
  gap: { height: SECTION_GAP - 6 },
});
