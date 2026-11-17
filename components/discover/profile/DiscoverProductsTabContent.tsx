import { CachedImage } from "@/components/ui/CachedImage";
import { DiscoverGutsyScoreBadge } from "@/components/discover/DiscoverGutsyScoreBadge";
import { Fonts, ScanResultColors } from "@/constants/theme";
import type { DiscoverProductPreview } from "@/lib/discover-product-preview";
import { useCanonicalScores } from "@/lib/hooks/use-canonical-scores";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { capitalizeWords } from "@/lib/utils/text-formatting";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface DiscoverProductsTabContentProps {
  products: DiscoverProductPreview[];
  hint?: string;
  emptyMessage?: string;
  showGutScores?: boolean;
  onProductPress: (barcode: string) => void;
}

export function DiscoverProductsTabContent({
  products,
  hint,
  emptyMessage = "No products found right now. Pull to refresh or scan a barcode directly.",
  showGutScores = false,
  onProductPress,
}: DiscoverProductsTabContentProps) {
  const handlePress = (product: DiscoverProductPreview) => {
    if (product.lookupFailed) return;
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onProductPress(product.barcode);
  };

  const validProducts = products.filter(
    (product): product is DiscoverProductPreview =>
      Boolean(product && typeof product.lookupFailed === "boolean"),
  );
  // Same canonical record the scan result page scores.
  const canonicalScores = useCanonicalScores(
    showGutScores ? validProducts.map((p) => p.barcode) : [],
  );

  return (
    <View style={styles.wrap}>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}

      {validProducts.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="barcode-outline" size={rp(24)} color={ScanResultColors.textMuted} />
          <Text style={styles.emptyTitle}>No products yet</Text>
          <Text style={styles.emptyBody}>{emptyMessage}</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {validProducts.map((product, index) => (
            <View key={product.barcode}>
              <TouchableOpacity
                style={[styles.row, product.lookupFailed && styles.rowDisabled]}
                onPress={() => handlePress(product)}
                activeOpacity={product.lookupFailed ? 1 : 0.88}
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
                    <Ionicons name="nutrition-outline" size={rp(20)} color="#C4C4C4" />
                  </View>
                )}
                <View style={styles.content}>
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
                {showGutScores && canonicalScores[product.barcode] ? (
                  <DiscoverGutsyScoreBadge
                    score={Math.round(canonicalScores[product.barcode].gut_score ?? 0)}
                    size="sm"
                  />
                ) : (
                  <Ionicons name="chevron-forward" size={rp(16)} color="#C4C4C4" />
                )}
              </TouchableOpacity>
              {index < validProducts.length - 1 ? <View style={styles.divider} /> : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingTop: rs(4),
  },
  hint: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textMuted,
    lineHeight: rf(18),
    marginBottom: rs(12),
  },
  list: {
    backgroundColor: "#FFFFFF",
    borderRadius: rs(12),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E8E4DD",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: rs(14),
    paddingVertical: rs(12),
    gap: rs(12),
    minHeight: rs(68),
    backgroundColor: "#FFFFFF",
  },
  rowDisabled: {
    opacity: 0.5,
  },
  image: {
    width: rs(52),
    height: rs(52),
    borderRadius: rs(10),
    backgroundColor: "#F4F4F2",
  },
  imagePlaceholder: {
    width: rs(52),
    height: rs(52),
    borderRadius: rs(10),
    backgroundColor: "#F4F4F2",
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: Fonts.productName,
    fontSize: rf(15),
    color: "#1A1A1A",
    lineHeight: rf(20),
  },
  brand: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textMuted,
    marginTop: rs(2),
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#ECEAE4",
    marginLeft: rs(78),
  },
  empty: {
    paddingVertical: rs(40),
    alignItems: "center",
    gap: rs(8),
  },
  emptyTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: "#1A1A1A",
  },
  emptyBody: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textMuted,
    lineHeight: rf(18),
    textAlign: "center",
    paddingHorizontal: rs(24),
  },
});
