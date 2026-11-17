import { RankRowsSkeleton } from "@/components/discover/v2/DiscoverHomeSkeleton";
import { RankRow, ShelfColors } from "@/components/discover/v2/ShelfParts";
import { FadeIn, Shimmer } from "@/components/SkeletonCard";
import { Fonts } from "@/constants/theme";
import { getAisle, type AisleId, type ShelfProduct } from "@/lib/discover-shelves";
import { useDiscoverShelves } from "@/lib/hooks/use-discover-shelves";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Row = {
  key: string;
  rank: number;
  product: ShelfProduct;
  score: number;
  tried: boolean;
  note?: string | null;
};

/**
 * Full shelf list behind Discover's "See all": `?aisle=<id>` for an aisle's
 * ranking, `?kind=for-you` for every personal pick.
 */
export default function DiscoverShelfScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ aisle?: string; kind?: string }>();
  const forYouMode = params.kind === "for-you";
  const aisle = getAisle(params.aisle) ?? getAisle("snacks")!;
  const { ready, forYou, shelfFor, isTried } = useDiscoverShelves();

  const rows = useMemo<Row[]>(() => {
    if (!ready) return [];
    if (forYouMode) {
      return forYou.map((p, i) => ({
        key: p.product.barcode,
        rank: i + 1,
        product: p.product,
        score: p.score,
        tried: isTried(p.product.barcode),
        note: p.reason,
      }));
    }
    const shelf = shelfFor(aisle.id as AisleId);
    return (shelf?.ranked ?? []).map((r) => ({
      key: r.product.barcode,
      rank: r.rank,
      product: r.product,
      score: r.score,
      tried: r.tried,
      note: r.product.barcode === shelf?.pick?.product.barcode ? "Pick of the week" : null,
    }));
  }, [ready, forYouMode, forYou, shelfFor, aisle.id, isTried]);

  const title = forYouMode ? "Top picks for your gut" : `Top rated ${aisle.label.toLowerCase()}`;
  const subtitle = forYouMode
    ? "Matched to your goals and filters, one per kind of product"
    : `${rows.length} products ranked by Gutsy score`;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + rs(8) }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.back}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={rs(24)} color={ShelfColors.text} />
        </Pressable>
      </View>
      <View style={styles.titleBlock}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {ready ? (
          <Text style={styles.subtitle}>{subtitle}</Text>
        ) : (
          <Shimmer width={rs(210)} height={rs(14)} style={styles.subtitleShimmer} />
        )}
      </View>

      {!ready ? (
        <View style={styles.loading}>
          <RankRowsSkeleton rows={8} />
        </View>
      ) : (
        <FadeIn visible style={styles.flex}>
          <FlatList
            data={rows}
            keyExtractor={(r) => r.key}
            renderItem={({ item, index }) => (
              <RankRow
                rank={item.rank}
                product={item.product}
                score={item.score}
                tried={item.tried}
                note={item.note}
                last={index === rows.length - 1}
              />
            )}
            contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + rs(32) }]}
            ListEmptyComponent={
              <Text style={styles.empty}>
                {forYouMode
                  ? "No picks match your filters yet. Scan a few products and check back."
                  : "Nothing on this shelf yet."}
              </Text>
            }
            showsVerticalScrollIndicator={false}
          />
        </FadeIn>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FAF8F3" },
  flex: { flex: 1 },
  header: { paddingHorizontal: rs(16), height: rs(44), justifyContent: "center" },
  back: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(20),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ShelfColors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  titleBlock: { paddingHorizontal: rs(24), paddingTop: rs(8), paddingBottom: rs(8) },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(26), letterSpacing: rp(-0.4), color: ShelfColors.text },
  subtitle: { fontFamily: Fonts.body, fontSize: rf(14), color: ShelfColors.secondary, marginTop: rs(4) },
  subtitleShimmer: { marginTop: rs(8) },
  loading: { paddingHorizontal: rs(24), paddingTop: rs(8) },
  list: { paddingHorizontal: rs(24) },
  empty: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: ShelfColors.secondary,
    textAlign: "center",
    marginTop: rs(40),
  },
});
