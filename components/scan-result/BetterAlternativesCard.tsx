import { PreloadProduct } from "@/components/preload/PreloadProduct";
import { CachedImage } from "@/components/ui/CachedImage";
import { track } from "@/lib/analytics";
import { Shimmer } from "@/components/SkeletonCard";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { getAlternativesEmptyMessage } from "@/lib/alternative-archetypes";
import { getCachedCanonicalProduct } from "@/lib/canonical-product";
import type { ProductInfo } from "@/lib/product-lookup";
import { compareForSwap, swapComparisonSummary, type SwapComparison } from "@/lib/swap-compare";
import { isHeuristicOffImageUrl, normalizeOffImageUrl } from "@/lib/off-image";
import { getCuratedSeedImageUrl, pickBestAlternativeImage, resolveProductImageUrl } from "@/lib/product-image-recovery";
import { getScoreRiskColor } from "@/lib/scan-result/risk-colors";
import type { ProductAlternative } from "@/types/product-scan";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { cardStyles } from "./scan-result-styles";
import { rp } from "@/lib/hooks/use-responsive";
import { useSearchPhotos } from "@/lib/search-thumbs";

/** Present only during a shopping trip: lets an alternative replace the scanned product in the cart. */
export type AlternativeSwapControls = {
  /** Short name of the scanned product for labels ("Lay's"). */
  scannedShortName: string;
  /** Barcode of the alternative currently swapped in, if any. */
  swappedBarcode: string | null;
  onSwap: (alt: ProductAlternative) => void;
  /** Missing when the swap can no longer be undone. */
  onUndo?: () => void;
};

/** Soft green behind the open row, so it's clear which product is being compared. */
const OPEN_ROW_TINT = "#F3F8EC";

const MINI_RING = rp(38);
const MINI_STROKE = 3.5;

/** Compact score ring for alternative rows: the arc shows the score out of 100. */
function MiniScoreRing({ score }: { score: number }) {
  const color = getScoreRiskColor(score);
  const radius = (MINI_RING - MINI_STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.min(100, Math.max(0, score)) / 100;
  const c = MINI_RING / 2;
  return (
    <View style={styles.miniRing}>
      <Svg width={MINI_RING} height={MINI_RING}>
        <Circle cx={c} cy={c} r={radius} stroke={color} strokeOpacity={0.15} strokeWidth={MINI_STROKE} fill="none" />
        <Circle
          cx={c}
          cy={c}
          r={radius}
          stroke={color}
          strokeWidth={MINI_STROKE}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference - progress * circumference}
          strokeLinecap="round"
          rotation="-90"
          origin={`${c}, ${c}`}
        />
      </Svg>
      <View style={styles.miniRingCenter} pointerEvents="none">
        <Text style={[styles.miniRingScore, { color }]} {...({ includeFontPadding: false } as object)}>
          {Math.round(score)}
        </Text>
      </View>
    </View>
  );
}

