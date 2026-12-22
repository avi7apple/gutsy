import { PreloadProduct } from "@/components/preload/PreloadProduct";
import { DiscoverProductThumbnail } from "@/components/discover/DiscoverProductThumbnail";
import { ShelfColors, useOpenProduct } from "@/components/discover/v2/ShelfParts";
import { Fonts } from "@/constants/theme";
import { shelfDisplayName, shelfWhySentence, type DiscoverAisle, type Ranked } from "@/lib/discover-shelves";
import { useSavedBarcodes } from "@/lib/hooks/use-discover-personal";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { useShoppingList } from "@/lib/hooks/use-shopping-list";
import { getScoreRiskColor } from "@/lib/scan-result/risk-colors";
import { addToShoppingList, isOnShoppingList, removeFromShoppingList } from "@/lib/shopping-list";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

function ScoreRing({ score, size = rs(58) }: { score: number; size?: number }) {
  const stroke = size * 0.1;
  const r = (size - stroke) / 2 - 1;
  const c = 2 * Math.PI * r;
  const color = getScoreRiskColor(score);
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`Gutsy score ${score}`}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeOpacity={0.15}
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${(Math.min(100, Math.max(0, score)) / 100) * c} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={StyleSheet.absoluteFill}>
        <Text style={styles.ringScore}>{score}</Text>
      </View>
    </View>
  );
}

