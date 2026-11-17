import { CachedImage } from "@/components/ui/CachedImage";
import { Fonts, ScanResultColors } from "@/constants/theme";
import type { DiscoverChainGuide } from "@/lib/discover-content";
import type { DiscoverProductPreview } from "@/lib/discover-product-preview";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { capitalizeWords } from "@/lib/utils/text-formatting";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SCREEN_BG = "#FAF8F3";

function GuideChip({
  label,
  detail,
  variant,
}: {
  label: string;
  detail: string;
  variant: "good" | "limit";
}) {
  const isGood = variant === "good";
  return (
    <View style={[styles.chip, isGood ? styles.chipGood : styles.chipLimit]}>
      <Text style={[styles.chipLabel, isGood ? styles.chipLabelGood : styles.chipLabelLimit]}>
        {label}
      </Text>
      <Text style={styles.chipDetail}>{detail}</Text>
    </View>
  );
}

interface DiscoverChainDetailScreenProps {
  guide: DiscoverChainGuide;
  products: DiscoverProductPreview[];
  isLoading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  onBack: () => void;
  onProductPress: (barcode: string) => void;
}

export function DiscoverChainDetailScreen({
  guide,
  products,
  isLoading,
  isRefreshing,
  onRefresh,
  onBack,
  onProductPress,
}: DiscoverChainDetailScreenProps) {
  const insets = useSafeAreaInsets();

  const handlePress = (product: DiscoverProductPreview) => {
    if (product.lookupFailed) return;
    onProductPress(product.barcode);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.backButton}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" size={rp(24)} color="#325C3A" />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>{guide.name}</Text>
          <Text style={styles.subtitle}>{guide.subtitle}</Text>
        </View>
      </View>

      {isLoading && products.length === 0 ? (
        <View style={styles.loading}>
          <ActivityIndicator color="#325C3A" size="large" />
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + rs(24) },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor="#325C3A"
            />
          }
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.sectionLabel}>Order this</Text>
          {guide.orderThis.map((item) => (
            <GuideChip key={item.label} label={item.label} detail={item.detail} variant="good" />
          ))}

          <Text style={[styles.sectionLabel, styles.sectionSpaced]}>Limit or skip</Text>
          {guide.limitOrSkip.map((item) => (
            <GuideChip key={item.label} label={item.label} detail={item.detail} variant="limit" />
          ))}

          <Text style={[styles.sectionLabel, styles.sectionSpaced]}>Packaged products</Text>
          <Text style={styles.productsHint}>
            Retail items from this brand you can scan — not the full in-store menu.
          </Text>

          {products.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyBody}>
                No packaged products found right now. Pull to refresh or scan a barcode directly.
              </Text>
            </View>
          ) : (
            products.map((product) => (
              <TouchableOpacity
                key={product.barcode}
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
            ))
          )}

          <Text style={styles.disclaimer}>
            General guidance only — ingredients and recipes can vary by location.
          </Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: rs(16),
    paddingBottom: rs(12),
    gap: rs(8),
  },
  backButton: {
    width: rs(44),
    height: rs(44),
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(22),
    color: "#1A1A1A",
    letterSpacing: rp(-0.3),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#6B7280",
    marginTop: rs(2),
    lineHeight: rf(18),
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: rs(12),
  },
  loadingText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: ScanResultColors.textSecondary,
  },
  content: {
    paddingHorizontal: rs(24),
    paddingTop: rs(8),
  },
  sectionLabel: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(11),
    letterSpacing: rp(0.6),
    textTransform: "uppercase",
    color: ScanResultColors.textMuted,
    marginBottom: rs(12),
  },
  sectionSpaced: {
    marginTop: rs(24),
  },
  productsHint: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(17),
    marginTop: rs(-6),
    marginBottom: rs(12),
  },
  chip: {
    borderRadius: rs(14),
    borderWidth: 1,
    padding: rs(14),
    marginBottom: rs(10),
  },
  chipGood: {
    backgroundColor: "#F0F7EA",
    borderColor: "#C5DEB8",
  },
  chipLimit: {
    backgroundColor: "#FFF8ED",
    borderColor: "#F0D9B5",
  },
  chipLabel: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    marginBottom: rs(6),
  },
  chipLabelGood: {
    color: "#325C3A",
  },
  chipLabelLimit: {
    color: "#B45309",
  },
  chipDetail: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#4B5563",
    lineHeight: rf(19),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rs(12),
    marginBottom: rs(10),
    minHeight: rs(64),
    gap: rs(12),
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
  empty: {
    paddingVertical: rs(16),
  },
  emptyBody: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(20),
  },
  disclaimer: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textMuted,
    lineHeight: rf(17),
    marginTop: rs(20),
    textAlign: "center",
  },
});