function AlternativeRow({
  alt,
  delta,
  onSelect,
  locked,
  onLockedPress,
  expandable,
  expanded,
  onToggle,
  badge,
  children,
}: {
  alt: ProductAlternative;
  delta: number | null;
  onSelect: () => void;
  locked?: boolean;
  onLockedPress?: () => void;
  expandable?: boolean;
  expanded?: boolean;
  onToggle?: () => void;
  /** Small label above the name ("Best match"). */
  badge?: string;
  children?: React.ReactNode;
}) {
  const initialImageUri = (() => {
    const best = pickBestAlternativeImage(
      alt.imageUrl,
      getCuratedSeedImageUrl(alt.barcode),
    );
    if (!best || isHeuristicOffImageUrl(best)) return undefined;
    return normalizeOffImageUrl(best);
  })();

  const [imageUri, setImageUri] = useState(initialImageUri);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageRecovering, setImageRecovering] = useState(() => !initialImageUri);

  useEffect(() => {
    setImageLoaded(false);
  }, [imageUri]);

  useEffect(() => {
    setImageFailed(false);
    if (initialImageUri) {
      setImageUri(initialImageUri);
      setImageRecovering(false);
      return;
    }
    let cancelled = false;
    setImageRecovering(true);
    void resolveProductImageUrl({
      barcode: alt.barcode ?? "",
      name: alt.productName,
      brand: alt.brandName,
      existingUrl: pickBestAlternativeImage(alt.imageUrl, getCuratedSeedImageUrl(alt.barcode)),
    }).then((recovered) => {
      if (!cancelled) {
        setImageUri(recovered);
        setImageRecovering(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [alt.barcode, alt.brandName, alt.productName, initialImageUri]);

  const showImage = !!imageUri && !imageFailed;

  const handleImageError = () => {
    if (imageFailed || imageRecovering) return;
    setImageRecovering(true);
    void resolveProductImageUrl({
      barcode: alt.barcode ?? "",
      name: alt.productName,
      brand: alt.brandName,
      existingUrl: imageUri,
      forceRefresh: true,
    }).then((recovered) => {
      setImageRecovering(false);
      if (recovered && recovered !== imageUri) {
        setImageUri(recovered);
        return;
      }
      setImageFailed(true);
    });
  };

  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    if (locked) {
      onLockedPress?.();
      return;
    }
    // Rows with a comparison open in place; the dropdown links to the full page.
    if (expandable) onToggle?.();
    else onSelect();
  };

  const scoreLabel = `Gutsy score ${Math.round(alt.gutsyScore)}`;
  return (
    <View style={[styles.altCard, expanded && styles.altCardExpanded, locked && styles.altCardLocked]}>
      {locked ? null : (
        <PreloadProduct barcode={alt.barcode} curatedName={alt.productName} curatedBrand={alt.brandName} swaps={false} />
      )}
      <Pressable
        style={({ pressed }) => [styles.altRow, pressed && styles.altCardPressed]}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityState={expandable ? { expanded: !!expanded } : undefined}
        accessibilityLabel={`${alt.productName}${alt.brandName ? `, ${alt.brandName}` : ""}. ${scoreLabel}. ${
          locked ? "Upgrade to view" : expandable ? (expanded ? "Hide comparison" : "Show comparison") : "Open product"
        }`}
      >
        <View style={styles.altImage}>
          {showImage ? (
            <>
              {!imageLoaded ? (
                <View style={StyleSheet.absoluteFill}>
                  <Shimmer width={60} height={60} borderRadius={14} />
                </View>
              ) : null}
              <CachedImage
                source={{ uri: imageUri! }}
                style={styles.altImg}
                onLoad={() => setImageLoaded(true)}
                onError={handleImageError}
              />
            </>
          ) : imageRecovering ? (
            <Shimmer width={60} height={60} borderRadius={14} />
          ) : (
            <Ionicons name="nutrition-outline" size={rp(24)} color={ScanResultColors.riskGreen} />
          )}
        </View>
        <View style={styles.altMeta}>
          {badge ? <Text style={styles.altBadge}>{badge}</Text> : null}
          <Text style={styles.altName} numberOfLines={2}>
            {alt.productName}
          </Text>
          {alt.brandName ? (
            <Text style={styles.altBrand} numberOfLines={1}>
              {alt.brandName}
            </Text>
          ) : null}
          {locked ? (
            <View style={styles.lockedReasonRow}>
              <Ionicons name="lock-closed" size={rp(12)} color={ScanResultColors.textMuted} />
              <Text style={styles.lockedReason}>Upgrade to view</Text>
            </View>
          ) : delta != null && delta > 0 ? (
            <View style={styles.deltaRow}>
              <Ionicons name="caret-up" size={rp(11)} color={ScanResultColors.riskGreenDark} />
              <Text style={styles.deltaText}>{`${delta} pts better`}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.scoreCol}>
          <MiniScoreRing score={alt.gutsyScore} />
          {expandable ? (
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={rp(14)}
              color={expanded ? ScanResultColors.primary : ScanResultColors.textMuted}
              style={styles.scoreChevron}
            />
          ) : null}
        </View>
      </Pressable>
      {expanded ? children : null}
    </View>
  );
}

export function SwapComparePanel({
  comparison,
  alt,
  scannedShortName,
  scannedScore,
  swap,
  onOpenDetails,
}: {
  comparison: SwapComparison;
  alt: ProductAlternative;
  scannedShortName: string;
  scannedScore: number;
  swap?: AlternativeSwapControls;
  onOpenDetails: () => void;
}) {
  const altShort = alt.brandName || alt.productName;
  const isSwapped = !!swap && !!alt.barcode && swap.swappedBarcode === alt.barcode;
  const enoughFacts = comparison.rows.length >= 2;
  const gain = Math.round(alt.gutsyScore - scannedScore);
  return (
    <View style={styles.panel}>
      {enoughFacts ? (
        <View style={styles.factsBox}>
          <View style={styles.factsRow}>
            <Text style={[styles.factsHead, styles.factsLabelCol]}>{comparison.per100g ? "PER 100 G" : "VS"}</Text>
            <Text style={[styles.factsHead, styles.factsValueCol]} numberOfLines={1}>
              {scannedShortName.toUpperCase()}
            </Text>
            <Text style={[styles.factsHead, styles.factsValueCol, styles.factsHeadAlt]} numberOfLines={1}>
              {altShort.toUpperCase()}
            </Text>
          </View>
          {comparison.rows.map((row) => {
            const altWins = row.winner === "alternative";
            return (
              <View key={row.key} style={[styles.factsRow, styles.factsRowDivider]}>
                <Text style={[styles.factsLabel, styles.factsLabelCol]}>{row.label}</Text>
                <Text
                  style={[styles.factsValue, styles.factsValueCol, !altWins && styles.factsValueScannedWin]}
                  numberOfLines={1}
                >
                  {!altWins ? "✓ " : ""}
                  {row.scanned}
                </Text>
                <Text
                  style={[styles.factsValue, styles.factsValueCol, altWins && styles.factsValueAltWin]}
                  numberOfLines={1}
                >
                  {altWins ? "✓ " : ""}
                  {row.alternative}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
      <Text style={styles.summary}>
        {enoughFacts
          ? swapComparisonSummary(comparison, scannedShortName)
          : `Scores ${gain > 0 ? `${gain} points higher` : "about the same"} than ${scannedShortName}.`}
      </Text>
      {swap && isSwapped ? (
        <View style={styles.swappedRow}>
          <Ionicons name="checkmark-circle" size={rp(18)} color={ScanResultColors.riskGreenDark} />
          <Text style={styles.swappedText}>Swapped. It&apos;s in your cart.</Text>
          {swap.onUndo ? (
            <Pressable onPress={swap.onUndo} style={styles.undoBtn} accessibilityRole="button" accessibilityLabel="Undo swap">
              <Text style={styles.undoText}>Undo</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <View style={styles.panelActions}>
        <Pressable
          style={({ pressed }) => [styles.detailsBtn, pressed && styles.altCardPressed]}
          onPress={onOpenDetails}
          accessibilityRole="link"
          accessibilityLabel={`See full details for ${alt.productName}`}
        >
          <Text style={styles.detailsBtnText} numberOfLines={1}>
            {swap && !isSwapped ? "Full details" : "See full product details"}
          </Text>
          <Ionicons name="chevron-forward" size={rp(15)} color={ScanResultColors.primary} />
        </Pressable>
        {swap && !isSwapped ? (
          <Pressable
            style={({ pressed }) => [styles.swapBtn, pressed && styles.altCardPressed]}
            onPress={() => {
              if (process.env.EXPO_OS === "ios") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              swap.onSwap(alt);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Swap ${scannedShortName} for ${alt.productName}`}
          >
            <Ionicons name="swap-horizontal" size={rp(17)} color="#FFFFFF" />
            <Text style={styles.swapBtnText} numberOfLines={1}>Swap {scannedShortName}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

interface BetterAlternativesCardProps {
  alternatives: ProductAlternative[];
  currentScore: number;
  loading?: boolean;
  alternativesLocked?: boolean;
  onSelectAlternative: (alt: ProductAlternative) => void;
  onLockedAlternativePress?: () => void;
  /** The scanned product's record, for the "vs" facts. No dropdowns without it. */
  scannedProduct?: ProductInfo | null;
  /** Short name of the scanned product ("Lay's"). */
  scannedShortName?: string;
  /** Only during a shopping trip. */
  swap?: AlternativeSwapControls;
}

function keyFor(alt: ProductAlternative): string {
  return alt.barcode ? `${alt.barcode}-${alt.productName}` : `${alt.productName}-${alt.brandName}`;
}

export function BetterAlternativesCard({
  alternatives,
  currentScore,
  loading,
  alternativesLocked,
  onSelectAlternative,
  onLockedAlternativePress,
  scannedProduct,
  scannedShortName,
  swap,
}: BetterAlternativesCardProps) {
  const visible = useMemo(() => alternatives.slice(0, 6), [alternatives]);
  // Our CDN copy of each photo when there is one (faster than the OFF photo server).
  const photoFor = useSearchPhotos(visible.map((a) => ({ barcode: a.barcode ?? "", imageUrl: a.imageUrl })));
  const [openKey, setOpenKey] = useState<string | null>(null);
  const shortName = swap?.scannedShortName || scannedShortName || "This one";

  // One comparison per alternative, from the same records their scores come from.
  const comparisons = useMemo(() => {
    const map = new Map<string, SwapComparison>();
    if (!scannedProduct || alternativesLocked) return map;
    for (const alt of visible) {
      const record = alt.barcode ? getCachedCanonicalProduct(alt.barcode) : null;
      if (alt.barcode) map.set(alt.barcode, record ? compareForSwap(scannedProduct, record) : { rows: [], per100g: false, alternativeWins: 0 });
    }
    return map;
  }, [scannedProduct, alternativesLocked, visible]);

  if (loading) {
    return (
      <View style={cardStyles.card}>
        <Text style={styles.title}>Better alternatives</Text>
        <View style={styles.loadingRow}>
          {[0, 1, 2, 3].map((i) => (
            <Shimmer key={i} width="100%" height={72} borderRadius={14} style={styles.loadingCard} />
          ))}
        </View>
      </View>
    );
  }

  if (visible.length === 0) {
    return (
      <View style={cardStyles.card}>
        <Text style={styles.title}>Better alternatives</Text>
        <Text style={styles.emptyText}>
          {getAlternativesEmptyMessage(currentScore)}
        </Text>
      </View>
    );
  }

  return (
    <View style={cardStyles.card}>
      <Text style={styles.title}>Better alternatives</Text>
      <View style={styles.list}>
        {visible.map((alt, index) => {
          const delta =
            typeof alt.gutsyScore === "number"
              ? Math.round(alt.gutsyScore - currentScore)
              : null;
          const rowKey = keyFor(alt);
          const comparison = alt.barcode ? comparisons.get(alt.barcode) : undefined;
          const expanded = openKey === rowKey;
          return (
            <React.Fragment key={rowKey}>
              <AlternativeRow
                badge={index === 0 && !alternativesLocked ? "Best match" : undefined}
                alt={alt.barcode ? { ...alt, imageUrl: photoFor(alt.barcode).url ?? alt.imageUrl } : alt}
                delta={delta}
                locked={alternativesLocked}
                onLockedPress={() => {
                  track("alternatives_locked_tapped", { position: index + 1 });
                  onLockedAlternativePress?.();
                }}
                onSelect={() => {
                  track("alternative_opened", { position: index + 1, score_gain: delta, from: "row" });
                  onSelectAlternative(alt);
                }}
                expandable={!!comparison}
                expanded={expanded}
                onToggle={() => {
                  if (!expanded) {
                    track("alternative_compared", { position: index + 1, score_gain: delta, in_trip: !!swap });
                  }
                  setOpenKey(expanded ? null : rowKey);
                }}
              >
                {comparison ? (
                  <SwapComparePanel
                    comparison={comparison}
                    alt={alt}
                    scannedShortName={shortName}
                    scannedScore={currentScore}
                    swap={swap}
                    onOpenDetails={() => {
                      track("alternative_opened", { position: index + 1, score_gain: delta, from: "compare" });
                      onSelectAlternative(alt);
                    }}
                  />
                ) : null}
              </AlternativeRow>
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    ...cardStyles.sectionLabel,
    marginBottom: rp(12),
  },
  list: {
    gap: rp(10),
  },
  altCard: {
    borderRadius: rp(18),
    backgroundColor: ScanResultColors.card,
    borderWidth: 1,
    borderColor: "#EDF1EE",
    shadowColor: "#1F3A24",
    shadowOffset: { width: 0, height: rp(3) },
    shadowOpacity: 0.07,
    shadowRadius: rp(10),
    elevation: 2,
  },
  altCardExpanded: {
    borderColor: "#CFE3BC",
    backgroundColor: OPEN_ROW_TINT,
    shadowOpacity: 0.1,
  },
  altRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(12),
    paddingVertical: rp(12),
    paddingLeft: rp(12),
    paddingRight: rp(8),
  },
  altBadge: {
    alignSelf: "flex-start",
    fontFamily: Fonts.smallLabel,
    fontSize: rp(10),
    letterSpacing: rp(0.8),
    textTransform: "uppercase",
    color: ScanResultColors.riskGreenDark,
    marginBottom: rp(2),
  },
  deltaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(2),
    marginTop: rp(4),
  },
  panelActions: {
    flexDirection: "row",
    gap: rp(8),
  },
  detailsBtn: {
    flex: 1,
    height: rp(46),
    borderRadius: rp(14),
    borderWidth: 1.5,
    borderColor: ScanResultColors.primary,
    backgroundColor: ScanResultColors.card,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rp(2),
    paddingHorizontal: rp(8),
  },
  detailsBtnText: {
    fontFamily: Fonts.button,
    fontSize: rp(14),
    color: ScanResultColors.primary,
  },
  scoreCol: {
    width: rp(50),
    minHeight: rp(52),
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: rp(6),
  },
  scoreChevron: {
    marginTop: rp(1),
  },
  miniRing: {
    width: MINI_RING,
    height: MINI_RING,
    alignItems: "center",
    justifyContent: "center",
  },
  miniRingCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  miniRingScore: {
    fontFamily: Fonts.scoreNumber,
    fontSize: rp(13),
    lineHeight: rp(15),
  },
  panel: {
    paddingHorizontal: rp(12),
    paddingBottom: rp(12),
    gap: rp(10),
  },
  factsBox: {
    backgroundColor: ScanResultColors.card,
    borderRadius: rp(12),
    paddingHorizontal: rp(10),
    paddingVertical: rp(4),
  },
  factsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: rp(7),
    gap: rp(6),
  },
  factsRowDivider: {
    borderTopWidth: 1,
    borderTopColor: ScanResultColors.divider,
  },
  factsLabelCol: {
    flex: 1.1,
  },
  factsValueCol: {
    flex: 1,
  },
  factsHead: {
    fontSize: rp(10),
    fontFamily: "Manrope_800ExtraBold",
    letterSpacing: rp(0.6),
    color: ScanResultColors.textMuted,
  },
  factsHeadAlt: {
    color: ScanResultColors.riskGreenText,
  },
  factsLabel: {
    fontSize: rp(13),
    fontFamily: "Manrope_600SemiBold",
    color: ScanResultColors.textBody,
  },
  factsValue: {
    fontSize: rp(13),
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textSecondary,
  },
  factsValueAltWin: {
    fontWeight: "800",
    color: ScanResultColors.riskGreenText,
  },
  factsValueScannedWin: {
    fontWeight: "800",
    color: ScanResultColors.riskAmberText,
  },
  summary: {
    fontSize: rp(12),
    fontFamily: "Manrope_600SemiBold",
    color: ScanResultColors.textBody,
    paddingHorizontal: rp(2),
  },
  swapBtn: {
    flex: 1.3,
    height: rp(46),
    borderRadius: rp(14),
    paddingHorizontal: rp(8),
    backgroundColor: ScanResultColors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rp(8),
  },
  swapBtnText: {
    color: "#FFFFFF",
    fontSize: rp(15),
    fontFamily: "Manrope_700Bold",
  },
  swappedRow: {
    minHeight: rp(48),
    borderRadius: rp(14),
    backgroundColor: ScanResultColors.riskGreenBg,
    flexDirection: "row",
    alignItems: "center",
    gap: rp(8),
    paddingLeft: rp(12),
    paddingRight: rp(4),
  },
  swappedText: {
    flex: 1,
    fontSize: rp(14),
    fontFamily: "Manrope_700Bold",
    color: ScanResultColors.riskGreenText,
  },
  undoBtn: {
    minHeight: rp(44),
    paddingHorizontal: rp(12),
    justifyContent: "center",
  },
  undoText: {
    fontSize: rp(14),
    fontFamily: "Manrope_800ExtraBold",
    color: ScanResultColors.primary,
  },
  altCardLocked: {
    opacity: 0.72,
  },
  altCardPressed: {
    opacity: 0.85,
  },
  altImage: {
    width: rp(60),
    height: rp(60),
    borderRadius: rp(14),
    backgroundColor: ScanResultColors.card,
    borderWidth: 1,
    borderColor: "#EDF1EE",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  altImg: {
    width: rp(60),
    height: rp(60),
  },
  altMeta: {
    flex: 1,
    gap: rp(1),
  },
  altName: {
    fontFamily: Fonts.productName,
    fontSize: rp(15),
    lineHeight: rp(19),
    color: ScanResultColors.textPrimary,
  },
  altBrand: {
    fontFamily: Fonts.body,
    fontSize: rp(12),
    color: ScanResultColors.textMuted,
  },
  deltaText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rp(12),
    color: ScanResultColors.riskGreenDark,
  },
  lockedReasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(4),
    marginTop: rp(4),
  },
  lockedReason: {
    fontSize: rp(11),
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textMuted,
  },
  emptyText: {
    fontSize: rp(14),
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textMuted,
    lineHeight: rp(20),
  },
  loadingRow: {
    gap: rp(10),
  },
  loadingCard: {
    marginBottom: 0,
  },
});
