import { CachedImage } from "@/components/ui/CachedImage";
import { Shimmer } from "@/components/SkeletonCard";
import { DiscoverGutsyScoreBadge } from "@/components/discover/DiscoverGutsyScoreBadge";
import { ScanResultColors } from "@/constants/theme";
import { getAlternativesEmptyMessage, MIN_GUT_DELTA } from "@/lib/alternative-archetypes";
import { isHeuristicOffImageUrl, normalizeOffImageUrl } from "@/lib/off-image";
import { getCuratedSeedImageUrl, pickBestAlternativeImage, resolveProductImageUrl } from "@/lib/product-image-recovery";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import type { ProductAlternative } from "@/types/product-scan";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { cardStyles } from "./scan-result-styles";

function AlternativeRow({
  alt,
  delta,
  onSelect,
  locked,
  onLockedPress,
}: {
  alt: ProductAlternative;
  delta: number | null;
  onSelect: () => void;
  locked?: boolean;
  onLockedPress?: () => void;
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
  const [imageRecovering, setImageRecovering] = useState(() => !initialImageUri);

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
    onSelect();
  };

  return (
    <Pressable
      style={({ pressed }) => [
        styles.altCard,
        locked && styles.altCardLocked,
        pressed && styles.altCardPressed,
      ]}
      onPress={handlePress}
    >
      <View style={styles.altImage}>
        {showImage ? (
          <CachedImage
            source={{ uri: imageUri! }}
            style={styles.altImg}
            onError={handleImageError}
          />
        ) : imageRecovering ? (
          <Shimmer width={48} height={48} borderRadius={11} />
        ) : (
          <Ionicons name="nutrition-outline" size={24} color={ScanResultColors.riskGreen} />
        )}
      </View>
      <View style={styles.altMeta}>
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
            <Ionicons name="lock-closed" size={12} color={ScanResultColors.textMuted} />
            <Text style={styles.lockedReason}>Upgrade to view</Text>
          </View>
        ) : delta != null && delta > 0 ? (
          <View style={[styles.deltaBadge, { backgroundColor: getScoreRiskBadgeStyles(delta).bg }]}>
            <Text style={[styles.deltaText, { color: getScoreRiskBadgeStyles(delta).text }]}>
              {delta >= MIN_GUT_DELTA ? `+${delta} pts` : `+${delta}`}
            </Text>
          </View>
        ) : null}
      </View>
      <DiscoverGutsyScoreBadge score={alt.gutsyScore} size="sm" />
    </Pressable>
  );
}

interface BetterAlternativesCardProps {
  alternatives: ProductAlternative[];
  currentScore: number;
  loading?: boolean;
  alternativesLocked?: boolean;
  onSelectAlternative: (alt: ProductAlternative) => void;
  onLockedAlternativePress?: () => void;
}

export function BetterAlternativesCard({
  alternatives,
  currentScore,
  loading,
  alternativesLocked,
  onSelectAlternative,
  onLockedAlternativePress,
}: BetterAlternativesCardProps) {
  const visible = alternatives.slice(0, 6);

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
        {visible.map((alt) => {
          const delta =
            typeof alt.gutsyScore === "number"
              ? Math.round(alt.gutsyScore - currentScore)
              : null;
          return (
            <AlternativeRow
              key={alt.barcode ? `${alt.barcode}-${alt.productName}` : `${alt.productName}-${alt.brandName}`}
              alt={alt}
              delta={delta}
              locked={alternativesLocked}
              onLockedPress={onLockedAlternativePress}
              onSelect={() => onSelectAlternative(alt)}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    ...cardStyles.sectionLabel,
    marginBottom: 12,
  },
  list: {
    gap: 10,
  },
  altCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 14,
    backgroundColor: ScanResultColors.neutralBg,
  },
  altCardLocked: {
    opacity: 0.72,
  },
  altCardPressed: {
    opacity: 0.85,
  },
  altImage: {
    width: 48,
    height: 48,
    borderRadius: 11,
    backgroundColor: ScanResultColors.imageBg,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  altImg: {
    width: 48,
    height: 48,
  },
  altMeta: {
    flex: 1,
    gap: 2,
  },
  altName: {
    fontSize: 14,
    fontWeight: "600",
    color: ScanResultColors.textPrimary,
  },
  altBrand: {
    fontSize: 12,
    color: ScanResultColors.textMuted,
  },
  deltaBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginTop: 4,
  },
  deltaText: {
    fontSize: 11,
    fontWeight: "600",
  },
  lockedReasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  lockedReason: {
    fontSize: 11,
    color: ScanResultColors.textMuted,
  },
  emptyText: {
    fontSize: 14,
    color: ScanResultColors.textMuted,
    lineHeight: 20,
  },
  loadingRow: {
    gap: 10,
  },
  loadingCard: {
    marginBottom: 0,
  },
});
