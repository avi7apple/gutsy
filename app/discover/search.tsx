import { DiscoverSearchProductCard } from "@/components/discover/DiscoverSearchProductCard";
import {
  DiscoverSearchScoreFilter,
  type ScoreFilter,
} from "@/components/discover/DiscoverSearchScoreFilter";
import { DiscoverSectionHeader } from "@/components/discover/DiscoverSectionHeader";
import { Shimmer, ShimmerCircle } from "@/components/SkeletonCard";
import { Colors, Fonts, Spacing } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { useProductSearchQuery } from "@/lib/hooks/use-product-search-query";
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
  removeRecentSearch,
} from "@/lib/recent-searches-storage";
import { useQuery } from "@tanstack/react-query";
import { DiscoverBrandReportRow } from "@/components/discover/DiscoverBrandReportRow";
import { getCuratedHomeBrandReports } from "@/lib/home-brand-reports";
import { buildRecallDetailRouteParams } from "@/lib/recall-detail-params";
import { usePaidAccess } from "@/lib/hooks/use-paid-access";
import { useBrandReportSearchQuery } from "@/lib/hooks/use-brand-report-search-query";
import type { BrandReport } from "@/lib/product-recalls";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// ─── Trending seeds (static, no API call needed) ──────────────────────
type TrendingSeed = {
  barcode: string;
  name: string;
  brand: string;
  imageUrl?: string;
};

const TRENDING_SEEDS: TrendingSeed[] = [
  {
    barcode: "0894700010137",
    name: "Nonfat Plain Greek Yogurt",
    brand: "Chobani",
    imageUrl: "https://images.openfoodfacts.org/images/products/089/470/001/0137/front_en.838.200.jpg",
  },
  {
    barcode: "0816925022450",
    name: "Original Popcorn",
    brand: "SkinnyPop",
    imageUrl: "https://images.openfoodfacts.org/images/products/081/692/502/2450/front_en.62.200.jpg",
  },
  {
    barcode: "0850027702889",
    name: "Classic Root Beer",
    brand: "Olipop",
    imageUrl: "https://images.openfoodfacts.org/images/products/085/002/770/2889/front_en.90.200.jpg",
  },
  {
    barcode: "0869066000368",
    name: "Almond Flour Tortillas",
    brand: "Siete",
    imageUrl: "https://images.openfoodfacts.org/images/products/086/906/600/0368/front_en.109.200.jpg",
  },
  {
    barcode: "0898248001435",
    name: "Simple Ingredient Skyr Raspberry",
    brand: "Siggi's",
    imageUrl: "https://images.openfoodfacts.org/images/products/089/824/800/1435/front_en.18.200.jpg",
  },
  {
    barcode: "016000169685",
    name: "Honey Nut Cheerios",
    brand: "General Mills",
    imageUrl: "https://images.openfoodfacts.org/images/products/001/600/016/9685/front_en.78.200.jpg",
  },
  {
    barcode: "0028400517799",
    name: "Nacho Cheese Tortilla Chips",
    brand: "Doritos",
    imageUrl: "https://images.openfoodfacts.org/images/products/002/840/051/7799/front_en.43.200.jpg",
  },
  {
    barcode: "0810063710309",
    name: "Doc Pop",
    brand: "Poppi",
    imageUrl: "https://images.openfoodfacts.org/images/products/081/006/371/0309/front_en.103.200.jpg",
  },
];

const DEBOUNCE_MS = 350;

// ─── Skeleton row ──────────────────────────────────────────────────────
function SearchSkeletonRow() {
  return (
    <View style={skeletonStyles.row}>
      <Shimmer width={rs(56)} height={rs(56)} borderRadius={rs(12)} />
      <View style={skeletonStyles.lines}>
        <Shimmer width="75%" height={rs(15)} borderRadius={rs(6)} />
        <Shimmer width="50%" height={rs(13)} borderRadius={rs(5)} />
      </View>
      <ShimmerCircle size={rs(40)} />
    </View>
  );
}

const skeletonStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rs(12),
  },
  lines: {
    flex: 1,
    gap: rs(6),
  },
});

