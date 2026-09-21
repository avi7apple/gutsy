import { Shimmer } from "@/components/SkeletonCard";
import { ScanResultColors } from "@/constants/theme";
import { CachedImage } from "@/components/ui/CachedImage";
import { isHeuristicOffImageUrl, normalizeOffImageUrl } from "@/lib/off-image";
import { resolveProductImageUrl } from "@/lib/product-image-recovery";
import { getHookHighlight } from "@/lib/scan-hook-highlight";
import { getHealthGradeStyles } from "@/lib/scan-result/risk-colors";
import type { ProductInsight } from "@/types/product-scan";
import type { ScanAnalysis, ScanResult } from "@/types/scan";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { GutsyScoreRing } from "./GutsyScoreRing";
import { ImpactDetailSheet } from "./ImpactDetailSheet";
import { ImpactRow, type ImpactAreaId, type ImpactChip } from "./ImpactRow";
import { cardStyles } from "./scan-result-styles";

export type RecallRouteParams = {
  recallNumber: string;
  productName: string;
  brandName: string;
  productImageUrl: string;
  details: string;
};

interface ProductInfoCardProps {
  insight: ProductInsight;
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
}

export function ProductInfoCard({
  insight,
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
}: ProductInfoCardProps) {
  const gradeStyles = getHealthGradeStyles(insight.healthGrade);
  const [selectedImpact, setSelectedImpact] = useState<ImpactAreaId | null>(null);

  const hookHighlight = useMemo(
    () => getHookHighlight(hookIngredient, insight),
    [hookIngredient, insight],
  );

  const showParent =
    insight.parentCompany &&
    insight.parentCompany.toLowerCase() !== insight.brandName.toLowerCase();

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
  const [imageRecovering, setImageRecovering] = useState(
    () => insight.productImageSource == null && !initialImageUri,
  );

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
    insight.productImageSource ??
    (imageUri && !imageFailed ? { uri: imageUri } : null);

  return (
    <View style={cardStyles.card}>
      <View style={styles.topRow}>
        <View style={styles.imageWrap}>
          {imageSource ? (
            <CachedImage
              source={imageSource}
              style={styles.image}
              contentFit={insight.productImageContentFit ?? "cover"}
              recyclingKey={
                imageUri ??
                (typeof insight.productImageSource === "number"
                  ? String(insight.productImageSource)
                  : "menu-item")
              }
              priority="high"
              onError={() => {
                if (imageFailed) return;
                setImageRecovering(true);
                void resolveProductImageUrl(
                  {
                    barcode: barcode ?? "",
                    name: insight.productName,
                    brand: insight.brandName,
                    existingUrl: imageUri,
                    forceRefresh: true,
                  },
                ).then((recovered) => {
                  setImageRecovering(false);
                  if (recovered && recovered !== imageUri) {
                    setImageUri(recovered);
                    return;
                  }
                  setImageFailed(true);
                });
              }}
            />
          ) : imageRecovering ? (
            <Shimmer width={88} height={88} borderRadius={14} />
          ) : (
            <Ionicons name="nutrition-outline" size={32} color={ScanResultColors.riskGreen} />
          )}
        </View>
        <View style={styles.meta}>
          <Text style={styles.productName} numberOfLines={3}>
            {insight.productName}
          </Text>
          <Text style={styles.brand}>{insight.brandName}</Text>
          {showParent ? (
            <Text style={styles.parent}>Owned by {insight.parentCompany}</Text>
          ) : null}
          <View style={[styles.gradePill, { backgroundColor: gradeStyles.bg }]}>
            <Ionicons name="warning-outline" size={12} color={gradeStyles.text} />
            <Text style={[styles.gradeText, { color: gradeStyles.text }]}>{insight.healthGrade}</Text>
          </View>
        </View>
        <GutsyScoreRing score={insight.gutsyScore} />
      </View>

      <View style={styles.divider} />
      {captureMethod === "multi_step_product" ? (
        <View style={styles.sourceBadgeRow}>
          <Ionicons name="camera-outline" size={14} color={ScanResultColors.textMuted} />
          <Text style={styles.sourceBadgeText}>
            Scanned from label photos
            {scanConfidence ? ` · ${scanConfidence} confidence` : ""}
          </Text>
        </View>
      ) : null}
      {hookHighlight ? (
        <View style={styles.hookCallout}>
          <Ionicons name="alert-circle" size={16} color={ScanResultColors.riskRedText} />
          <Text style={styles.hookCalloutText}>{hookHighlight.sentence}</Text>
        </View>
      ) : null}
      <Text style={styles.healthSummaryLabel}>Health summary</Text>
      <Text style={styles.healthSummary}>{insight.healthSummary ?? insight.gutReaction}</Text>

      <ImpactRow chips={impactChips} onSelect={setSelectedImpact} />

      {recallStatus === "found" && insight.recallDetails ? (
        <Pressable
          style={[styles.recallRow, styles.recallDanger]}
          onPress={() =>
            onRecallPress({
              recallNumber: insight.recallDetails!.recallNumber,
              productName: insight.productName,
              brandName: insight.brandName,
              productImageUrl: insight.productImageUrl ?? "",
              details: JSON.stringify(insight.recallDetails),
            })
          }
        >
          <Ionicons name="alert-circle" size={18} color={ScanResultColors.riskRed} />
          <Text style={styles.recallDangerText}>
            Active FDA recall on record — tap to learn more
          </Text>
        </Pressable>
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
          <Ionicons name="shield-checkmark" size={18} color={ScanResultColors.riskGreenDark} />
          <Text style={styles.recallSafeText}>
            No active recall — past recall in {insight.recallHistory.date.slice(0, 4) || "the past"}, since resolved. Tap for details.
          </Text>
        </Pressable>
      ) : recallStatus === "clear" ? (
        <View style={[styles.recallRow, styles.recallSafe]}>
          <Ionicons name="shield-checkmark" size={18} color={ScanResultColors.riskGreenDark} />
          <Text style={styles.recallSafeText}>No active FDA recalls found</Text>
        </View>
      ) : (
        <View style={[styles.recallRow, styles.recallUnknown]}>
          <Ionicons name="help-circle-outline" size={18} color={ScanResultColors.textMuted} />
          <Text style={styles.recallUnknownText}>Recall status unavailable</Text>
        </View>
      )}

      <ImpactDetailSheet
        visible={selectedImpact != null}
        chip={selectedChip}
        impactDetails={impactDetails}
        onClose={() => setSelectedImpact(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  imageWrap: {
    width: 88,
    height: 88,
    borderRadius: 14,
    backgroundColor: ScanResultColors.imageBg,
    borderWidth: 1,
    borderColor: ScanResultColors.imageBorder,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  image: { width: 88, height: 88 },
  meta: { flex: 1, minWidth: 0, flexShrink: 1 },
  productName: {
    fontSize: 17,
    fontWeight: "600",
    color: ScanResultColors.textPrimary,
    lineHeight: 22,
  },
  brand: { fontSize: 13, color: ScanResultColors.textSecondary, marginTop: 2 },
  parent: {
    fontSize: 12,
    fontStyle: "italic",
    color: ScanResultColors.textItalic,
    marginTop: 2,
  },
  gradePill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    marginTop: 6,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 20,
  },
  gradeText: { fontSize: 12, fontWeight: "600" },
  divider: {
    height: 1,
    backgroundColor: ScanResultColors.divider,
    marginTop: 12,
  },
  hookCallout: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: ScanResultColors.riskRedBg,
  },
  sourceBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
  },
  sourceBadgeText: {
    fontSize: 12,
    color: ScanResultColors.textMuted,
    fontWeight: "500",
  },
  hookCalloutText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
    color: ScanResultColors.riskRedText,
  },
  healthSummaryLabel: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: ScanResultColors.textMuted,
    marginTop: 12,
    marginBottom: 4,
  },
  healthSummary: {
    fontSize: 13,
    fontStyle: "italic",
    color: ScanResultColors.textSecondary,
    lineHeight: 20.8,
  },
  recallRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    minHeight: 44,
  },
  recallSafe: { backgroundColor: ScanResultColors.riskGreenBg },
  recallDanger: { backgroundColor: ScanResultColors.riskRedBg },
  recallUnknown: { backgroundColor: ScanResultColors.neutralBg },
  recallSafeText: { fontSize: 13, fontWeight: "700", color: ScanResultColors.riskGreenText, flex: 1 },
  recallDangerText: { fontSize: 13, fontWeight: "700", color: ScanResultColors.riskRedText, flex: 1 },
  recallUnknownText: { fontSize: 13, fontWeight: "600", color: ScanResultColors.textMuted, flex: 1 },
});
