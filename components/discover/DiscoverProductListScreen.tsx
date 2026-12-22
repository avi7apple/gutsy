import { PreloadProduct } from "@/components/preload/PreloadProduct";
import { CachedImage } from "@/components/ui/CachedImage";
import { DiscoverGutsyScoreBadge } from "@/components/discover/DiscoverGutsyScoreBadge";
import { DiscoverProductThumbnail } from "@/components/discover/DiscoverProductThumbnail";
import { DiscoverProductRowsSkeleton, FadeIn } from "@/components/SkeletonCard";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { DISCOVER_CATEGORY_MAX_PRODUCTS, DISCOVER_CATEGORY_PAGE_SIZE } from "@/lib/discover-category-products";
import type { DiscoverProductPreview } from "@/lib/discover-product-preview";
import { useCanonicalScores } from "@/lib/hooks/use-canonical-scores";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { capitalizeWords } from "@/lib/utils/text-formatting";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback, useMemo, useRef } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SCREEN_BG = "#FAF8F3";
const END_REACHED_COOLDOWN_MS = 400;

interface DiscoverProductListScreenProps {
  title: string;
  subtitle?: string;
  products: DiscoverProductPreview[];
  isLoading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  onBack: () => void;
  onProductPress: (barcode: string) => void;
  showGutScores?: boolean;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  rateLimited?: boolean;
}

