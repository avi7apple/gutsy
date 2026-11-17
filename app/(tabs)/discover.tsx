import { DiscoverScreenLayout } from "@/components/discover/DiscoverScreenLayout";
import { AisleChips } from "@/components/discover/v2/AisleChips";
import { DiscoverHomeSkeleton } from "@/components/discover/v2/DiscoverHomeSkeleton";
import { ForYouRow } from "@/components/discover/v2/ForYouRow";
import { PickOfWeekCard } from "@/components/discover/v2/PickOfWeekCard";
import { RankRow, SectionHeading, ShelfColors } from "@/components/discover/v2/ShelfParts";
import { FadeIn } from "@/components/SkeletonCard";
import { Fonts } from "@/constants/theme";
import { DISCOVER_AISLES, type AisleId } from "@/lib/discover-shelves";
import { useDiscoverShelves } from "@/lib/hooks/use-discover-shelves";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

const FOR_YOU_ON_HOME = 8;
const TOP_RATED_ROWS = 3;
/** "You've tried X of the top N". */
const TRIED_WINDOW = 10;
const FADE_OUT_MS = 110;
const FADE_IN_MS = 220;

/**
 * Discover: search, personal "Top picks for your gut", and "Best in each aisle"
 * (weekly pick + top rated). Recalls moved out of this tab — they live in search
 * (brand reports), Home's recall stories and /recall-stories.
 */
