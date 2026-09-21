import { Colors, Fonts, Shadows, Spacing } from "@/constants/theme";
import { CachedImage } from "@/components/ui/CachedImage";
import { DiscoverGutsyScoreBadge } from "@/components/discover/DiscoverGutsyScoreBadge";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { resolveProductImageUrl } from "@/lib/product-image-recovery";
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
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

interface RecentProductCardProps {
  scan: RecentProductScan;
  onPress: () => void;
  delayMs?: number;
}

export function RecentProductCard({ scan, onPress, delayMs = 0 }: RecentProductCardProps) {
  const score = scan.gut_score ?? null;
  const timeAgo = getTimeAgo(scan.created_at);
  const displayName = capitalizeWords(scan.product_name ?? scan.food_name);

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
      <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.9}>
        {imageUri ? (
          <View style={styles.imagePlaceholder}>
            <Ionicons name="barcode-outline" size={20} color={Colors.textMuted} />
            <CachedImage
              source={{ uri: imageUri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              recyclingKey={scan.id}
              priority="high"
              onError={handleImageError}
            />
          </View>
        ) : (
          <View style={styles.imagePlaceholder}>
            <Ionicons name="barcode-outline" size={20} color={Colors.textMuted} />
          </View>
        )}
        <View style={styles.content}>
          <Text style={styles.name} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.time}>{timeAgo}</Text>
        </View>
        {score !== null && (
          <DiscoverGutsyScoreBadge score={Math.round(score)} />
        )}
        <Ionicons name="chevron-forward" size={20} color={Colors.textMuted} />
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    padding: rs(12),
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    gap: rs(12),
    ...Shadows.sm,
  },
  imagePlaceholder: {
    width: rs(48),
    height: rs(48),
    borderRadius: rs(12),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: Fonts.productName,
    fontSize: rf(15),
    color: "#1A1A1A",
    marginBottom: rs(2),
  },
  time: {
    fontFamily: Fonts.timestamp,
    fontSize: rf(12),
    color: Colors.textMuted,
  },
});
