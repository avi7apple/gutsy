import { CachedImage } from "@/components/ui/CachedImage";
import { Fonts, ScanResultColors } from "@/constants/theme";
import type { DiscoverProductPreview } from "@/lib/discover-product-preview";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { capitalizeWords } from "@/lib/utils/text-formatting";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { DiscoverSectionCard } from "./DiscoverSectionCard";

interface DiscoverProductRowsProps {
  products: DiscoverProductPreview[];
  hint?: string;
  emptyMessage?: string;
  onProductPress: (barcode: string) => void;
}

export function DiscoverProductRows({
  products,
  hint,
  emptyMessage = "No products found right now. Pull to refresh or scan a barcode directly.",
  onProductPress,
}: DiscoverProductRowsProps) {
  const handlePress = (product: DiscoverProductPreview) => {
    if (product.lookupFailed) return;
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onProductPress(product.barcode);
  };

  return (
    <DiscoverSectionCard title="Products to scan">
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {products.length === 0 ? (
        <Text style={styles.empty}>{emptyMessage}</Text>
      ) : (
        products
          .filter(
            (product): product is DiscoverProductPreview =>
              Boolean(product && typeof product.lookupFailed === "boolean"),
          )
          .map((product, index) => (
            <View key={product.barcode}>
              <TouchableOpacity
                style={[styles.row, product.lookupFailed && styles.rowDisabled]}
                onPress={() => handlePress(product)}
                activeOpacity={product.lookupFailed ? 1 : 0.85}
                disabled={product.lookupFailed}
              >
                {product.imageUrl ? (
                  <CachedImage
                    source={{ uri: product.imageUrl }}
                    style={styles.image}
                    contentFit="cover"
                    recyclingKey={product.barcode}
                    priority="low"
                  />
                ) : (
                  <View style={styles.imagePlaceholder}>
                    <Ionicons name="barcode-outline" size={rp(20)} color="#9CA3AF" />
                  </View>
                )}
                <View style={styles.rowContent}>
                  <Text style={styles.name} numberOfLines={2}>
                    {product.lookupFailed
                      ? `Product ${product.barcode}`
                      : capitalizeWords(product.name)}
                  </Text>
                  {product.brand ? (
                    <Text style={styles.brand} numberOfLines={1}>
                      {product.brand}
                    </Text>
                  ) : product.lookupFailed ? (
                    <Text style={styles.brand}>Not in product database</Text>
                  ) : null}
                </View>
                <Ionicons name="chevron-forward" size={rp(20)} color={ScanResultColors.textMuted} />
              </TouchableOpacity>
              {index < products.length - 1 ? <View style={styles.divider} /> : null}
            </View>
          ))
      )}
    </DiscoverSectionCard>
  );
}

const styles = StyleSheet.create({
  hint: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(17),
    marginBottom: rs(12),
    marginTop: rs(-4),
  },
  empty: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(20),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    paddingVertical: rs(6),
    minHeight: rs(56),
  },
  rowDisabled: {
    opacity: 0.55,
  },
  image: {
    width: rs(48),
    height: rs(48),
    borderRadius: rs(12),
    backgroundColor: "#EAF3DE",
  },
  imagePlaceholder: {
    width: rs(48),
    height: rs(48),
    borderRadius: rs(12),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
  },
  rowContent: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: Fonts.productName,
    fontSize: rf(15),
    color: "#1A1A1A",
  },
  brand: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textSecondary,
    marginTop: rs(2),
  },
  divider: {
    height: rp(1),
    backgroundColor: "#ECE7DD",
    marginVertical: rs(4),
  },
});
