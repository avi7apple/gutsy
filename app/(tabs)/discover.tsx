import { DiscoverCategoryTile } from "@/components/discover/DiscoverCategoryTile";
import { DiscoverChainCard } from "@/components/discover/DiscoverChainCard";
import { DiscoverRetailerCard } from "@/components/discover/DiscoverRetailerCard";
import { DiscoverScreenLayout } from "@/components/discover/DiscoverScreenLayout";
import { DiscoverSectionHeader } from "@/components/discover/DiscoverSectionHeader";
import {
  getDiscoverCategories,
  getFeaturedChains,
  getFeaturedRetailers,
} from "@/lib/discover-content";
import { prefetchDiscoverLocalAssets, prefetchAllCategoryImages, prefetchChainMenuImages, prefetchRetailerProductImages } from "@/lib/prefetch-discover-assets";
import { rs } from "@/lib/hooks/use-responsive";
import { Fonts } from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export default function DiscoverScreen() {
  const router = useRouter();

  const categories = useMemo(() => getDiscoverCategories(), []);
  const featuredRetailers = useMemo(() => getFeaturedRetailers(4), []);
  const featuredChains = useMemo(() => getFeaturedChains(4), []);

  useEffect(() => {
    prefetchDiscoverLocalAssets();
    prefetchAllCategoryImages();
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <DiscoverScreenLayout>
        {/* Search bar is a navigation trigger — full-screen search opens on tap */}
        <Pressable
          onPress={() => router.push("/discover/search")}
          accessibilityRole="search"
          accessibilityLabel="Search products, brands & safety reports"
        >
          <View style={styles.searchBar} pointerEvents="none">
            <Ionicons name="search-outline" size={rs(20)} color="#6B7280" style={styles.searchIcon} />
            <Text style={styles.searchPlaceholder}>Search products, brands & safety reports</Text>
          </View>
        </Pressable>

        <>
            <View style={styles.section}>
              <DiscoverSectionHeader
                title="Safety by Store"
                seeMoreLabel="All stores"
                onSeeMore={() => router.push("/discover/stores" as const)}
              />
              <View style={styles.grid}>
                {featuredRetailers.map((retailer) => (
                  <View key={retailer.id} style={styles.gridCell}>
                    <DiscoverRetailerCard
                      retailer={retailer}
                      layout="grid"
                      onPress={(id) => {
                        prefetchRetailerProductImages(id);
                        router.push(`/discover/retailer/${id}` as const);
                      }}
                    />
                  </View>
                ))}
              </View>
            </View>

            <View style={styles.section}>
              <DiscoverSectionHeader
                title="Restaurants"
                seeMoreLabel="See more restaurants"
                onSeeMore={() => router.push("/discover/restaurants" as const)}
              />
              <View style={styles.grid}>
                {featuredChains.map((chain) => (
                  <View key={chain.id} style={styles.gridCell}>
                    <DiscoverChainCard
                      chain={chain}
                      layout="grid"
                      onPress={(id) => {
                        prefetchChainMenuImages(id);
                        router.push(`/discover/chain/${id}` as const);
                      }}
                    />
                  </View>
                ))}
              </View>
            </View>

            <View style={styles.section}>
              <DiscoverSectionHeader title="Products by category" />
              <View style={styles.categoryList}>
                {categories.map((category) => (
                  <DiscoverCategoryTile
                    key={category.id}
                    category={category}
                    onPress={(categoryId) =>
                      router.push(`/discover/category/${categoryId}` as const)
                    }
                  />
                ))}
              </View>
            </View>
        </>
      </DiscoverScreenLayout>
    </>
  );
}

const GAP = rs(12);

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(14),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    paddingHorizontal: rs(14),
    minHeight: rs(48),
    marginBottom: rs(20),
  },
  searchIcon: {
    marginRight: rs(10),
  },
  searchPlaceholder: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rs(15),
    color: "#9CA3AF",
  },
  section: {
    marginBottom: rs(28),
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GAP,
  },
  gridCell: {
    width: "48%",
    flexGrow: 1,
  },
  categoryList: {
    gap: GAP,
  },
});
