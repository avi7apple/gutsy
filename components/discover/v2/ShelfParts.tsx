import { PreloadProduct } from "@/components/preload/PreloadProduct";
import { prefetchBarcodeScan } from "@/lib/discover-scan-prefetch";
import { DiscoverProductThumbnail } from "@/components/discover/DiscoverProductThumbnail";
import { Fonts } from "@/constants/theme";
import type { ShelfProduct } from "@/lib/discover-shelves";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import { shelfDisplayName } from "@/lib/discover-shelves";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export const ShelfColors = {
  primary: "#325C3A",
  text: "#1A1A1A",
  secondary: "#6B7A6D",
  border: "#E8EDEA",
  divider: "#EEF2EF",
  good: "#3B6D11",
  goodBg: "#EAF3DE",
};

/** Canonical score with its tier dot. `onWhite` is for pills laid over a tinted photo. */
export function ScorePill({ score, onWhite = false }: { score: number; onWhite?: boolean }) {
  const tier = getScoreRiskBadgeStyles(score);
  return (
    <View
      style={[styles.pill, { backgroundColor: onWhite ? "#FFFFFF" : tier.bg }]}
      accessibilityLabel={`Gutsy score ${score}`}
    >
      <View style={[styles.dot, { backgroundColor: tier.accent }]} />
      <Text style={[styles.pillText, { color: tier.text }]}>{score}</Text>
    </View>
  );
}

export function SectionHeading({
  title,
  subtitle,
  onSeeAll,
  small = false,
}: {
  title: string;
  subtitle?: string;
  onSeeAll?: () => void;
  small?: boolean;
}) {
  return (
    <View style={styles.heading}>
      <View style={styles.headingText}>
        <Text style={[styles.h2, small && styles.h2Small]} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
      </View>
      {onSeeAll ? (
        <Pressable onPress={onSeeAll} hitSlop={10} accessibilityRole="link" accessibilityLabel={`See all ${title}`}>
          <Text style={styles.more}>See all</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function useOpenProduct() {
  const router = useRouter();
  return (product: Pick<ShelfProduct, "barcode"> & Partial<Pick<ShelfProduct, "name" | "brand" | "imageUrl">>) => {
    prefetchBarcodeScan(
      product.barcode,
      product.name ? { name: product.name, brand: product.brand, imageUrl: product.imageUrl } : undefined,
      { via: "shelf tap" },
    );
    router.push({
      pathname: "/scan-result",
      params: {
        barcode: product.barcode,
        viewOnly: "1",
        // Display only, while the page loads: never used for the score.
        ...(product.name ? { hintName: product.name } : {}),
        ...(product.brand ? { hintBrand: product.brand } : {}),
        ...(product.imageUrl ? { hintImage: product.imageUrl } : {}),
      },
    });
  };
}

/** One ranked product: number, photo, name/brand, tried badge, score. */
export function RankRow({
  rank,
  product,
  score,
  tried,
  note,
  last = false,
}: {
  rank: number;
  product: ShelfProduct;
  score: number;
  tried: boolean;
  /** Short green ✓ fact under the brand ("Low sugar"). */
  note?: string | null;
  last?: boolean;
}) {
  const open = useOpenProduct();
  const name = shelfDisplayName(product.name, product.brand);
  return (
    <Pressable
      style={({ pressed }) => [styles.rank, last && styles.rankLast, pressed && styles.pressed]}
      onPress={() => open(product)}
      accessibilityRole="button"
      accessibilityLabel={`Number ${rank}, ${name} by ${product.brand}, score ${score}${tried ? ", tried" : ""}`}
    >
      <PreloadProduct barcode={product.barcode} />
      <Text style={styles.num}>{rank}</Text>
      <View style={styles.rankImage}>
        <DiscoverProductThumbnail
          barcode={product.barcode}
          name={product.name}
          brand={product.brand}
          imageUrl={product.imageUrl}
          contentFit="contain"
          transition={180}
          style={styles.rankThumb}
        />
      </View>
      <View style={styles.rankText}>
        <Text style={styles.rankName} numberOfLines={2}>
          {name}
        </Text>
        <Text style={styles.rankBrand} numberOfLines={1}>
          {product.brand}
        </Text>
        {note ? (
          <View style={styles.note}>
            <Ionicons name="checkmark" size={rs(12)} color={ShelfColors.good} />
            <Text style={styles.noteText} numberOfLines={1}>
              {note}
            </Text>
          </View>
        ) : null}
      </View>
      {tried ? (
        <View style={styles.tried}>
          <Ionicons name="checkmark" size={rs(13)} color={ShelfColors.good} />
        </View>
      ) : null}
      <ScorePill score={score} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(5),
    height: rs(24),
    paddingHorizontal: rs(9),
    borderRadius: rp(999),
    alignSelf: "flex-start",
  },
  dot: { width: rs(7), height: rs(7), borderRadius: rs(4) },
  pillText: { fontFamily: Fonts.scoreNumber, fontSize: rf(12) },

  heading: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: rs(12),
  },
  headingText: { flex: 1 },
  h2: { fontFamily: Fonts.pageTitle, fontSize: rf(20), color: ShelfColors.text, letterSpacing: rp(-0.3) },
  h2Small: { fontSize: rf(18) },
  sub: { fontFamily: Fonts.body, fontSize: rf(13), color: ShelfColors.secondary, marginTop: rs(3) },
  more: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ShelfColors.primary, paddingBottom: rs(2) },

  rank: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    paddingVertical: rs(12),
    borderBottomWidth: 1,
    borderBottomColor: ShelfColors.divider,
  },
  rankLast: { borderBottomWidth: 0 },
  pressed: { opacity: 0.6 },
  num: {
    width: rs(22),
    textAlign: "center",
    fontFamily: Fonts.scoreNumber,
    fontSize: rf(16),
    color: ShelfColors.primary,
  },
  rankImage: {
    width: rs(60),
    height: rs(60),
    borderRadius: rs(14),
    backgroundColor: "#F4F7F4",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  rankThumb: { width: rs(50), height: rs(50), backgroundColor: "transparent" },
  rankText: { flex: 1, minWidth: 0 },
  rankName: { fontFamily: Fonts.cardTitle, fontSize: rf(15), lineHeight: rf(19), color: ShelfColors.text },
  rankBrand: { fontFamily: Fonts.body, fontSize: rf(12), color: ShelfColors.secondary, marginTop: rs(2) },
  note: { flexDirection: "row", alignItems: "center", gap: rs(3), marginTop: rs(3) },
  noteText: { fontFamily: Fonts.cardTitle, fontSize: rf(12), color: ShelfColors.good },
  tried: {
    width: rs(22),
    height: rs(22),
    borderRadius: rs(11),
    backgroundColor: ShelfColors.goodBg,
    alignItems: "center",
    justifyContent: "center",
  },
});