export function PickOfWeekCard({
  aisle,
  pick,
  comparator,
}: {
  aisle: DiscoverAisle;
  pick: Ranked;
  comparator: Ranked | null;
}) {
  const open = useOpenProduct();
  const list = useShoppingList();
  const { isSaved, toggleSaved } = useSavedBarcodes();
  const { product, score } = pick;
  const name = shelfDisplayName(product.name, product.brand);
  const why = shelfWhySentence(product);
  const onList = list ? isOnShoppingList(list, product.barcode) : false;
  const saved = isSaved(product.barcode);

  const handleList = () => {
    void Haptics.selectionAsync().catch(() => undefined);
    if (onList) void removeFromShoppingList(product.barcode);
    else
      void addToShoppingList({
        barcode: product.barcode,
        name,
        brand: product.brand,
        imageUrl: product.imageUrl,
      });
  };

  const handleSave = () => {
    void Haptics.selectionAsync().catch(() => undefined);
    void toggleSaved({
      barcode: product.barcode,
      productName: name,
      brandName: product.brand,
      imageUrl: product.imageUrl ?? null,
      gutScore: score,
    });
  };

  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => open(product)}
        accessibilityRole="button"
        accessibilityLabel={`Pick of the week: ${name} by ${product.brand}, score ${score}`}
      >
        <PreloadProduct barcode={product.barcode} />
        <View style={[styles.top, { backgroundColor: aisle.tint }]}>
          <View style={styles.badge}>
            <Ionicons name="star" size={rs(12)} color="#EF9F27" />
            <Text style={styles.badgeText}>PICK OF THE WEEK</Text>
          </View>
          <View style={styles.photo}>
            <DiscoverProductThumbnail
              barcode={product.barcode}
              name={product.name}
              brand={product.brand}
              imageUrl={product.imageUrl}
              contentFit="contain"
              transition={180}
              style={styles.thumb}
            />
          </View>
        </View>
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <View style={styles.titleText}>
              <Text style={styles.brand} numberOfLines={1}>
                {product.brand}
              </Text>
              <Text style={styles.name} numberOfLines={2}>
                {name}
              </Text>
            </View>
            <ScoreRing score={score} />
          </View>
          {why ? <Text style={styles.why}>{why}</Text> : null}
          {comparator ? (
            <View style={styles.vs}>
              <Text style={styles.vsText} numberOfLines={1}>
                Instead of {shelfDisplayName(comparator.product.name, comparator.product.brand)}{" "}
                <Text style={[styles.vsScore, { color: getScoreRiskColor(comparator.score) }]}>{comparator.score}</Text>
              </Text>
              <Text style={styles.gain}>+{score - comparator.score} points</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      <View style={styles.actions}>
        <Pressable
          style={({ pressed }) => [styles.primary, onList && styles.primaryDone, pressed && styles.pressed]}
          onPress={handleList}
          accessibilityRole="button"
          accessibilityState={{ selected: onList }}
          accessibilityLabel={onList ? "On your shopping list. Tap to remove" : "Add to shopping list"}
        >
          <Ionicons
            name={onList ? "checkmark" : "add"}
            size={rs(19)}
            color={onList ? ShelfColors.primary : "#FFFFFF"}
          />
          <Text style={[styles.primaryText, onList && styles.primaryTextDone]}>
            {onList ? "On your list" : "Add to list"}
          </Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.save, pressed && styles.pressed]}
          onPress={handleSave}
          accessibilityRole="button"
          accessibilityState={{ selected: saved }}
          accessibilityLabel={saved ? "Saved. Tap to remove" : "Save product"}
        >
          <Ionicons
            name={saved ? "bookmark" : "bookmark-outline"}
            size={rs(19)}
            color={saved ? ShelfColors.primary : ShelfColors.text}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: rs(28),
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ShelfColors.border,
  },
  top: { height: rs(210), alignItems: "center", justifyContent: "flex-end" },
  badge: {
    position: "absolute",
    left: rs(16),
    top: rs(16),
    height: rs(28),
    paddingHorizontal: rs(12),
    borderRadius: rp(999),
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    gap: rs(6),
  },
  badgeText: { fontFamily: Fonts.pageTitle, fontSize: rf(11), letterSpacing: rp(0.6), color: ShelfColors.primary },
  photo: {
    width: rs(150),
    height: rs(160),
    borderTopLeftRadius: rs(18),
    borderTopRightRadius: rs(18),
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    shadowColor: "#325C3A",
    shadowOpacity: 0.16,
    shadowRadius: rp(12),
    shadowOffset: { width: 0, height: rp(6) },
  },
  thumb: { width: rs(124), height: rs(136), backgroundColor: "transparent" },
  body: { paddingHorizontal: rs(18), paddingTop: rs(18), gap: rs(14) },
  titleRow: { flexDirection: "row", alignItems: "center", gap: rs(12) },
  titleText: { flex: 1, minWidth: 0 },
  brand: { fontFamily: Fonts.cardTitle, fontSize: rf(12), color: ShelfColors.secondary },
  name: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(20),
    lineHeight: rf(25),
    letterSpacing: rp(-0.3),
    color: ShelfColors.text,
    marginTop: rs(3),
  },
  ringScore: {
    flex: 1,
    textAlign: "center",
    textAlignVertical: "center",
    lineHeight: rs(58),
    fontFamily: Fonts.scoreNumber,
    fontSize: rf(18),
    color: ShelfColors.text,
  },
  why: { fontFamily: Fonts.body, fontSize: rf(14), lineHeight: rf(20), color: "#3D4D40" },
  vs: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    paddingVertical: rs(10),
    paddingHorizontal: rs(12),
    borderRadius: rs(16),
    backgroundColor: "#F8F9F6",
  },
  vsText: { flex: 1, minWidth: 0, fontFamily: Fonts.body, fontSize: rf(13), color: ShelfColors.secondary },
  vsScore: { fontFamily: Fonts.scoreNumber },
  gain: { fontFamily: Fonts.pageTitle, fontSize: rf(13), color: ShelfColors.good },
  actions: { flexDirection: "row", gap: rs(10), padding: rs(18), paddingTop: rs(14) },
  primary: {
    flex: 1,
    height: rs(50),
    borderRadius: rs(25),
    backgroundColor: ShelfColors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(8),
  },
  primaryDone: { backgroundColor: ShelfColors.goodBg },
  primaryText: { fontFamily: Fonts.pageTitle, fontSize: rf(15), color: "#FFFFFF" },
  primaryTextDone: { color: ShelfColors.primary },
  save: {
    width: rs(50),
    height: rs(50),
    borderRadius: rs(25),
    borderWidth: 1,
    borderColor: ShelfColors.border,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.7 },
});