export default function DiscoverScreen() {
  const router = useRouter();
  // The chip highlights instantly; the shelf below swaps while faded out, so
  // text, tint and photos change together instead of photos popping in late.
  const [aisleId, setAisleId] = useState<AisleId>("snacks");
  const [shownAisleId, setShownAisleId] = useState<AisleId>("snacks");
  const targetAisle = useRef<AisleId>("snacks");
  const shelfOpacity = useSharedValue(1);
  const { ready, forYou, shelfFor } = useDiscoverShelves();
  const shelf = useMemo(() => shelfFor(shownAisleId), [shelfFor, shownAisleId]);

  const shownAisle = useRef<AisleId>("snacks");
  const fadeIn = () => {
    shelfOpacity.value = withTiming(1, {
      duration: FADE_IN_MS,
      easing: Easing.out(Easing.cubic),
    });
  };
  const showTargetAisle = () => {
    // Tapped away and back before the fade finished: nothing re-renders, so fade in here.
    if (targetAisle.current === shownAisle.current) fadeIn();
    else setShownAisleId(targetAisle.current);
  };
  const selectAisle = (id: AisleId) => {
    if (id === targetAisle.current) return;
    targetAisle.current = id;
    setAisleId(id);
    shelfOpacity.value = withTiming(0, { duration: FADE_OUT_MS, easing: Easing.out(Easing.quad) }, (finished) => {
      if (finished) runOnJS(showTargetAisle)();
    });
  };
  useEffect(() => {
    shownAisle.current = shownAisleId;
    shelfOpacity.value = withTiming(1, {
      duration: FADE_IN_MS,
      easing: Easing.out(Easing.cubic),
    });
  }, [shownAisleId, shelfOpacity]);
  // rs(6) can't run inside a worklet — compute the pixel value once outside.
  const slideDistance = rs(6);
  const shelfStyle = useAnimatedStyle(() => ({
    opacity: shelfOpacity.value,
    transform: [{ translateY: (1 - shelfOpacity.value) * slideDistance }],
  }));

  // Warm every aisle's pick and top rows once, so switching shows photos from memory.
  useEffect(() => {
    if (!ready) return;
    const urls = new Set<string>();
    for (const aisle of DISCOVER_AISLES) {
      const s = shelfFor(aisle.id);
      if (!s) continue;
      if (s.pick?.product.imageUrl) urls.add(s.pick.product.imageUrl);
      for (const r of s.ranked.slice(0, TOP_RATED_ROWS + 1)) {
        if (r.product.imageUrl) urls.add(r.product.imageUrl);
      }
    }
    if (urls.size > 0) void Image.prefetch([...urls], "memory-disk").catch(() => undefined);
  }, [ready, shelfFor]);

  const topRows = useMemo(() => {
    if (!shelf) return [];
    return shelf.ranked.filter((r) => r.product.barcode !== shelf.pick?.product.barcode).slice(0, TOP_RATED_ROWS);
  }, [shelf]);
  const triedInTop = shelf ? shelf.ranked.slice(0, TRIED_WINDOW).filter((r) => r.tried).length : 0;
  const topCount = shelf ? Math.min(TRIED_WINDOW, shelf.ranked.length) : 0;
  const aisleLower = shelf?.aisle.label.toLowerCase() ?? "";

  const bookmark = (
    <Pressable
      style={({ pressed }) => [styles.bookmark, pressed && styles.pressed]}
      onPress={() =>
        router.push({
          pathname: "/(tabs)/history",
          params: { segment: "scans", filter: "saved" },
        })
      }
      accessibilityRole="button"
      accessibilityLabel="Saved products"
      hitSlop={6}
    >
      <Ionicons name="bookmark-outline" size={rs(20)} color={ShelfColors.text} />
    </Pressable>
  );

  return (
    <>
      <StatusBar style="dark" />
      <DiscoverScreenLayout headerRight={bookmark}>
        <View style={styles.search}>
          <Pressable
            style={styles.searchMain}
            onPress={() => router.push("/discover/search")}
            accessibilityRole="search"
            accessibilityLabel="Search products and brands"
          >
            <Ionicons name="search-outline" size={rs(20)} color={ShelfColors.text} />
            <Text style={styles.searchPlaceholder} numberOfLines={1}>
              Search products and brands
            </Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.scanBtn, pressed && styles.pressed]}
            onPress={() => router.push("/(tabs)/scan")}
            accessibilityRole="button"
            accessibilityLabel="Scan a barcode"
            hitSlop={4}
          >
            <Ionicons name="barcode-outline" size={rs(20)} color={ShelfColors.primary} />
          </Pressable>
        </View>

        {!ready ? (
          <DiscoverHomeSkeleton />
        ) : (
          <FadeIn visible style={styles.sections}>
            {forYou.length > 0 ? (
              <View style={styles.section}>
                <SectionHeading
                  title="Top picks for your gut"
                  subtitle="Matched to your goals and filters"
                  onSeeAll={() =>
                    router.push({
                      pathname: "/discover/shelf",
                      params: { kind: "for-you" },
                    })
                  }
                />
                <ForYouRow picks={forYou.slice(0, FOR_YOU_ON_HOME)} />
              </View>
            ) : null}

            <View style={styles.section}>
              <SectionHeading title="Best in each aisle" subtitle="A new pick every Monday" />
              <AisleChips selected={aisleId} onSelect={selectAisle} />
              <Animated.View style={[styles.shelf, shelfStyle]}>
                {shelf?.pick ? (
                  <PickOfWeekCard aisle={shelf.aisle} pick={shelf.pick} comparator={shelf.comparator} />
                ) : null}

                {shelf && topRows.length > 0 ? (
                  <View style={styles.topRated}>
                    <SectionHeading
                      small
                      title={`Top rated ${aisleLower}`}
                      subtitle={`Ranked by Gutsy score · You've tried ${triedInTop} of the top ${topCount}`}
                    />
                    <View>
                      {topRows.map((r, i) => (
                        <RankRow
                          key={r.product.barcode}
                          rank={r.rank}
                          product={r.product}
                          score={r.score}
                          tried={r.tried}
                          last={i === topRows.length - 1}
                        />
                      ))}
                    </View>
                    <Pressable
                      style={({ pressed }) => [styles.seeAll, pressed && styles.pressed]}
                      onPress={() =>
                        router.push({
                          pathname: "/discover/shelf",
                          params: { aisle: shelf.aisle.id },
                        })
                      }
                      accessibilityRole="button"
                    >
                      <Text style={styles.seeAllText}>
                        See all {shelf.ranked.length} {aisleLower}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </Animated.View>
            </View>
          </FadeIn>
        )}
      </DiscoverScreenLayout>
    </>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  bookmark: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    borderWidth: 1,
    borderColor: ShelfColors.border,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    height: rs(54),
    paddingLeft: rs(16),
    paddingRight: rs(6),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ShelfColors.border,
    borderRadius: rs(18),
    shadowColor: "#1A1A1A",
    shadowOpacity: 0.05,
    shadowRadius: rp(14),
    shadowOffset: { width: 0, height: rp(4) },
    marginTop: rs(8),
    marginBottom: rs(32),
  },
  searchMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    alignSelf: "stretch",
  },
  searchPlaceholder: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: "#8A9A8D",
  },
  scanBtn: {
    width: rs(42),
    height: rs(42),
    borderRadius: rs(14),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
  },
  sections: { gap: rs(32) },
  section: { gap: rs(16) },
  shelf: { gap: rs(16) },
  topRated: { marginTop: rs(8), gap: rs(4) },
  seeAll: {
    marginTop: rs(12),
    height: rs(46),
    borderRadius: rs(23),
    borderWidth: 1,
    borderColor: ShelfColors.border,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  seeAllText: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(14),
    color: ShelfColors.text,
  },
});
