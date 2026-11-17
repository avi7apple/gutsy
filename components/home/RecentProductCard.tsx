import { Colors, Fonts } from "@/constants/theme";
import { CachedImage } from "@/components/ui/CachedImage";
import { rp, rf } from "@/lib/hooks/use-responsive";
import { resolveProductImageUrl } from "@/lib/product-image-recovery";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import { capitalizeWords } from "@/lib/utils/text-formatting";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

export type RecentProductScan = {
  id: string;
  food_name: string;
  product_name?: string | null;
  image_url: string | null;
  barcode?: string | null;
  gut_score?: number | null;
  brand?: string | null;
  created_at: string;
};


function getTimeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

interface RecentProductCardProps {
  scan: RecentProductScan;
  onPress: () => void;
  delayMs?: number;
  /** Last row in the card: no divider under it. */
  last?: boolean;
}

export function RecentProductCard({ scan, onPress, delayMs = 0, last = false }: RecentProductCardProps) {
  const score = scan.gut_score ?? null;
  const timeAgo = getTimeAgo(scan.created_at);
  const displayName = capitalizeWords(scan.product_name ?? scan.food_name);
  const subtitle = scan.brand ? `${scan.brand} · ${timeAgo}` : timeAgo;
  const badge = score !== null ? getScoreRiskBadgeStyles(score) : null;

  const [imageUri, setImageUri] = useState<string | null>(scan.image_url);
  const recoveryAttemptedRef = useRef(false);

  useEffect(() => {
    recoveryAttemptedRef.current = false;
    setImageUri(scan.image_url);
    if (scan.image_url || !scan.barcode) return;
    let cancelled = false;
    void resolveProductImageUrl({
      barcode: scan.barcode,
      name: scan.product_name ?? scan.food_name,
    }).then((url) => {
      if (!cancelled && url) setImageUri(url);
    });
    return () => { cancelled = true; };
  }, [scan.id, scan.image_url, scan.barcode, scan.product_name, scan.food_name]);

  const handleImageError = () => {
    if (recoveryAttemptedRef.current || !scan.barcode) {
      setImageUri(null);
      return;
    }
    recoveryAttemptedRef.current = true;
    void resolveProductImageUrl({
      barcode: scan.barcode,
      name: scan.product_name ?? scan.food_name,
      forceRefresh: true,
    })
      .then((url) => setImageUri(url && url !== imageUri ? url : null))
      .catch(() => setImageUri(null));
  };

  const opacity = useSharedValue(0);
  const translateY = useSharedValue(12);

  useEffect(() => {
    opacity.value = withDelay(
      delayMs,
      withTiming(1, { duration: 500, easing: Easing.out(Easing.ease) }),
    );
    translateY.value = withDelay(
      delayMs,
      withTiming(0, { duration: 500, easing: Easing.out(Easing.ease) }),
    );
  }, [delayMs, opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <TouchableOpacity style={[styles.row, !last && styles.divider]} onPress={onPress} activeOpacity={0.7}>
        <View style={styles.thumb}>
          {imageUri ? (
            <CachedImage
              source={{ uri: imageUri }}
              style={styles.thumbImage}
              contentFit="contain"
              recyclingKey={scan.id}
              priority="high"
              onError={handleImageError}
            />
          ) : (
            <Ionicons name="barcode-outline" size={rp(20)} color={Colors.textMuted} />
          )}
        </View>
        <View style={styles.content}>
          <Text style={styles.name} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        {badge && score !== null ? (
          <View style={[styles.pill, { backgroundColor: badge.bg }]}>
            <View style={[styles.pillDot, { backgroundColor: badge.accent }]} />
            <Text style={[styles.pillText, { color: badge.text }]}>{Math.round(score)}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: rp(12), paddingVertical: rp(10) },
  divider: { borderBottomWidth: 1, borderBottomColor: "#EEF2EF" },
  thumb: {
    width: rp(52),
    height: rp(52),
    borderRadius: rp(12),
    backgroundColor: "#F4F7F4",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  thumbImage: { width: "86%", height: "86%", backgroundColor: "transparent" },
  content: { flex: 1, minWidth: 0 },
  name: { fontFamily: Fonts.button, fontSize: rf(15), lineHeight: rf(19), color: Colors.text },
  sub: { fontFamily: Fonts.body, fontSize: rf(12), color: "#6B7A6D", marginTop: rp(1) },
  pill: { flexDirection: "row", alignItems: "center", gap: rp(5), height: rp(24), paddingHorizontal: rp(9), borderRadius: rp(999) },
  pillDot: { width: rp(7), height: rp(7), borderRadius: rp(4) },
  pillText: { fontFamily: Fonts.scoreNumber, fontSize: rp(12) },
});
