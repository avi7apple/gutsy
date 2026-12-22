import { PreloadProduct } from "@/components/preload/PreloadProduct";
import { DiscoverProductThumbnail } from "@/components/discover/DiscoverProductThumbnail";
import { ScorePill, ShelfColors, useOpenProduct } from "@/components/discover/v2/ShelfParts";
import { Fonts } from "@/constants/theme";
import { shelfDisplayName, tintForLeaf, type ForYouPick } from "@/lib/discover-shelves";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

const TILE_W = rs(140);

/** Horizontal "Top picks for your gut" tiles. */
export function ForYouRow({ picks }: { picks: ForYouPick[] }) {
  const open = useOpenProduct();
  return (
    <ScrollView
      horizontal
      style={styles.bleed}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      decelerationRate="fast"
      snapToInterval={TILE_W + rs(12)}
    >
      {picks.map(({ product, score, reason }) => {
        const name = shelfDisplayName(product.name, product.brand);
        return (
          <Pressable
            key={product.barcode}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            onPress={() => open(product)}
            accessibilityRole="button"
            accessibilityLabel={`${name}, score ${score}${reason ? `, ${reason}` : ""}`}
          >
            <PreloadProduct barcode={product.barcode} />
            <View style={[styles.photo, { backgroundColor: tintForLeaf(product.leaf) }]}>
              <DiscoverProductThumbnail
                barcode={product.barcode}
                name={product.name}
                brand={product.brand}
                imageUrl={product.imageUrl}
                contentFit="contain"
                style={styles.thumb}
              />
              <View style={styles.pill}>
                <ScorePill score={score} onWhite />
              </View>
            </View>
            <Text style={styles.name} numberOfLines={2}>
              {name}
            </Text>
            {reason ? (
              <View style={styles.why}>
                <Ionicons name="checkmark" size={rs(13)} color={ShelfColors.good} />
                <Text style={styles.whyText} numberOfLines={1}>
                  {reason}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // DiscoverScreenLayout pads its content by rs(24); bleed the row to the screen edge.
  bleed: { marginHorizontal: -rs(24) },
  row: { gap: rs(12), paddingHorizontal: rs(24) },
  tile: { width: TILE_W },
  pressed: { opacity: 0.7 },
  photo: {
    height: rs(156),
    borderRadius: rs(20),
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  thumb: { width: TILE_W * 0.76, height: rs(156) * 0.78, backgroundColor: "transparent" },
  pill: { position: "absolute", left: rs(8), top: rs(8) },
  name: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(13),
    lineHeight: rf(17),
    color: ShelfColors.text,
    marginTop: rs(8),
  },
  why: { flexDirection: "row", alignItems: "center", gap: rs(3), marginTop: rs(4) },
  whyText: { flex: 1, fontFamily: Fonts.cardTitle, fontSize: rf(12), color: ShelfColors.good },
});
