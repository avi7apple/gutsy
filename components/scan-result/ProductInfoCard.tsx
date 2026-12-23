import { Shimmer } from "@/components/SkeletonCard";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { CachedImage } from "@/components/ui/CachedImage";
import { ProductPhoto } from "@/components/ui/ProductPhoto";
import { isHeuristicOffImageUrl, normalizeOffImageUrl } from "@/lib/off-image";
import { resolveProductImageUrl } from "@/lib/product-image-recovery";
import { getHookHighlight } from "@/lib/scan-hook-highlight";
import { getMeterPosition, getScoreTier } from "@/lib/scan-result/risk-colors";
import type { ProductInsight } from "@/types/product-scan";
import type { AnalysisWaiting, ScanAnalysis, ScanResult } from "@/types/scan";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { ImpactDetailSheet } from "./ImpactDetailSheet";
import { ImpactRow, type ImpactAreaId, type ImpactChip } from "./ImpactRow";
import { DesignIcon } from "./DesignIcons";
import { cardStyles } from "./scan-result-styles";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { storedAiSummary } from "@/lib/ai-scan-summary";

export type RecallRouteParams = {
  recallNumber: string;
  productName: string;
  brandName: string;
  productImageUrl: string;
  details: string;
};

interface ProductInfoCardProps {
  insight: ProductInsight;
  /** Hides the impact chips, for the short demo card where they'd raise questions it can't answer. */
  hideImpact?: boolean;
  /** Onboarding's first scan: the recall row shows but can't be opened until after the questions. */
  recallLocked?: boolean;
  barcode?: string;
  bloatScore: number;
  skinScore: number;
  digestionScore: number;
  energyScore: number;
  impactDetails?: ScanAnalysis["impactDetails"];
  onRecallPress: (params: RecallRouteParams) => void;
  hookIngredient?: string;
  captureMethod?: ScanResult["capture_method"];
  scanConfidence?: ScanResult["confidence"];
  /** Rows still loading: they show a placeholder, never stand-in text that would change. */
  waiting?: AnalysisWaiting;
}