// ─── Main screen ───────────────────────────────────────────────────────
export default function DiscoverProductSearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInput>(null);

  const [inputValue, setInputValue] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [scoreFilter, setScoreFilter] = useState<ScoreFilter>("all");
  const [searchMode, setSearchMode] = useState<"products" | "brandReports">("products");

  const trimmed = debouncedQuery.trim();
  const { results, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, isBarcode, error, refetch } =
    useProductSearchQuery(trimmed);

  // Auto-focus on mount
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, []);

  // Load recent searches
  useEffect(() => {
    void getRecentSearches().then(setRecentSearches);
  }, []);

  // Debounce input → query
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedQuery(inputValue);
      setScoreFilter("all");
      if (!inputValue.trim()) setSearchMode("products");
    }, DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [inputValue]);

  const handleSubmit = useCallback(() => {
    const t = inputValue.trim();
    if (!t) return;
    void addRecentSearch(t).then(() => getRecentSearches().then(setRecentSearches));
  }, [inputValue]);

  const handleRecentPress = useCallback((term: string) => {
    setInputValue(term);
    setDebouncedQuery(term);
  }, []);

  const handleRemoveRecent = useCallback((term: string) => {
    void removeRecentSearch(term).then(() => getRecentSearches().then(setRecentSearches));
  }, []);

  const handleClearAll = useCallback(() => {
    void clearRecentSearches().then(() => setRecentSearches([]));
  }, []);

  const handleProductPress = useCallback(
    (barcode: string) => {
      void addRecentSearch(inputValue.trim()).then(() =>
        getRecentSearches().then(setRecentSearches),
      );
      router.push({ pathname: "/scan-result", params: { barcode, viewOnly: "1" } });
    },
    [router, inputValue],
  );

  // Score filter counts and filtered results
  const filterCounts = useMemo<Record<ScoreFilter, number>>(() => {
    const green = results.filter((r) => (r.scores.gut_score ?? 0) >= 70).length;
    const yellow = results.filter(
      (r) => (r.scores.gut_score ?? 0) >= 50 && (r.scores.gut_score ?? 0) < 70,
    ).length;
    const red = results.filter((r) => (r.scores.gut_score ?? 0) < 50).length;
    return { all: results.length, green, yellow, red };
  }, [results]);

  const filteredResults = useMemo(() => {
    if (scoreFilter === "all") return results;
    if (scoreFilter === "green") return results.filter((r) => (r.scores.gut_score ?? 0) >= 70);
    if (scoreFilter === "yellow")
      return results.filter(
        (r) => (r.scores.gut_score ?? 0) >= 50 && (r.scores.gut_score ?? 0) < 70,
      );
    return results.filter((r) => (r.scores.gut_score ?? 0) < 50);
  }, [results, scoreFilter]);

  // Brand reports — local teaser data (for pre-query state) + live FDA search.
  const { hasPaidAccess } = usePaidAccess();
  const allBrandReports = useMemo(() => getCuratedHomeBrandReports(), []);
  const teaserReports = useMemo(
    () =>
      allBrandReports
        .filter(
          (r) =>
            r.classification.toLowerCase().includes("class i") &&
            !r.classification.toLowerCase().includes("class ii"),
        )
        .slice(0, 3),
    [allBrandReports],
  );

  const {
    results: brandReportResults,
    isLoading: brandReportsLoading,
  } = useBrandReportSearchQuery(trimmed);

  const handleBrandReportPress = useCallback(
    (report: BrandReport) => {
      if (!hasPaidAccess) {
        router.push("/paywall");
        return;
      }
      router.push({
        pathname: "/recall-detail",
        params: buildRecallDetailRouteParams(report),
      });
    },
    [router, hasPaidAccess],
  );

  const showPreQuery = trimmed.length === 0;

  // Products mode
  const showProductLoading = searchMode === "products" && isLoading && results.length === 0 && trimmed.length >= 2;
  const showProductResults = searchMode === "products" && results.length > 0;
  const showProductEmpty = searchMode === "products" && !isLoading && results.length === 0 && trimmed.length >= 2 && !error;

  // Brand Reports mode
  const showBrandLoading = searchMode === "brandReports" && brandReportsLoading;
  const showBrandResults = searchMode === "brandReports" && brandReportResults.length > 0;
  const showBrandEmpty = searchMode === "brandReports" && !brandReportsLoading && brandReportResults.length === 0 && trimmed.length >= 2;

  return (
    <>
      <StatusBar style="dark" />

      {/* Header */}
      <View
        style={[
          styles.header,
          { paddingTop: insets.top + rs(8) },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.backBtn}
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={rs(24)} color="#1A1A1A" />
        </Pressable>

        <View style={styles.inputWrap}>
          <Ionicons name="search-outline" size={rs(18)} color="#6B7280" style={styles.searchIcon} />
          <TextInput
            ref={inputRef}
            style={styles.input}
            value={inputValue}
            onChangeText={setInputValue}
            onSubmitEditing={handleSubmit}
            placeholder="Search products, brands & safety reports"
            placeholderTextColor="#9CA3AF"
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="never"
          />
          {inputValue.length > 0 ? (
            <Pressable
              onPress={() => {
                setInputValue("");
                setDebouncedQuery("");
                setSearchMode("products");
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Clear"
            >
              <Ionicons name="close-circle" size={rs(18)} color="#9CA3AF" />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => router.back()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.cancelBtn}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>

      {/* Mode toggle + score filter — visible when a query is active */}
      {trimmed.length >= 2 ? (
        <>
          <View style={styles.modeToggle}>
            <Pressable
              style={[styles.modePill, searchMode === "products" && styles.modePillActive]}
              onPress={() => setSearchMode("products")}
            >
              <Text style={[styles.modePillText, searchMode === "products" && styles.modePillTextActive]}>
                Products
              </Text>
            </Pressable>
            <Pressable
              style={[styles.modePill, searchMode === "brandReports" && styles.modePillActive]}
              onPress={() => setSearchMode("brandReports")}
            >
              <Ionicons
                name="shield-checkmark"
                size={rs(13)}
                color={searchMode === "brandReports" ? "#FFFFFF" : "#6B7280"}
              />
              <Text style={[styles.modePillText, searchMode === "brandReports" && styles.modePillTextActive]}>
                Brand Reports
              </Text>
            </Pressable>
          </View>
          {searchMode === "products" ? (
            <DiscoverSearchScoreFilter
              active={scoreFilter}
              onChange={setScoreFilter}
              counts={filterCounts}
            />
          ) : null}
        </>
      ) : null}

      {/* Body */}

      {/* Pre-query: recent searches + trending */}
      {showPreQuery ? (
        <ScrollView
          style={styles.body}
          contentContainerStyle={[styles.bodyContent, { paddingBottom: insets.bottom + rs(32) }]}
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {recentSearches.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionRow}>
                <Text style={styles.sectionTitle}>Recent</Text>
                <Pressable onPress={handleClearAll} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}>
                  <Text style={styles.clearAll}>Clear all</Text>
                </Pressable>
              </View>
              {recentSearches.map((term) => (
                <Pressable
                  key={term}
                  style={styles.recentRow}
                  onPress={() => handleRecentPress(term)}
                >
                  <Ionicons name="time-outline" size={rs(16)} color={Colors.textMuted} />
                  <Text style={styles.recentTerm} numberOfLines={1}>
                    {term}
                  </Text>
                  <Pressable
                    onPress={() => handleRemoveRecent(term)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close" size={rs(15)} color={Colors.textMuted} />
                  </Pressable>
                </Pressable>
              ))}
            </View>
          ) : null}

          {teaserReports.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionRow}>
                <View style={styles.brandSafetyHeaderRow}>
                  <Ionicons name="shield-checkmark" size={rs(16)} color="#B91C1C" />
                  <Text style={styles.sectionTitle}>Brand Safety</Text>
                </View>
                <View style={styles.proPill}>
                  <Text style={styles.proPillText}>Pro</Text>
                </View>
              </View>
              <View style={styles.brandReportsList}>
                {teaserReports.map((report) => (
                  <DiscoverBrandReportRow
                    key={report.id}
                    report={report}
                    locked={!hasPaidAccess}
                    onPress={() => handleBrandReportPress(report)}
                  />
                ))}
              </View>
              <Text style={styles.brandSafetyHint}>
                Search a brand name or concern to see related reports
              </Text>
            </View>
          ) : null}

          <View style={styles.section}>
            <DiscoverSectionHeader title="Trending" />
            <FlatList
              horizontal
              data={TRENDING_SEEDS}
              keyExtractor={(item) => item.barcode}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.trendingList}
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              windowSize={5}
              renderItem={({ item }) => (
                <View style={styles.trendingCard}>
                  <DiscoverSearchProductCard
                    product={{
                      barcode: item.barcode,
                      name: item.name,
                      brand: item.brand,
                      imageUrl: item.imageUrl,
                      nutrition: {},
                      source: "openfoodfacts",
                    }}
                    onPress={() => handleProductPress(item.barcode)}
                  />
                </View>
              )}
            />
          </View>
        </ScrollView>
      ) : null}

      {/* Products — loading skeleton */}
      {showProductLoading ? (
        <ScrollView
          style={styles.body}
          contentContainerStyle={[styles.bodyContent, { paddingBottom: insets.bottom + rs(32) }]}
          scrollEnabled={false}
        >
          {Array.from({ length: 6 }).map((_, i) => (
            <SearchSkeletonRow key={i} />
          ))}
        </ScrollView>
      ) : null}

      {/* Products — results */}
      {showProductResults ? (
        <FlatList
          style={styles.body}
          contentContainerStyle={[styles.bodyContent, { paddingBottom: insets.bottom + rs(32) }]}
          data={filteredResults}
          keyExtractor={(item) => item.barcode}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          removeClippedSubviews={true}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={10}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={
            <View style={styles.resultsHeader}>
              {isBarcode ? (
                <View style={styles.exactMatchPill}>
                  <Ionicons name="barcode-outline" size={rs(13)} color={Colors.primary} />
                  <Text style={styles.exactMatchText}>Exact match</Text>
                </View>
              ) : null}
              <Text style={styles.resultCount}>
                {filterCounts.all === 1 ? "1 product" : `${filterCounts.all} products`}
                {scoreFilter !== "all" ? ` · ${filteredResults.length} shown` : ""}
              </Text>
            </View>
          }
          renderItem={({ item, index }) => (
            <DiscoverSearchProductCard
              product={item}
              scores={item.scores}
              onPress={() => handleProductPress(item.barcode)}
              index={index}
            />
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListFooterComponent={
            isFetchingNextPage ? (
              <ActivityIndicator size="small" color={Colors.primary} style={styles.footerSpinner} />
            ) : null
          }
          ListEmptyComponent={
            scoreFilter !== "all" ? (
              <View style={styles.emptyFilter}>
                <Text style={styles.emptyFilterText}>
                  No {scoreFilter === "green" ? "green" : scoreFilter === "yellow" ? "fair" : "poor"}{" "}
                  products in these results
                </Text>
              </View>
            ) : null
          }
        />
      ) : null}

      {/* Products — empty state */}
      {showProductEmpty ? (
        <View style={[styles.emptyState, { paddingBottom: insets.bottom + rs(32) }]}>
          <Ionicons name="search-outline" size={rs(48)} color={Colors.textMuted} />
          <Text style={styles.emptyTitle}>No products found</Text>
          <Text style={styles.emptySubtitle}>
            Try a different search or scan the barcode directly
          </Text>
          <Pressable style={styles.scanBtn} onPress={() => router.replace("/(tabs)/scan")}>
            <Ionicons name="barcode-outline" size={rs(18)} color="#FFFFFF" />
            <Text style={styles.scanBtnText}>Scan barcode</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Products — error state */}
      {error && searchMode === "products" && !showProductLoading ? (
        <View style={[styles.emptyState, { paddingBottom: insets.bottom + rs(32) }]}>
          <Ionicons name="warning-outline" size={rs(48)} color={Colors.warning} />
          <Text style={styles.emptyTitle}>Something went wrong</Text>
          <Text style={styles.emptySubtitle}>Check your connection and try again</Text>
          <Pressable style={styles.scanBtn} onPress={refetch}>
            <Text style={styles.scanBtnText}>Try again</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Brand Reports — loading skeleton */}
      {showBrandLoading ? (
        <ScrollView
          style={styles.body}
          contentContainerStyle={[styles.bodyContent, { paddingBottom: insets.bottom + rs(32) }]}
          scrollEnabled={false}
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <SearchSkeletonRow key={i} />
          ))}
        </ScrollView>
      ) : null}

      {/* Brand Reports — results */}
      {showBrandResults ? (
        <FlatList
          style={styles.body}
          contentContainerStyle={[styles.bodyContent, { paddingBottom: insets.bottom + rs(32) }]}
          data={brandReportResults}
          keyExtractor={(item) => item.id + item.recallNumber}
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          removeClippedSubviews={true}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={10}
          ListHeaderComponent={
            <Text style={styles.resultCount}>
              {brandReportResults.length === 1 ? "1 recall" : `${brandReportResults.length} recalls`}
            </Text>
          }
          renderItem={({ item }) => (
            <DiscoverBrandReportRow
              report={item}
              locked={!hasPaidAccess}
              onPress={() => handleBrandReportPress(item)}
            />
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      ) : null}

      {/* Brand Reports — empty state */}
      {showBrandEmpty ? (
        <View style={[styles.emptyState, { paddingBottom: insets.bottom + rs(32) }]}>
          <Ionicons name="shield-outline" size={rs(48)} color={Colors.textMuted} />
          <Text style={styles.emptyTitle}>No active recalls found</Text>
          <Text style={styles.emptySubtitle}>
            No ongoing FDA food recalls match &ldquo;{trimmed}&rdquo;
          </Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FAF8F3",
    paddingHorizontal: rs(12),
    paddingBottom: rs(12),
    borderBottomWidth: 1,
    borderBottomColor: "#ECE7DD",
    gap: rs(8),
  },
  backBtn: {
    padding: rs(4),
  },
  inputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(12),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    paddingHorizontal: rs(12),
    minHeight: rs(44),
    gap: rs(8),
  },
  searchIcon: {
    flexShrink: 0,
  },
  input: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: "#1A1A1A",
    paddingVertical: rs(8),
  },
  cancelBtn: {
    paddingHorizontal: rs(4),
    paddingVertical: rs(4),
  },
  cancelText: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: Colors.primary,
  },
  body: {
    flex: 1,
    backgroundColor: "#FAF8F3",
  },
  bodyContent: {
    padding: rs(16),
    gap: rs(8),
  },
  section: {
    marginBottom: rs(24),
  },
  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: rs(12),
  },
  sectionTitle: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(16),
    color: "#1A1A1A",
  },
  clearAll: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.primary,
  },
  recentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    paddingVertical: rs(12),
    borderBottomWidth: 1,
    borderBottomColor: "#F0EDE8",
  },
  recentTerm: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: "#1A1A1A",
  },
  trendingList: {
    gap: rs(10),
    paddingRight: rs(4),
  },
  trendingCard: {
    width: rs(240),
  },
  resultsHeader: {
    marginBottom: rs(8),
    gap: rs(6),
  },
  exactMatchPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(5),
    alignSelf: "flex-start",
    backgroundColor: `${Colors.primary}15`,
    paddingHorizontal: rs(10),
    paddingVertical: rs(4),
    borderRadius: rs(20),
  },
  exactMatchText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    color: Colors.primary,
  },
  resultCount: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textMuted,
  },
  separator: {
    height: rs(8),
  },
  footerSpinner: {
    paddingVertical: rs(20),
  },
  emptyFilter: {
    paddingVertical: rs(24),
    alignItems: "center",
  },
  emptyFilterText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textMuted,
    textAlign: "center",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: rs(32),
    gap: rs(12),
    backgroundColor: "#FAF8F3",
  },
  emptyTitle: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(18),
    color: "#1A1A1A",
    textAlign: "center",
  },
  emptySubtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: rf(21),
  },
  scanBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    backgroundColor: Colors.primary,
    paddingHorizontal: rs(24),
    paddingVertical: rs(13),
    borderRadius: rs(14),
    marginTop: rs(8),
  },
  scanBtnText: {
    fontFamily: Fonts.button,
    fontSize: rf(15),
    color: "#FFFFFF",
  },
  brandSafetyHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(6),
  },
  proPill: {
    backgroundColor: "#FEE2E2",
    borderRadius: rs(6),
    paddingHorizontal: rs(8),
    paddingVertical: rs(2),
  },
  proPillText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(11),
    color: "#B91C1C",
    letterSpacing: 0.2,
  },
  brandReportsList: {
    gap: rs(8),
  },
  brandSafetyHint: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: Colors.textMuted,
    textAlign: "center",
    marginTop: rs(10),
  },
  modeToggle: {
    flexDirection: "row",
    backgroundColor: "#EFECE6",
    borderRadius: rs(12),
    padding: rs(3),
    marginHorizontal: rs(16),
    marginTop: rs(8),
    gap: rs(2),
  },
  modePill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: rs(8),
    borderRadius: rs(10),
    gap: rs(5),
  },
  modePillActive: {
    backgroundColor: Colors.primary,
  },
  modePillText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(13),
    color: "#6B7280",
  },
  modePillTextActive: {
    color: "#FFFFFF",
  },
});
