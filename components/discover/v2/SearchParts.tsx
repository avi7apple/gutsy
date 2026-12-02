import { DiscoverProductThumbnail } from "@/components/discover/DiscoverProductThumbnail";
import { ScorePill, ShelfColors } from "@/components/discover/v2/ShelfParts";
import { Shimmer } from "@/components/SkeletonCard";
import { Fonts } from "@/constants/theme";
import { hasNoAddedSugar, isDairyFree, isGlutenFree, shelfDisplayName, shelfReasons } from "@/lib/discover-shelves";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { ProductInfo } from "@/lib/product-lookup";
import { getScoreRiskColor } from "@/lib/scan-result/risk-colors";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

export type SearchFilterId = "top" | "dairyFree" | "noAddedSugar" | "glutenFree";

export const SEARCH_FILTERS: { id: SearchFilterId; label: string }[] = [
  { id: "top", label: "Score 75+" },
  { id: "dairyFree", label: "Dairy-free" },
  { id: "noAddedSugar", label: "No added sugar" },
  { id: "glutenFree", label: "Gluten-free" },
];

/**
 * Whether a product passes a filter. Ingredient filters need an ingredient list
 * that confirms the claim — an unknown product is never shown as dairy-free.
 */
export function passesSearchFilter(
  id: SearchFilterId,
  record: Pick<ProductInfo, "ingredients" | "name">,
  score: number | null,
): boolean {
  switch (id) {
    case "top":
      return score !== null && score >= 75;
    case "dairyFree":
      return isDairyFree(record);
    case "noAddedSugar":
      return hasNoAddedSugar(record);
    case "glutenFree":
      return isGlutenFree(record);
  }
}

const DRINK_CATEGORIES = /\b(beverages?|drinks?|sodas?|juices?|waters?|teas?|coffees?|kombucha)\b/i;

/** First plain fact the record supports ("Low sugar"), for the best-match card. */
export function searchReason(record: ProductInfo): string | null {
  const leaf = DRINK_CATEGORIES.test(record.categories ?? "") ? "soda" : "";
  return shelfReasons({ record, leaf, name: record.name })[0] ?? null;
}

/** A red line under low scorers when the ingredient list names added sugar. */
export function searchFlag(record: ProductInfo, score: number | null): string | null {
  if (score === null || score >= 50 || !record.ingredients?.trim()) return null;
  return hasNoAddedSugar(record) ? null : "Contains added sugar";
}

/** Score 75+ / Dairy-free / … chips, plus "Recalls" which switches to FDA brand reports. */
export function SearchFilterChips({
  active,
  onToggle,
  recalls,
  onToggleRecalls,
}: {
  active: ReadonlySet<SearchFilterId>;
  onToggle: (id: SearchFilterId) => void;
  recalls: boolean;
  onToggleRecalls: () => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chipsBleed}
      contentContainerStyle={styles.chipsRow}
      keyboardShouldPersistTaps="handled"
    >
      {SEARCH_FILTERS.map((f) => {
        const on = !recalls && active.has(f.id);
        return (
          <Pressable
            key={f.id}
            style={[styles.chip, on && styles.chipOn]}
            onPress={() => onToggle(f.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            {on ? <Ionicons name="checkmark" size={rs(14)} color="#FFFFFF" /> : null}
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{f.label}</Text>
          </Pressable>
        );
      })}
      <Pressable
        style={[styles.chip, recalls && styles.chipOn]}
        onPress={onToggleRecalls}
        accessibilityRole="button"
        accessibilityState={{ selected: recalls }}
        accessibilityLabel="Recalls: search FDA brand reports"
      >
        <Ionicons name="shield-checkmark-outline" size={rs(14)} color={recalls ? "#FFFFFF" : "#A32D2D"} />
        <Text style={[styles.chipText, recalls && styles.chipTextOn]}>Recalls</Text>
      </Pressable>
    </ScrollView>
  );
}

export function SectionLabel({ children, action }: { children: string; action?: React.ReactNode }) {
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label} accessibilityRole="header">
        {children}
      </Text>
      {action}
    </View>
  );
}