export function ProductInfoCard({
  insight,
  hideImpact,
  recallLocked,
  barcode,
  bloatScore,
  skinScore,
  digestionScore,
  energyScore,
  impactDetails,
  onRecallPress,
  hookIngredient,
  captureMethod,
  scanConfidence,
  waiting,
}: ProductInfoCardProps) {
  const [selectedImpact, setSelectedImpact] = useState<ImpactAreaId | null>(null);

  const hookHighlight = useMemo(() => getHookHighlight(hookIngredient, insight), [hookIngredient, insight]);

  const showParent = insight.parentCompany && insight.parentCompany.toLowerCase() !== insight.brandName.toLowerCase();

  const impactChips: ImpactChip[] = useMemo(
    () => [
      { id: "bloat", label: "Bloating", score: Math.round(bloatScore), icon: "water-outline" },
      { id: "skin", label: "Skin", score: Math.round(skinScore), icon: "sparkles-outline" },
      { id: "dig", label: "Digestion", score: Math.round(digestionScore), icon: "leaf-outline" },
      { id: "energy", label: "Energy", score: Math.round(energyScore), icon: "flash-outline" },
    ],
    [bloatScore, skinScore, digestionScore, energyScore],
  );

  const selectedChip = impactChips.find((c) => c.id === selectedImpact) ?? null;

  const recallStatus = insight.recallStatus ?? "unknown";

  const initialImageUri =
    insight.productImageSource != null
      ? undefined
      : normalizeOffImageUrl(
          insight.productImageUrl && !isHeuristicOffImageUrl(insight.productImageUrl)
            ? insight.productImageUrl
            : undefined,
        );

  const [imageUri, setImageUri] = useState(initialImageUri);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageRecovering, setImageRecovering] = useState(() => insight.productImageSource == null && !initialImageUri);

  useEffect(() => {
    setImageLoaded(false);
  }, [imageUri]);

  useEffect(() => {
    setImageFailed(false);
    if (insight.productImageSource != null) {
      setImageUri(undefined);
      setImageRecovering(false);
      return;
    }
    if (initialImageUri) {
      setImageUri(initialImageUri);
      setImageRecovering(false);
      return;
    }
    let cancelled = false;
    setImageRecovering(true);
    void resolveProductImageUrl({
      barcode: barcode ?? "",
      name: insight.productName,
      brand: insight.brandName,
      existingUrl: insight.productImageUrl,
    }).then((recovered) => {
      if (!cancelled) {
        setImageUri(recovered);
        setImageRecovering(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [barcode, initialImageUri, insight.brandName, insight.productImageSource, insight.productName]);

  const imageSource: ImageSourcePropType | null =
    insight.productImageSource ?? (imageUri && !imageFailed ? { uri: imageUri } : null);

  const imageKey =
    imageUri ?? (typeof insight.productImageSource === "number" ? String(insight.productImageSource) : "menu-item");
  const handleImageError = () => {
    if (imageFailed) return;
    setImageRecovering(true);
    void resolveProductImageUrl({
      barcode: barcode ?? "",
      name: insight.productName,
      brand: insight.brandName,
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

  const tier = getScoreTier(insight.gutsyScore);
  const markerLeft = `${Math.min(Math.max(getMeterPosition(insight.gutsyScore), 3), 97)}%` as const;

  return (
    <View style={[cardStyles.card, styles.card]}>
      <View style={styles.topRow}>
        <View style={styles.imageWrap}>
          {imageSource ? (
            <>
              {imageUri && !imageLoaded ? (
                <View style={StyleSheet.absoluteFill}>
                  <Shimmer width={rs(104)} height={rs(104)} borderRadius={rs(18)} />
                </View>
              ) : null}
              {insight.productImageContentFit ? (
                <CachedImage
                  source={imageSource}
                  style={styles.image}
                  contentFit={insight.productImageContentFit}
                  recyclingKey={imageKey}
                  priority="high"
                  onLoad={() => setImageLoaded(true)}
                  onError={handleImageError}
                />
              ) : (
                // Whole package in view, not a zoomed-in crop.
                <ProductPhoto
                  source={imageSource}
                  recyclingKey={imageKey}
                  priority="high"
                  onLoad={() => setImageLoaded(true)}
                  onError={handleImageError}
                />
              )}
            </>
          ) : imageRecovering ? (
            <Shimmer width={rs(104)} height={rs(104)} borderRadius={rs(18)} />
          ) : (
            <Ionicons name="nutrition-outline" size={rp(36)} color={ScanResultColors.riskGreen} />
          )}
        </View>
        <View style={styles.meta}>
          <Text style={styles.productName} numberOfLines={3}>
            {insight.productName}
          </Text>
          <Text style={styles.brand} numberOfLines={1}>
            {insight.brandName}
          </Text>
          {showParent ? (
            <Text style={styles.parent} numberOfLines={1}>
              Owned by {insight.parentCompany}
            </Text>
          ) : null}
          <View style={styles.scoreRow}>
            <Text
              style={[styles.scoreNumber, { color: tier.color }]}
              accessibilityLabel={`Gut score ${insight.gutsyScore} out of 100`}
            >
              {insight.gutsyScore}
            </Text>
            <View>
              <View style={[styles.gradePill, { backgroundColor: tier.bg }]}>
                <Text style={[styles.gradeText, { color: tier.text }]}>{tier.label}</Text>
              </View>
              <Text style={styles.scoreCaption}>Gut score</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.barWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.bar}>
          <View style={[styles.seg, { backgroundColor: "#E24B4A" }]} />
          <View style={[styles.seg, { backgroundColor: "#EF9F27" }]} />
          <View style={[styles.seg, { backgroundColor: "#97C459" }]} />
          <View style={[styles.seg, { backgroundColor: "#3B6D11" }]} />
          <View style={[styles.marker, { left: markerLeft }]} />
        </View>
        <View style={styles.barLabels}>
          <Text style={styles.barLabel}>Poor</Text>
          <Text style={styles.barLabel}>Okay</Text>
          <Text style={styles.barLabel}>Good</Text>
          <Text style={styles.barLabel}>Great</Text>
        </View>
      </View>

      {captureMethod === "multi_step_product" || captureMethod === "instant_photo" ? (
        <View style={styles.sourceBadgeRow}>
          <Ionicons name="camera-outline" size={rp(14)} color={ScanResultColors.textMuted} />
          <Text style={styles.sourceBadgeText}>
            {captureMethod === "instant_photo" ? "Scanned from a photo" : "Scanned from label photos"}
            {scanConfidence ? ` · ${scanConfidence} confidence` : ""}
          </Text>
        </View>
      ) : null}
      {hookHighlight ? (
        <View style={styles.hookCallout}>
          <DesignIcon name="alert" size={rp(16)} color={ScanResultColors.riskRedText} />
          <Text style={styles.hookCalloutText}>{hookHighlight.sentence}</Text>
        </View>
      ) : null}

      {waiting?.summary ? (
        <SummaryPlaceholder text={insight.healthSummary ?? insight.gutReaction} />
      ) : (
        <SummaryText insight={insight} />
      )}

      {waiting?.recall ? (
        <View style={[styles.recallRow, styles.recallUnknown]}>
          <Ionicons name="shield-outline" size={rp(20)} color={ScanResultColors.textMuted} />
          <View style={styles.recallText}>
            <Text style={styles.recallUnknownTitle}>Checking the FDA recall list…</Text>
            <Text style={styles.recallSubHidden}> </Text>
          </View>
        </View>
      ) : recallStatus === "found" ? null : recallLocked && recallStatus === "clear" && insight.recallHistory ? (
        <View style={[styles.recallRow, styles.recallSafe]}>
          <DesignIcon name="shield" size={rp(20)} color={ScanResultColors.riskGreenText} />
          <View style={styles.recallText}>
            <Text style={styles.recallTitle}>No active recall</Text>
            <Text style={styles.recallSub}>
              Past recall in {insight.recallHistory.date.slice(0, 4) || "the past"}, since resolved. Details unlock after
              a few quick questions.
            </Text>
          </View>
          <Ionicons name="lock-closed" size={rf(15)} color={ScanResultColors.riskGreenText} />
        </View>
      ) : recallStatus === "clear" && insight.recallHistory ? (
        <Pressable
          style={[styles.recallRow, styles.recallSafe]}
          onPress={() =>
            onRecallPress({
              recallNumber: insight.recallHistory!.recallNumber,
              productName: insight.productName,
              brandName: insight.brandName,
              productImageUrl: insight.productImageUrl ?? "",
              details: JSON.stringify(insight.recallHistory),
            })
          }
        >
          <DesignIcon name="shield" size={rp(20)} color={ScanResultColors.riskGreenText} />
          <View style={styles.recallText}>
            <Text style={styles.recallTitle}>No active recall</Text>
            <Text style={styles.recallSub}>
              Past recall in {insight.recallHistory.date.slice(0, 4) || "the past"}, since resolved. Tap for details.
            </Text>
          </View>
          <DesignIcon name="chevron" size={rp(16)} color={ScanResultColors.riskGreenText} />
        </Pressable>
      ) : recallStatus === "clear" ? (
        <View style={[styles.recallRow, styles.recallSafe]}>
          <DesignIcon name="shield" size={rp(20)} color={ScanResultColors.riskGreenText} />
          <View style={styles.recallText}>
            <Text style={styles.recallTitle}>No active recall</Text>
            <Text style={styles.recallSub}>Checked against the FDA recall list.</Text>
          </View>
        </View>
      ) : (
        <View style={[styles.recallRow, styles.recallUnknown]}>
          <Ionicons name="help-circle-outline" size={rp(20)} color={ScanResultColors.textMuted} />
          <View style={styles.recallText}>
            <Text style={styles.recallUnknownTitle}>Recall status unavailable</Text>
          </View>
        </View>
      )}

      {hideImpact ? null : <ImpactRow chips={impactChips} onSelect={setSelectedImpact} />}

      <ImpactDetailSheet
        visible={selectedImpact != null}
        chip={selectedChip}
        impactDetails={impactDetails}
        onClose={() => setSelectedImpact(null)}
      />
    </View>
  );
}

/** Loading lines exactly as tall as the description will be, so the page doesn't jump when it arrives. */
function SummaryPlaceholder({ text }: { text: string }) {
  const [lines, setLines] = useState(4);
  return (
    <View accessible accessibilityLabel="Writing your gut summary">
      <Text
        style={[styles.healthSummary, styles.invisible]}
        onTextLayout={(e) => setLines(Math.max(1, e.nativeEvent.lines.length))}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {text}
      </Text>
      <View style={[StyleSheet.absoluteFill, styles.summaryPending]}>
        {Array.from({ length: lines }, (_, i) => (
          <Shimmer key={i} width={i === lines - 1 ? "62%" : "100%"} height={rf(13)} borderRadius={rs(7)} />
        ))}
      </View>
    </View>
  );
}

/**
 * The description, final from the first frame: the AI text the scan waited for
 * (or one saved on this phone), else the rule text. Nothing swaps in later.
 * Only replaces the rule text itself, so hand-written copy (onboarding) stays.
 */
function SummaryText({ insight }: { insight: ProductInsight }) {
  const shown = insight.healthSummary ?? insight.gutReaction;
  const facts = insight.summaryFacts;
  const isRuleText = !!facts && facts.v === 1 && !!shown && shown.trim() === facts.ruleText.trim();
  const text = isRuleText ? (insight.aiSummary ?? storedAiSummary(facts) ?? shown) : shown;
  return <Text style={styles.healthSummary}>{text}</Text>;
}

const styles = StyleSheet.create({
  card: { borderRadius: rs(20), borderColor: "#E8EDEA", gap: rs(16) },
  topRow: { flexDirection: "row", alignItems: "center", gap: rs(14) },
  imageWrap: {
    width: rs(104),
    height: rs(104),
    borderRadius: rs(18),
    backgroundColor: ScanResultColors.neutralBg,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  image: { width: rs(104), height: rs(104) },
  meta: { flex: 1, minWidth: rs(0), flexShrink: 1 },
  productName: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(24),
    lineHeight: rf(29),
    letterSpacing: rp(-0.4),
    color: ScanResultColors.textPrimary,
  },
  brand: { fontFamily: "Manrope_400Regular", fontSize: rf(14), color: "#5F6E62", marginTop: rs(2) },
  parent: {
    fontFamily: "Manrope_400Regular",
    fontSize: rf(12),
    color: ScanResultColors.textMuted,
    marginTop: rs(1),
  },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: rs(8), marginTop: rs(8) },
  scoreNumber: { fontFamily: Fonts.scoreNumber, fontSize: rf(40), lineHeight: rf(42), letterSpacing: rp(-1.5) },
  gradePill: {
    alignSelf: "flex-start",
    height: rs(26),
    paddingHorizontal: rs(11),
    borderRadius: rs(13),
    alignItems: "center",
    justifyContent: "center",
  },
  gradeText: { fontFamily: Fonts.scoreNumber, fontSize: rf(13) },
  scoreCaption: { fontFamily: "Manrope_400Regular", fontSize: rf(11), color: "#5F6E62", marginTop: rs(3) },
  barWrap: { gap: rs(6) },
  bar: { flexDirection: "row", gap: rs(4), height: rs(8) },
  seg: { flex: 1, borderRadius: rs(4) },
  marker: {
    position: "absolute",
    top: rs(-5),
    width: rs(18),
    height: rs(18),
    marginLeft: rs(-9),
    borderRadius: rs(9),
    backgroundColor: "#FFFFFF",
    borderWidth: 3,
    borderColor: ScanResultColors.textPrimary,
  },
  barLabels: { flexDirection: "row" },
  barLabel: { flex: 1, textAlign: "center", fontFamily: Fonts.button, fontSize: rf(11), color: "#5F6E62" },
  hookCallout: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: rs(8),
    paddingVertical: rs(10),
    paddingHorizontal: rs(12),
    borderRadius: rs(12),
    backgroundColor: ScanResultColors.riskRedBg,
  },
  sourceBadgeRow: { flexDirection: "row", alignItems: "center", gap: rs(6) },
  sourceBadgeText: { fontSize: rf(12), color: ScanResultColors.textMuted, fontWeight: "500" },
  hookCalloutText: {
    flex: 1,
    fontSize: rf(13),
    fontWeight: "600",
    lineHeight: rf(18),
    color: ScanResultColors.riskRedText,
  },
  summaryPending: { justifyContent: "space-around" },
  invisible: { opacity: 0 },
  healthSummary: {
    fontFamily: "Manrope_400Regular",
    fontSize: rf(15),
    lineHeight: rf(22),
    color: "#2B2B2B",
  },
  recallRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    padding: rs(12),
    borderRadius: rs(14),
    minHeight: rs(48),
  },
  recallSafe: { backgroundColor: ScanResultColors.riskGreenBg },
  recallUnknown: { backgroundColor: ScanResultColors.neutralBg },
  recallText: { flex: 1, minWidth: rs(0) },
  recallTitle: { fontFamily: Fonts.pageTitle, fontSize: rf(14), color: ScanResultColors.riskGreenText },
  recallSub: {
    fontFamily: "Manrope_600SemiBold",
    fontSize: rf(12),
    lineHeight: rf(16),
    color: ScanResultColors.riskGreenDark,
    marginTop: rs(1),
  },
  /** Keeps the row as tall as its answer. */
  recallSubHidden: { fontSize: rf(12), lineHeight: rf(16), marginTop: rs(1) },
  recallUnknownTitle: { fontFamily: Fonts.button, fontSize: rf(14), color: ScanResultColors.textMuted },
});
