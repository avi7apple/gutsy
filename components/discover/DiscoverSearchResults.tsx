import { CachedImage } from "@/components/ui/CachedImage";
import { HomeSectionLabel } from "@/components/home/HomeSectionLabel";
import { Fonts, ScanResultColors } from "@/constants/theme";
import type { DiscoverIngredient } from "@/lib/discover-search";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { capitalizeWords } from "@/lib/utils/text-formatting";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type DiscoverProductHit = {
  barcode: string;
  name: string;
  brand?: string;
  imageUrl?: string;
};

type DiscoverSearchResultsData = {
  ingredients: DiscoverIngredient[];
  products: DiscoverProductHit[];
};

interface DiscoverSearchResultsProps {
  query: string;
  results: DiscoverSearchResultsData | null;
  isLoading: boolean;
  onIngredientPress: (name: string) => void;
  onProductPress: (barcode: string) => void;
}

export function DiscoverSearchResultsPanel({
  query,
  results,
  isLoading,
  onIngredientPress,
  onProductPress,
}: DiscoverSearchResultsProps) {
  if (!query.trim()) return null;

  const ingredients = results?.ingredients ?? [];
  const products = results?.products ?? [];
  const hasResults = ingredients.length > 0 || products.length > 0;

  const handleIngredientPress = (name: string) => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onIngredientPress(name);
  };

  const handleProductPress = (barcode: string) => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onProductPress(barcode);
  };

  return (
    <View style={styles.wrap}>
      {isLoading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color="#325C3A" />
          <Text style={styles.loadingText}>Searching…</Text>
        </View>
      ) : null}

      {!isLoading && !hasResults ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No results for &quot;{query}&quot;</Text>
          <Text style={styles.emptyBody}>
            Try an ingredient name like &quot;red 40&quot; or a product like &quot;cheerios&quot;.
          </Text>
        </View>
      ) : null}

      {!isLoading && ingredients.length > 0 ? (
        <View style={styles.section}>
          <HomeSectionLabel title="Ingredients" />
          {ingredients.map((item) => (
            <TouchableOpacity
              key={item.name}
              style={styles.row}
              onPress={() => handleIngredientPress(item.name)}
              activeOpacity={0.85}
            >
              <View style={styles.rowIcon}>
                <Ionicons name="flask-outline" size={rp(18)} color="#325C3A" />
              </View>
              <View style={styles.rowContent}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.rowSubtitle} numberOfLines={1}>
                  {item.riskLabel}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={rp(18)} color={ScanResultColors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {!isLoading && products.length > 0 ? (
        <View style={styles.section}>
          <HomeSectionLabel title="Products" />
          {products.map((item) => (
            <TouchableOpacity
              key={item.barcode}
              style={styles.row}
              onPress={() => handleProductPress(item.barcode)}
              activeOpacity={0.85}
            >
              {item.imageUrl ? (
                <CachedImage
                  source={{ uri: item.imageUrl }}
                  style={styles.productImage}
                  contentFit="cover"
                  recyclingKey={item.barcode}
                  priority="low"
                />
              ) : (
                <View style={styles.productPlaceholder}>
                  <Ionicons name="barcode-outline" size={rp(18)} color="#9CA3AF" />
                </View>
              )}
              <View style={styles.rowContent}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {capitalizeWords(item.name)}
                </Text>
                {item.brand ? (
                  <Text style={styles.rowSubtitle} numberOfLines={1}>
                    {item.brand}
                  </Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={rp(18)} color={ScanResultColors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: rs(24),
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    paddingVertical: rs(16),
  },
  loadingText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: ScanResultColors.textSecondary,
  },
  empty: {
    paddingVertical: rs(24),
    paddingHorizontal: rs(8),
  },
  emptyTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(16),
    color: "#1A1A1A",
    marginBottom: rs(6),
  },
  emptyBody: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(20),
  },
  section: {
    marginBottom: rs(20),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(14),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rs(12),
    marginBottom: rs(8),
    minHeight: rs(56),
    gap: rs(12),
  },
  rowIcon: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(10),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
  },
  productImage: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(10),
    backgroundColor: "#EAF3DE",
  },
  productPlaceholder: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(10),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
  },
  rowContent: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontFamily: Fonts.productName,
    fontSize: rf(15),
    color: "#1A1A1A",
  },
  rowSubtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textSecondary,
    marginTop: rs(2),
  },
});
