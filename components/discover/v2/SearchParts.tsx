import { ShelfColors } from "@/components/discover/v2/ShelfParts";
import { Shimmer } from "@/components/SkeletonCard";
import { Fonts } from "@/constants/theme";
import { hasNoAddedSugar, isDairyFree, isGlutenFree, shelfDisplayName } from "@/lib/discover-shelves";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { ProductInfo } from "@/lib/product-lookup";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

export type SearchFilterId = "dairyFree" | "noAddedSugar" | "glutenFree";

export const SEARCH_FILTERS: { id: SearchFilterId; label: string }[] = [
  { id: "dairyFree", label: "Dairy-free" },
  { id: "noAddedSugar", label: "No added sugar" },
  { id: "glutenFree", label: "Gluten-free" },
];

/**
 * Whether a product passes a filter. Ingredient filters need an ingredient list
 * that confirms the claim — an unknown product is never shown as dairy-free.
 */
export function passesSearchFilter(id: SearchFilterId, record: Pick<ProductInfo, "ingredients" | "name">): boolean {
  switch (id) {
    case "dairyFree":
      return isDairyFree(record);
    case "noAddedSugar":
      return hasNoAddedSugar(record);
    case "glutenFree":
      return isGlutenFree(record);
  }
}

/** "157.6g" → "157.6 g", "4X40G" → "4 × 40 g". Null when it's not a short, clean size. */
export function formatQuantity(raw: string | undefined): string | null {
  const q = raw?.trim();
  if (!q) return null;
  const tidy = q
    .replace(/(\d)\s*[x×]\s*(\d)/gi, "$1 × $2")
    .replace(/(\d(?:[.,]\d+)?)\s*(kg|g|mg|ml|cl|l|oz|lb|fl\.? ?oz)\b/gi, (_, n: string, u: string) => `${n} ${u.toLowerCase()}`)
    .replace(/\s+/g, " ");
  return tidy.length <= 18 && /\d/.test(tidy) ? tidy : null;
}

/** Brands come back as "mars" or "MARS DUO": show "Mars" / "Mars Duo". The first brand only. */
export function formatBrand(raw: string | undefined): string {
  const first = (raw ?? "").split(",")[0].trim();
  if (!first) return "";
  if (first !== first.toLowerCase() && first !== first.toUpperCase()) return first;
  return first.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_, sep: string, c: string) => sep + c.toUpperCase());
}

/** Dairy-free / … chips, plus "Recalls" which switches to FDA brand reports. */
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

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * One search result: a big photo tile, the name, and brand · size. Each row is its own
 * soft card; it fades in when it first appears and gives a light tap on press.
 */
export function SearchResultRow({
  product,
  photoUrl,
  photoReady = true,
  index,
  onPress,
}: {
  product: ProductInfo;
  /** What to show in the tile (our CDN copy or the OFF photo). */
  photoUrl: string | undefined;
  /** False while we still check for a faster copy: the tile waits instead of loading the slow one. */
  photoReady?: boolean;
  /** Position in the list: the first screenful loads its photos first. */
  index: number;
  onPress: () => void;
}) {
  const name = shelfDisplayName(product.name, product.brand);
  const brand = formatBrand(product.brand);
  const size = formatQuantity(product.quantity);
  const meta = [brand, size].filter(Boolean).join(" · ");
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View entering={FadeIn.duration(220)} style={styles.rowWrap}>
      <AnimatedPressable
        style={[styles.rowCard, pressStyle]}
        onPressIn={() => {
          scale.value = withSpring(0.975, { damping: 20, stiffness: 420 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 18, stiffness: 320 });
        }}
        onPress={() => {
          if (process.env.EXPO_OS === "ios") void Haptics.selectionAsync();
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={meta ? `${name}, ${meta}` : name}
      >
        <View style={styles.photoTile}>
          {photoReady && photoUrl ? (
            <Image
              source={{ uri: photoUrl }}
              recyclingKey={product.barcode}
              contentFit="cover"
              transition={{ duration: 220, effect: "cross-dissolve" }}
              cachePolicy="memory-disk"
              priority={index < 6 ? "high" : "normal"}
              style={styles.photo}
              accessibilityIgnoresInvertColors
            />
          ) : null}
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowName} numberOfLines={2}>
            {name}
          </Text>
          {meta ? (
            <Text style={styles.rowMeta} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={rs(18)} color="#B9C2BB" />
      </AnimatedPressable>
    </Animated.View>
  );
}

/** Same shape as the result rows, shimmering while the first results load. */
export function SearchResultsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Searching">
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={[styles.rowWrap, styles.rowCard]}>
          <Shimmer width={rs(84)} height={rs(84)} borderRadius={rs(18)} />
          <View style={styles.rowText}>
            <Shimmer width="80%" height={rs(15)} />
            <Shimmer width="55%" height={rs(15)} style={styles.skGapSmall} />
            <Shimmer width="38%" height={rs(12)} style={styles.skGap} />
          </View>
        </View>
      ))}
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

  rowWrap: { marginBottom: rs(10) },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(14),
    padding: rs(10),
    paddingRight: rs(14),
    borderRadius: rs(22),
    backgroundColor: "#FFFFFF",
    shadowColor: "#1F2A22",
    shadowOpacity: 0.06,
    shadowRadius: rs(14),
    shadowOffset: { width: 0, height: rs(4) },
    elevation: 2,
  },
  photoTile: {
    width: rs(84),
    height: rs(84),
    borderRadius: rs(18),
    backgroundColor: "#F4F2EC",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  photo: { width: "100%", height: "100%" },
  rowText: { flex: 1, minWidth: 0 },
  rowName: { fontFamily: Fonts.cardTitle, fontSize: rf(16), lineHeight: rf(21), color: ShelfColors.text },
  rowMeta: { fontFamily: Fonts.body, fontSize: rf(13), color: ShelfColors.secondary, marginTop: rs(4) },
  skGap: { marginTop: rs(10) },
  skGapSmall: { marginTop: rs(6) },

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