/** Green hero for the top result, shown only when it scores in the green tier. */
export function BestMatchCard({
  product,
  score,
  why,
  onPress,
}: {
  product: ProductInfo;
  score: number;
  why: string | null;
  onPress: () => void;
}) {
  const name = shelfDisplayName(product.name, product.brand);
  return (
    <Pressable
      style={({ pressed }) => [styles.best, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Best match for your gut: ${name} by ${product.brand}, score ${score}`}
    >
      <View style={styles.bestPhoto}>
        <DiscoverProductThumbnail
          barcode={product.barcode}
          name={product.name}
          brand={product.brand}
          imageUrl={product.imageUrl}
          contentFit="contain"
          transition={180}
          style={styles.bestThumb}
        />
      </View>
      <View style={styles.bestText}>
        <Text style={styles.bestLabel}>BEST MATCH FOR YOUR GUT</Text>
        <Text style={styles.bestName} numberOfLines={2}>
          {name}
        </Text>
        <Text style={styles.bestMeta} numberOfLines={1}>
          {why ? `${product.brand} · ${why}` : product.brand}
        </Text>
      </View>
      <View style={[styles.ring, { borderColor: getScoreRiskColor(score) }]}>
        <Text style={styles.ringText}>{score}</Text>
      </View>
    </Pressable>
  );
}

/** One result inside the white results card. `first`/`last` round the card's corners. */
export function SearchResultRow({
  product,
  score,
  flag,
  first,
  last,
  scoring = true,
  thin = false,
  onPress,
}: {
  product: ProductInfo;
  score: number | null;
  flag: string | null;
  /** The record lacks ingredients or label nutrition: tag it instead of a score. */
  thin?: boolean;
  first: boolean;
  last: boolean;
  /** False once the lookup gave up: no score is coming, so don't shimmer. */
  scoring?: boolean;
  onPress: () => void;
}) {
  const name = shelfDisplayName(product.name, product.brand);
  return (
    <View style={[styles.cardSlice, first && styles.cardFirst, last && styles.cardLast]}>
      <Pressable
        style={({ pressed }) => [styles.row, last && styles.rowLast, pressed && styles.pressed]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${name} by ${product.brand}${score !== null ? `, score ${score}` : ""}`}
      >
        <View style={styles.rowImage}>
          <DiscoverProductThumbnail
            barcode={product.barcode}
            name={product.name}
            brand={product.brand}
            imageUrl={product.imageUrl}
            contentFit="contain"
            transition={180}
            style={styles.rowThumb}
          />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowName} numberOfLines={2}>
            {name}
          </Text>
          {product.brand ? (
            <Text style={styles.rowBrand} numberOfLines={1}>
              {product.brand}
            </Text>
          ) : null}
          {thin ? (
            <Text style={styles.thinTag}>Not enough data</Text>
          ) : flag ? (
            <Text style={styles.flag}>{flag}</Text>
          ) : null}
        </View>
        {/* ScorePill pins itself to flex-start; the wrapper centers it in the row. */}
        <View>
          {score !== null ? (
            <ScorePill score={score} />
          ) : scoring ? (
            <Shimmer width={rs(44)} height={rs(24)} borderRadius={999} />
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

/** Same footprint as label + best match + results card. */
export function SearchResultsSkeleton({ rows = 5, withBest = true }: { rows?: number; withBest?: boolean }) {
  return (
    <View style={styles.skeleton} accessibilityLabel="Searching">
      <Shimmer width={rs(170)} height={rs(12)} />
      {withBest ? (
        <View style={[styles.best, styles.bestSkeleton]}>
          <Shimmer width={rs(76)} height={rs(76)} borderRadius={rs(16)} />
          <View style={styles.bestText}>
            <Shimmer width="60%" height={rs(10)} />
            <Shimmer width="85%" height={rs(15)} style={styles.skGap} />
            <Shimmer width="50%" height={rs(12)} style={styles.skGap} />
          </View>
          <Shimmer width={rs(48)} height={rs(48)} borderRadius={rs(24)} />
        </View>
      ) : null}
      <View style={styles.skeletonCard}>
        {Array.from({ length: rows }).map((_, i) => (
          <View key={i} style={[styles.row, i === rows - 1 && styles.rowLast]}>
            <Shimmer width={rs(56)} height={rs(56)} borderRadius={rs(14)} />
            <View style={styles.rowText}>
              <Shimmer width="75%" height={rs(14)} />
              <Shimmer width="40%" height={rs(12)} style={styles.skGap} />
            </View>
            <Shimmer width={rs(44)} height={rs(24)} borderRadius={999} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Centered white card for "no results", errors and empty recall searches. */
export function SearchMessageCard({
  icon,
  title,
  body,
  action,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.message}>
      <View style={styles.messageIcon}>
        <Ionicons name={icon} size={rs(26)} color={ShelfColors.primary} />
      </View>
      <Text style={styles.messageTitle}>{title}</Text>
      <Text style={styles.messageBody}>{body}</Text>
      {action && onAction ? (
        <Pressable
          style={({ pressed }) => [styles.messageBtn, pressed && styles.pressed]}
          onPress={onAction}
          accessibilityRole="button"
        >
          <Text style={styles.messageBtnText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },

  chipsBleed: { marginHorizontal: -rs(20), flexGrow: 0 },
  chipsRow: { gap: rs(8), paddingHorizontal: rs(20) },
  chip: {
    height: rs(36),
    paddingHorizontal: rs(14),
    borderRadius: rp(999),
    borderWidth: 1,
    borderColor: ShelfColors.border,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    gap: rs(6),
  },
  chipOn: { backgroundColor: ShelfColors.primary, borderColor: ShelfColors.primary },
  chipText: { fontFamily: Fonts.cardTitle, fontSize: rf(13), color: "#3D4D40" },
  chipTextOn: { color: "#FFFFFF" },

  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  label: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(12),
    letterSpacing: rp(1.1),
    textTransform: "uppercase",
    color: ShelfColors.secondary,
  },

  best: {
    borderRadius: rs(24),
    backgroundColor: ShelfColors.goodBg,
    padding: rs(16),
    flexDirection: "row",
    alignItems: "center",
    gap: rs(14),
  },
  bestSkeleton: { backgroundColor: "#F1F4EE" },
  bestPhoto: {
    width: rs(76),
    height: rs(76),
    borderRadius: rs(16),
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  bestThumb: { width: rs(64), height: rs(64), backgroundColor: "transparent" },
  bestText: { flex: 1, minWidth: 0 },
  bestLabel: { fontFamily: Fonts.pageTitle, fontSize: rf(11), letterSpacing: rp(1), color: ShelfColors.good },
  bestName: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(16),
    lineHeight: rf(20),
    color: ShelfColors.text,
    marginTop: rs(4),
  },
  bestMeta: { fontFamily: Fonts.body, fontSize: rf(12), color: "#3D4D40", marginTop: rs(2) },
  ring: {
    width: rs(48),
    height: rs(48),
    borderRadius: rs(24),
    borderWidth: 4,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  ringText: { fontFamily: Fonts.scoreNumber, fontSize: rf(17), color: ShelfColors.text },

  cardSlice: {
    backgroundColor: "#FFFFFF",
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: ShelfColors.border,
    paddingHorizontal: rs(14),
  },
  cardFirst: { borderTopWidth: 1, borderTopLeftRadius: rs(20), borderTopRightRadius: rs(20), paddingTop: rs(4) },
  cardLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: rs(20),
    borderBottomRightRadius: rs(20),
    paddingBottom: rs(4),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    paddingVertical: rs(10),
    borderBottomWidth: 1,
    borderBottomColor: ShelfColors.divider,
  },
  rowLast: { borderBottomWidth: 0 },
  rowImage: {
    width: rs(56),
    height: rs(56),
    borderRadius: rs(14),
    backgroundColor: "#F4F7F4",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  rowThumb: { width: rs(47), height: rs(47), backgroundColor: "transparent" },
  rowText: { flex: 1, minWidth: 0 },
  rowName: { fontFamily: Fonts.cardTitle, fontSize: rf(15), lineHeight: rf(19), color: ShelfColors.text },
  rowBrand: { fontFamily: Fonts.body, fontSize: rf(12), color: ShelfColors.secondary, marginTop: rs(2) },
  flag: { fontFamily: Fonts.pageTitle, fontSize: rf(11), color: "#A32D2D", marginTop: rs(3) },
  thinTag: { fontFamily: Fonts.pageTitle, fontSize: rf(11), color: "#8A8A8A", marginTop: rs(3) },

  skeleton: { gap: rs(12) },
  skGap: { marginTop: rs(7) },
  skeletonCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ShelfColors.border,
    borderRadius: rs(20),
    paddingHorizontal: rs(14),
    paddingVertical: rs(4),
  },

  message: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ShelfColors.border,
    borderRadius: rs(24),
    paddingVertical: rs(28),
    paddingHorizontal: rs(20),
    alignItems: "center",
    gap: rs(10),
  },
  messageIcon: {
    width: rs(56),
    height: rs(56),
    borderRadius: rs(28),
    backgroundColor: ShelfColors.goodBg,
    alignItems: "center",
    justifyContent: "center",
  },
  messageTitle: { fontFamily: Fonts.pageTitle, fontSize: rf(17), color: ShelfColors.text, textAlign: "center" },
  messageBody: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    lineHeight: rf(20),
    color: ShelfColors.secondary,
    textAlign: "center",
  },
  messageBtn: {
    marginTop: rs(6),
    height: rs(48),
    paddingHorizontal: rs(22),
    borderRadius: rs(24),
    backgroundColor: ShelfColors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  messageBtnText: { fontFamily: Fonts.pageTitle, fontSize: rf(15), color: "#FFFFFF" },
});