export function DiscoverProductListScreen({
  title,
  subtitle,
  products,
  isLoading,
  isRefreshing,
  onRefresh,
  onBack,
  onProductPress,
  showGutScores = false,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  rateLimited = false,
}: DiscoverProductListScreenProps) {
  const insets = useSafeAreaInsets();
  // Badges show the score from the canonical product record — the one the scan
  // result page uses — not the bundled/preview estimate.
  const barcodes = useMemo(() => products.map((p) => p.barcode), [products]);
  const canonicalScores = useCanonicalScores(showGutScores ? barcodes : []);
  const hasScrolledRef = useRef(false);
  const endReachedAtRef = useRef(0);

  const handlePress = (product: DiscoverProductPreview) => {
    if (product.lookupFailed) return;
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onProductPress(product.barcode);
  };

  const handleEndReached = useCallback(() => {
    if (!hasMore || isLoadingMore || !onLoadMore) return;
    if (products.length < DISCOVER_CATEGORY_PAGE_SIZE && !hasScrolledRef.current) return;
    const now = Date.now();
    if (now - endReachedAtRef.current < END_REACHED_COOLDOWN_MS) return;
    endReachedAtRef.current = now;
    onLoadMore();
  }, [hasMore, isLoadingMore, onLoadMore, products.length]);

  const visibleProducts = useMemo(() => {
    return products.filter(
      (product): product is DiscoverProductPreview =>
        Boolean(
          product &&
            typeof product.lookupFailed === "boolean" &&
            product.name.trim().toLowerCase() !== "tap to scan",
        ),
    );
  }, [products]);

  const listHeader = (
    <View style={styles.listHeader}>
      {showGutScores && products.length > 0 ? (
        <Text style={styles.listMeta}>
          Popular US brands · sorted by fame, then Gutsy score
        </Text>
      ) : null}
      {rateLimited ? (
        <View style={styles.rateLimitBanner}>
          <Ionicons name="time-outline" size={rp(16)} color="#92400E" />
          <Text style={styles.rateLimitText}>
            Product search is temporarily limited. Pull to refresh in a moment.
          </Text>
        </View>
      ) : null}
    </View>
  );

  const listFooter = (
    <View style={styles.listFooter}>
      {isLoadingMore ? (
        <View style={styles.footerLoading}>
          <ActivityIndicator color="#325C3A" size="small" />
          <Text style={styles.footerLoadingText}>Loading more products…</Text>
        </View>
      ) : null}
      {!hasMore && products.length >= DISCOVER_CATEGORY_MAX_PRODUCTS ? (
        <Text style={styles.footerNote}>Showing top {DISCOVER_CATEGORY_MAX_PRODUCTS} in this category</Text>
      ) : null}
    </View>
  );

  const renderItem = ({ item: product }: { item: DiscoverProductPreview }) => (
    <TouchableOpacity
      style={[styles.row, product.lookupFailed && styles.rowDisabled]}
      onPress={() => handlePress(product)}
      activeOpacity={product.lookupFailed ? 1 : 0.85}
      disabled={product.lookupFailed}
    >
      {product.lookupFailed ? null : (
        <PreloadProduct barcode={product.barcode} curatedName={product.name} curatedBrand={product.brand} />
      )}
      <DiscoverProductThumbnail
        barcode={product.barcode}
        name={product.name}
        brand={product.brand}
        imageUrl={product.imageUrl}
        style={styles.image}
        recyclingKey={product.barcode}
      />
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
      {showGutScores && canonicalScores[product.barcode] ? (
        <DiscoverGutsyScoreBadge score={Math.round(canonicalScores[product.barcode].gut_score ?? 0)} />
      ) : (
        <Ionicons name="chevron-forward" size={rp(20)} color={ScanResultColors.textMuted} />
      )}
    </TouchableOpacity>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + rs(8) }]}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.backButton}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" size={rp(24)} color="#325C3A" />
        </Pressable>
      </View>

      <View style={styles.titleBlock}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>

      {isLoading ? (
        <View style={styles.loading}>
          <DiscoverProductRowsSkeleton rows={8} />
        </View>
      ) : (
        <FadeIn visible={true} style={{ flex: 1 }}>
        <FlatList
          data={visibleProducts}
          keyExtractor={(item) => item.barcode}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.list,
            products.length === 0 ? styles.listEmpty : null,
            { paddingBottom: insets.bottom + rs(32) },
          ]}
          ListHeaderComponent={listHeader}
          ListFooterComponent={listFooter}
          ListEmptyComponent={
            !isLoading && !isRefreshing && !isLoadingMore ? (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>No products found</Text>
                <Text style={styles.emptyBody}>
                  Try another category or scan a barcode directly.
                </Text>
              </View>
            ) : null
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor="#325C3A"
            />
          }
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.4}
          onScrollBeginDrag={() => {
            hasScrolledRef.current = true;
          }}
          onMomentumScrollBegin={() => {
            hasScrolledRef.current = true;
          }}
          removeClippedSubviews={true}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={10}
        />
        </FadeIn>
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
    paddingHorizontal: rs(12),
    paddingBottom: rs(4),
  },
  backButton: {
    width: rs(44),
    height: rs(44),
    alignItems: "center",
    justifyContent: "center",
  },
  titleBlock: {
    paddingHorizontal: rs(24),
    paddingBottom: rs(20),
    gap: rs(6),
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(26),
    color: "#1A1A1A",
    letterSpacing: rp(-0.4),
    lineHeight: rf(32),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: "#6B7280",
    lineHeight: rf(20),
  },
  loading: {
    flex: 1,
    paddingHorizontal: rs(24),
    paddingTop: rs(4),
  },
  list: {
    paddingHorizontal: rs(24),
    paddingTop: rs(4),
  },
  listEmpty: {
    flexGrow: 1,
  },
  listHeader: {
    gap: rs(10),
    marginBottom: rs(16),
    paddingTop: rs(4),
  },
  listMeta: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textMuted,
    lineHeight: rf(18),
  },
  rateLimitBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    backgroundColor: "#FEF3C7",
    borderRadius: rs(10),
    paddingHorizontal: rs(12),
    paddingVertical: rs(10),
  },
  rateLimitText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: "#92400E",
    lineHeight: rf(17),
  },
  listFooter: {
    paddingTop: rs(8),
    paddingBottom: rs(8),
    gap: rs(8),
  },
  footerLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(8),
    paddingVertical: rs(12),
  },
  footerLoadingText: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textSecondary,
  },
  footerNote: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textMuted,
    textAlign: "center",
    paddingVertical: rs(8),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rs(14),
    marginBottom: rs(12),
    minHeight: rs(72),
    gap: rs(14),
  },
  rowDisabled: {
    opacity: 0.55,
  },
  image: {
    width: rs(52),
    height: rs(52),
    borderRadius: rs(12),
    backgroundColor: "#EAF3DE",
  },
  imagePlaceholder: {
    width: rs(52),
    height: rs(52),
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
    marginTop: rs(4),
  },
  empty: {
    paddingVertical: rs(40),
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
});
