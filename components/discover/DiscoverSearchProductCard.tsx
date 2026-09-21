import { DiscoverGutsyScoreBadge } from "@/components/discover/DiscoverGutsyScoreBadge";
import { DiscoverProductThumbnail } from "@/components/discover/DiscoverProductThumbnail";
import { Colors, Fonts, Shadows } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import type { ProductInfo } from "@/lib/product-lookup";
import type { ComputedScores } from "@/lib/scoring-engine";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

type Props = {
  product: ProductInfo;
  scores?: ComputedScores;
  onPress: () => void;
  index?: number;
};

export function DiscoverSearchProductCard({ product, scores, onPress }: Props) {
  const gutScore = scores != null ? Math.round(scores.gut_score ?? 0) : null;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        gutScore != null
          ? `${product.name} by ${product.brand}, Gutsy score ${gutScore}`
          : `${product.name} by ${product.brand}`
      }
    >
      <DiscoverProductThumbnail
        barcode={product.barcode}
        name={product.name}
        brand={product.brand}
        imageUrl={product.imageUrl}
        style={styles.image}
        recyclingKey={product.barcode}
      />

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={2}>
          {product.name}
        </Text>
        {product.brand ? (
          <Text style={styles.brand} numberOfLines={1}>
            {product.brand}
          </Text>
        ) : null}
      </View>

      <View style={styles.right}>
        {gutScore != null ? <DiscoverGutsyScoreBadge score={gutScore} size="sm" /> : null}
        <Ionicons name="chevron-forward" size={rs(14)} color="#C0BBB3" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rs(12),
    gap: rs(12),
    ...Shadows.sm,
  },
  cardPressed: {
    opacity: 0.7,
    backgroundColor: "#F7F4EF",
  },
  image: {
    width: rs(56),
    height: rs(56),
    borderRadius: rs(12),
  },
  info: {
    flex: 1,
    gap: rs(3),
  },
  name: {
    fontFamily: Fonts.productName,
    fontSize: rf(15),
    color: "#1A1A1A",
    lineHeight: rf(20),
  },
  brand: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
  },
  right: {
    alignItems: "center",
    gap: rs(6),
  },
});
