import { PreloadProduct } from "@/components/preload/PreloadProduct";
import { Shimmer } from "@/components/SkeletonCard";
import { ProductPhoto } from "@/components/ui/ProductPhoto";
import { Fonts, ScanResultColors } from "@/constants/theme";
import {
  ALREADY_BEST_IN_CATEGORY_MIN_SCORE,
  ALTERNATIVES_FALLBACK_MAX_SCORE,
  getAlternativesEmptyMessage,
} from "@/lib/alternative-archetypes";
import { getCachedCanonicalProduct } from "@/lib/canonical-product";
import { isHeuristicOffImageUrl, normalizeOffImageUrl } from "@/lib/off-image";
import { getCuratedSeedImageUrl, pickBestAlternativeImage, resolveProductImageUrl } from "@/lib/product-image-recovery";
import type { ProductInfo } from "@/lib/product-lookup";
import { getScoreTier } from "@/lib/scan-result/risk-colors";
import { compareForSwap, type SwapComparison } from "@/lib/swap-compare";
import type { ProductAlternative } from "@/types/product-scan";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useState } from "react";
import { LayoutAnimation, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { SwapComparePanel, type AlternativeSwapControls } from "./BetterAlternativesCard";
import { DesignIcon } from "./DesignIcons";
import { BestSwapSkeleton } from "./ScanResultSkeleton";
import { cardStyles } from "./scan-result-styles";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { useSearchPhotos } from "@/lib/search-thumbs";

const SECONDARY = "#5F6E62";

interface BestSwapCardProps {
  alternatives: ProductAlternative[];
  currentScore: number;
  loading?: boolean;
  alternativesLocked?: boolean;
  onSelectAlternative: (alt: ProductAlternative) => void;
  onLockedAlternativePress?: () => void;
  scannedProduct?: ProductInfo | null;
  scannedShortName: string;
  /** Photo of the product being viewed, shown on the left. */
  scannedImageUrl?: string;
  scannedBarcode?: string;
  scannedFullName?: string;
  scannedImageSource?: ImageSourcePropType;
  swap?: AlternativeSwapControls;
  /** Save-as-favorite for the "already the best" card. Hidden when the scan isn't saved. */
  canFavorite?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

function ScorePill({ score }: { score: number }) {
  const tier = getScoreTier(score);
  return (
    <View style={[styles.pill, { backgroundColor: tier.bg }]}>
      <View style={[styles.dot, { backgroundColor: tier.color }]} />
      <Text style={[styles.pillText, { color: tier.text }]}>{Math.round(score)}</Text>
    </View>
  );
}

/** A product photo: the stored link when it's good, otherwise one recovered from the product databases. */
function useProductImage(input: {
  url?: string;
  barcode?: string;
  name: string;
  brand: string;
}): { uri?: string; settled: boolean } {
  const { url, barcode, name, brand } = input;
  const initial = useMemo(() => {
    const best = pickBestAlternativeImage(url, getCuratedSeedImageUrl(barcode));
    return best && !isHeuristicOffImageUrl(best) ? normalizeOffImageUrl(best) : undefined;
  }, [url, barcode]);
  const [state, setState] = useState<{ uri?: string; settled: boolean }>({ uri: initial, settled: !!initial });

  useEffect(() => {
    setState({ uri: initial, settled: !!initial });
    if (initial || !name) return;
    let cancelled = false;
    void resolveProductImageUrl({
      barcode: barcode ?? "",
      name,
      brand,
      existingUrl: pickBestAlternativeImage(url, getCuratedSeedImageUrl(barcode)),
    })
      .then((recovered) => {
        if (!cancelled) setState({ uri: recovered || undefined, settled: true });
      })
      .catch(() => {
        if (!cancelled) setState({ uri: undefined, settled: true });
      });
    return () => {
      cancelled = true;
    };
  }, [initial, barcode, name, brand, url]);

  return state;
}

function Photo({ uri, source, settled, label, height = rs(108) }: { uri?: string; source?: ImageSourcePropType; settled: boolean; label: string; height?: number }) {
  const src = source ?? (uri ? { uri } : null);
  return (
    <View style={[styles.photo, { height }]} accessibilityLabel={label}>
      {src ? (
        <ProductPhoto source={src} recyclingKey={uri ?? label} priority="high" />
      ) : settled ? null : (
        <Shimmer width="100%" height={height} borderRadius={rs(14)} />
      )}
    </View>
  );
}

/** "Better swap": the single best alternative, side by side with the product you're looking at. */
export function BestSwapCard({
  alternatives,
  currentScore,
  loading,
  alternativesLocked,
  onSelectAlternative,
  onLockedAlternativePress,
  scannedProduct,
  scannedShortName,
  scannedImageUrl,
  scannedBarcode,
  scannedFullName,
  scannedImageSource,
  swap,
  canFavorite,
  isFavorite,
  onToggleFavorite,
}: BestSwapCardProps) {
  const best = useMemo(
    () =>
      alternatives.reduce<ProductAlternative | null>(
        (top, alt) => (!top || alt.gutsyScore > top.gutsyScore ? alt : top),
        null,
      ),
    [alternatives],
  );
  const photoFor = useSearchPhotos(best?.barcode ? [{ barcode: best.barcode, imageUrl: best.imageUrl }] : []);
  const altImage = useProductImage({
    url: (best?.barcode ? photoFor(best.barcode).url : undefined) ?? best?.imageUrl,
    barcode: best?.barcode,
    name: best?.productName ?? "",
    brand: best?.brandName ?? "",
  });
  const scannedImage = useProductImage({
    url: scannedImageSource ? undefined : scannedImageUrl,
    barcode: scannedBarcode,
    name: scannedImageSource ? "" : scannedFullName ?? scannedShortName,
    brand: scannedShortName,
  });
  const [compareOpen, setCompareOpen] = useState(false);

  const comparison: SwapComparison | null = useMemo(() => {
    if (!best?.barcode || !scannedProduct || alternativesLocked) return null;
    const record = getCachedCanonicalProduct(best.barcode);
    if (!record) return null;
    const result = compareForSwap(scannedProduct, record);
    return result.rows.length >= 2 ? result : null;
  }, [best, scannedProduct, alternativesLocked]);

  if (loading) {
    return <BestSwapSkeleton />;
  }

  if (!best) {
    // Nothing beats it. A top score is a win to celebrate, not an empty list.
    if (currentScore >= ALREADY_BEST_IN_CATEGORY_MIN_SCORE) {
      return (
        <View style={[cardStyles.card, styles.card]}>
          <View style={styles.header}>
            <View style={styles.medalTile}>
              <DesignIcon name="medal" color={ScanResultColors.riskGreenText} size={rp(24)} />
            </View>
            <View style={styles.headerText}>
              <Text style={styles.title}>Best in its category</Text>
              <Text style={styles.subtitle}>No better swap. You already picked a great one.</Text>
            </View>
          </View>
          <View style={styles.pickRow}>
            <View style={styles.pickPhoto}>
              <Photo uri={scannedImage.uri} settled={scannedImage.settled} source={scannedImageSource} label={`${scannedShortName} photo`} height={rs(72)} />
            </View>
            <View style={styles.pickText}>
              <Text style={styles.pickName} numberOfLines={2}>{scannedFullName ?? scannedShortName}</Text>
              {scannedFullName && scannedShortName && scannedFullName !== scannedShortName ? (
                <Text style={styles.pickBrand} numberOfLines={1}>{scannedShortName}</Text>
              ) : null}
              <View style={styles.pickPills}>
                <ScorePill score={currentScore} />
                <View style={styles.topPill}>
                  <Text style={styles.topPillText}>Top pick</Text>
                </View>
              </View>
            </View>
          </View>
          {canFavorite && onToggleFavorite ? (
            <Pressable
              style={styles.primary}
              onPress={onToggleFavorite}
              accessibilityRole="button"
              accessibilityState={{ selected: !!isFavorite }}
            >
              <DesignIcon name="bookmark" color="#FFFFFF" size={rp(16)} strokeWidth={2.2} />
              <Text style={styles.primaryText}>{isFavorite ? "Saved to favorites" : "Save as a favorite"}</Text>
            </Pressable>
          ) : null}
        </View>
      );
    }
    // Good, but short of the "best" bar: say so without claiming too much.
    if (currentScore > ALTERNATIVES_FALLBACK_MAX_SCORE) {
      return (
        <View style={[cardStyles.card, styles.card, styles.smallRow]}>
          <View style={styles.medalTileSmall}>
            <DesignIcon name="medal" color={ScanResultColors.riskGreenText} size={rp(22)} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.smallTitle}>One of the better choices</Text>
            <Text style={styles.subtitle}>We haven&apos;t found anything that scores higher yet.</Text>
          </View>
        </View>
      );
    }
    return (
      <View style={[cardStyles.card, styles.card]}>
        <Text style={styles.title}>Better swap</Text>
        <Text style={styles.empty}>{getAlternativesEmptyMessage(currentScore)}</Text>
      </View>
    );
  }

  const gain = Math.round(best.gutsyScore - currentScore);
  const better = gain > 0;
  const altShort = best.brandName || best.productName;
  const isSwapped = !!swap && !!best.barcode && swap.swappedBarcode === best.barcode;

  const toggleCompare = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCompareOpen((v) => !v);
  };

  return (
    <View style={[cardStyles.card, styles.card]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>{better ? "Better swap" : "Closest match"}</Text>
          <Text style={styles.subtitle}>{better ? "Easier on your gut, same kind of product" : "About the same score"}</Text>
        </View>
        {better ? (
          <View style={styles.gainPill}>
            <Text style={styles.gainText}>+{gain} points</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.sideBySide}>
        <View style={styles.half}>
          <Photo uri={scannedImage.uri} settled={scannedImage.settled} source={scannedImageSource} label={`${scannedShortName} photo`} />
          <View style={styles.nameRow}>
            <ScorePill score={currentScore} />
            <Text style={styles.name} numberOfLines={1}>{scannedShortName}</Text>
          </View>
        </View>
        <View style={styles.arrowWrap}>
          <DesignIcon name="arrow" color="#FFFFFF" size={rp(18)} strokeWidth={2.4} />
        </View>
        <View style={styles.half}>
          {alternativesLocked ? null : (
            <PreloadProduct barcode={best.barcode} curatedName={best.productName} curatedBrand={best.brandName} swaps={false} />
          )}
          <Photo uri={altImage.uri} settled={altImage.settled} label={`${best.productName} photo`} />
          <View style={styles.nameRow}>
            <ScorePill score={best.gutsyScore} />
            <Text style={styles.name} numberOfLines={1}>{altShort}</Text>
          </View>
        </View>
      </View>

      {isSwapped ? (
        <View style={styles.swapped}>
          <DesignIcon name="check-circle" color={ScanResultColors.riskGreenDark} size={rp(18)} />
          <Text style={styles.swappedText}>Swapped. It&apos;s in your cart.</Text>
          {swap?.onUndo ? (
            <Pressable onPress={swap.onUndo} hitSlop={8} accessibilityRole="button" accessibilityLabel="Undo swap">
              <Text style={styles.undo}>Undo</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.actions}>
          {alternativesLocked ? (
            <Pressable style={styles.primary} onPress={onLockedAlternativePress} accessibilityRole="button">
              <DesignIcon name="lock" color="#FFFFFF" size={rp(16)} strokeWidth={2.2} />
              <Text style={styles.primaryText}>Upgrade to see why</Text>
            </Pressable>
          ) : swap ? (
            <Pressable
              style={styles.primary}
              onPress={() => {
                if (process.env.EXPO_OS === "ios") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                swap.onSwap(best);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Swap ${scannedShortName} for ${best.productName}`}
            >
              <Text style={styles.primaryText} numberOfLines={1}>Swap {scannedShortName}</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.primary} onPress={() => onSelectAlternative(best)} accessibilityRole="button">
              <Text style={styles.primaryText}>See why it&apos;s better</Text>
              <DesignIcon name="chevron" color="#FFFFFF" size={rp(16)} strokeWidth={2.4} />
            </Pressable>
          )}
          {comparison ? (
            <Pressable style={styles.secondary} onPress={toggleCompare} accessibilityRole="button" accessibilityState={{ expanded: compareOpen }}>
              <Text style={styles.secondaryText}>{compareOpen ? "Hide" : "Compare"}</Text>
            </Pressable>
          ) : swap ? (
            <Pressable style={styles.secondary} onPress={() => onSelectAlternative(best)} accessibilityRole="link">
              <Text style={styles.secondaryText}>Details</Text>
            </Pressable>
          ) : null}
        </View>
      )}

      {compareOpen && comparison ? (
        <SwapComparePanel
          comparison={comparison}
          alt={best}
          scannedShortName={scannedShortName}
          scannedScore={currentScore}
          swap={swap}
          onOpenDetails={() => onSelectAlternative(best)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: rs(20), padding: rs(16), gap: rs(14) },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: rs(10) },
  headerText: { flex: 1, minWidth: rs(0) },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(17), letterSpacing: rp(-0.2), color: ScanResultColors.textPrimary },
  subtitle: { fontFamily: "Manrope_400Regular", fontSize: rf(12), color: SECONDARY, marginTop: rs(2) },
  empty: { fontFamily: "Manrope_400Regular", fontSize: rf(14), lineHeight: rf(20), color: SECONDARY },
  medalTile: { width: rs(44), height: rs(44), borderRadius: rs(14), backgroundColor: ScanResultColors.riskGreenBg, alignItems: "center", justifyContent: "center" },
  medalTileSmall: { width: rs(40), height: rs(40), borderRadius: rs(13), backgroundColor: ScanResultColors.riskGreenBg, alignItems: "center", justifyContent: "center" },
  smallRow: { flexDirection: "row", alignItems: "center", gap: rs(12) },
  smallTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: ScanResultColors.textPrimary },
  pickRow: { flexDirection: "row", alignItems: "center", gap: rs(12), padding: rs(12), borderRadius: rs(16), backgroundColor: ScanResultColors.neutralBg },
  pickPhoto: { width: rs(72), height: rs(72), borderRadius: rs(14), overflow: "hidden", backgroundColor: "#FFFFFF" },
  pickText: { flex: 1, minWidth: rs(0) },
  pickName: { fontFamily: Fonts.cardTitle, fontSize: rf(15), lineHeight: rf(19), color: ScanResultColors.textPrimary },
  pickBrand: { fontFamily: "Manrope_400Regular", fontSize: rf(12), color: SECONDARY, marginTop: rs(2) },
  pickPills: { flexDirection: "row", alignItems: "center", gap: rs(6), marginTop: rs(8) },
  topPill: { height: rs(24), paddingHorizontal: rs(9), borderRadius: rs(12), backgroundColor: ScanResultColors.riskGreenBg, justifyContent: "center" },
  topPillText: { fontFamily: Fonts.scoreNumber, fontSize: rf(12), color: ScanResultColors.riskGreenText },
  gainPill: { height: rs(24), paddingHorizontal: rs(9), borderRadius: rs(12), backgroundColor: ScanResultColors.riskGreenBg, justifyContent: "center" },
  gainText: { fontFamily: Fonts.scoreNumber, fontSize: rf(12), color: ScanResultColors.riskGreenText },
  sideBySide: { flexDirection: "row", alignItems: "flex-start", gap: rs(10) },
  half: { flex: 1, minWidth: rs(0), gap: rs(8) },
  photo: { height: rs(108), borderRadius: rs(14), overflow: "hidden", backgroundColor: ScanResultColors.neutralBg },
  nameRow: { flexDirection: "row", alignItems: "center", gap: rs(6) },
  name: { flex: 1, fontFamily: Fonts.cardTitle, fontSize: rf(13), color: ScanResultColors.textPrimary },
  arrowWrap: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(18),
    backgroundColor: ScanResultColors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: rs(36),
  },
  pill: { flexDirection: "row", alignItems: "center", gap: rs(5), height: rs(24), paddingHorizontal: rs(9), borderRadius: rs(12) },
  dot: { width: rs(7), height: rs(7), borderRadius: rs(4) },
  pillText: { fontFamily: Fonts.scoreNumber, fontSize: rf(12) },
  actions: { flexDirection: "row", gap: rs(8) },
  primary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(6),
    height: rs(48),
    borderRadius: rs(14),
    backgroundColor: ScanResultColors.primary,
  },
  primaryText: { fontFamily: Fonts.scoreNumber, fontSize: rf(14), color: "#FFFFFF" },
  secondary: {
    paddingHorizontal: rs(16),
    height: rs(48),
    borderRadius: rs(14),
    backgroundColor: ScanResultColors.riskGreenBg,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: { fontFamily: Fonts.scoreNumber, fontSize: rf(14), color: ScanResultColors.riskGreenText },
  swapped: { flexDirection: "row", alignItems: "center", gap: rs(8), padding: rs(12), borderRadius: rs(14), backgroundColor: ScanResultColors.riskGreenBg },
  swappedText: { flex: 1, fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ScanResultColors.riskGreenText },
  undo: { fontFamily: Fonts.scoreNumber, fontSize: rf(14), color: ScanResultColors.riskGreenText, textDecorationLine: "underline" },
});
