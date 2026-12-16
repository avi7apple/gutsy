import { prefetchBarcodeScan } from "@/lib/discover-scan-prefetch";
import { DiscoverBrandReportRow } from "@/components/discover/DiscoverBrandReportRow";
import { track } from "@/lib/analytics";
import {
  SEARCH_FILTERS,
  SearchFilterChips,
  SearchMessageCard,
  SearchResultRow,
  SearchResultsSkeleton,
  SectionLabel,
  passesSearchFilter,
  type SearchFilterId,
} from "@/components/discover/v2/SearchParts";
import { ShelfColors } from "@/components/discover/v2/ShelfParts";
import { Shimmer } from "@/components/SkeletonCard";
import { Fonts } from "@/constants/theme";
import { getCuratedHomeBrandReports } from "@/lib/home-brand-reports";
import { useBrandReportSearchQuery } from "@/lib/hooks/use-brand-report-search-query";
import { usePaidAccess } from "@/lib/hooks/use-paid-access";
import { productMatchesQuery, useProductSearchQuery } from "@/lib/hooks/use-product-search-query";
import { primeStoredSearches } from "@/lib/search-cache-storage";
import { useSearchPhotos } from "@/lib/search-thumbs";
import { useRecentScans } from "@/lib/hooks/use-recent-scans-query";
import { loadMyProducts, mergeMyProducts, type MyProduct } from "@/lib/live-search";
import { warmUpConnections, warmUpProductSearch, type ProductInfo } from "@/lib/product-lookup";
import { primeCanonicalFromSharedCache } from "@/lib/canonical-product";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { BrandReport } from "@/lib/product-recalls";
import { buildRecallDetailRouteParams } from "@/lib/recall-detail-params";
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
  removeRecentSearch,
} from "@/lib/recent-searches-storage";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Just enough to skip the letters of a fast burst; each pause in typing searches. */
const DEBOUNCE_MS = 100;
// How many of the top results get their product records read ahead, and how long the
// list must sit still first (a list that changes again is skipped).
const TOP_RESULTS_TO_PRIME = 8;
const PRIME_AFTER_MS = 250;
/** A search counts as "performed" (analytics) once typing has stopped this long. */
const SETTLED_MS = 1_500;
/** Your own matching products at the top. */
const MAX_MY_PRODUCTS = 4;
const BG = "#FAF8F3";

function ReportGap() {
  return <View style={styles.reportGap} />;
}

export default function DiscoverProductSearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInput>(null);

  const [inputValue, setInputValue] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [filters, setFilters] = useState<Set<SearchFilterId>>(() => new Set());
  const [recalls, setRecalls] = useState(false);

  const trimmed = debouncedQuery.trim();
  const filterList = useMemo(() => [...filters], [filters]);
  const {
    results,
    parsed,
    isLoading,
    isUpdating,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    isBarcode,
    didYouMean,
    error,
    refetch,
  } = useProductSearchQuery(trimmed, filterList);

  useEffect(() => {
    // Connect to the search engine now, so the first letter doesn't pay for it.
    warmUpProductSearch();
    // And to the product sources, so opening a result doesn't pay for that either.
    warmUpConnections();
    void primeStoredSearches();
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, []);

  // Products this user scanned or opened: matched on the phone, shown first, no network.
  const [storedMine, setStoredMine] = useState<MyProduct[]>([]);
  useEffect(() => {
    void loadMyProducts().then(setStoredMine);
  }, []);
  const { data: recentScans } = useRecentScans(50);
  const myProducts = useMemo(
    () =>
      mergeMyProducts(
        storedMine,
        (recentScans ?? [])
          .filter((r) => r.barcode && (r.product_name || r.food_name))
          .map((r) => ({
            barcode: r.barcode!,
            name: (r.product_name || r.food_name)!,
            brand: r.brand ?? "",
            imageUrl: r.image_url ?? undefined,
            at: Date.parse(r.created_at) || 0,
          })),
      ),
    [storedMine, recentScans],
  );

  useEffect(() => {
    void getRecentSearches().then(setRecentSearches);
  }, []);

  const typedAt = useRef(0);
  useEffect(() => {
    typedAt.current = Date.now();
    const t = setTimeout(() => setDebouncedQuery(inputValue), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [inputValue]);

  const rememberSearch = useCallback((term: string) => {
    const t = term.trim();
    if (!t) return;
    void addRecentSearch(t).then(() => getRecentSearches().then(setRecentSearches));
  }, []);

  const runSearch = useCallback((term: string) => {
    setInputValue(term);
    setDebouncedQuery(term);
    inputRef.current?.blur();
  }, []);

  const clearQuery = () => {
    setInputValue("");
    setDebouncedQuery("");
    inputRef.current?.focus();
  };

  const toggleFilter = (id: SearchFilterId) => {
    setRecalls(false);
    setFilters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Read through a ref: openProduct is defined before the sorted rows exist.
  const positionOf = useRef<(barcode: string) => number | null>(() => null);
  const openProduct = useCallback(
    (barcode: string, hint?: ProductInfo) => {
      rememberSearch(inputValue);
      track("search_result_opened", { query: inputValue.trim().toLowerCase(), position: positionOf.current(barcode) });
      // Start the lookup, recall check and photo now; with the name in hand the recall
      // check needn't wait for the lookup.
      prefetchBarcodeScan(
        barcode,
        hint?.name ? { name: hint.name, brand: hint.brand, imageUrl: hint.imageUrl } : undefined,
        { via: "search tap" },
      );
      router.push({
        pathname: "/scan-result",
        params: {
          barcode,
          viewOnly: "1",
          // Display only: lets the page name the product if it can't load.
          ...(hint?.name ? { hintName: hint.name } : {}),
          ...(hint?.brand ? { hintBrand: hint.brand } : {}),
          ...(hint?.imageUrl ? { hintImage: hint.imageUrl } : {}),
        },
      });
    },
    [router, inputValue, rememberSearch],
  );

  const hasQuery = trimmed.length >= 2;

  const myMatches = useMemo(() => {
    if (!hasQuery || isBarcode) return [] as MyProduct[];
    return myProducts.filter((p) => productMatchesQuery(p, parsed.terms)).slice(0, MAX_MY_PRODUCTS);
  }, [hasQuery, isBarcode, myProducts, parsed.terms]);

  // Diet words in the query switch on their chips ("granola no added sugar").
  const queryFilterKey = parsed.filters.join(",");
  useEffect(() => {
    if (!queryFilterKey) return;
    setRecalls(false);
    setFilters((prev) => new Set([...prev, ...(queryFilterKey.split(",") as SearchFilterId[])]));
  }, [queryFilterKey]);

  type Row = { barcode: string; product: ProductInfo; mine: boolean };
  const rows = (() => {
    const mineKeys = new Set(myMatches.map((p) => p.barcode));
    // Your own products need a photo too: no half-finished rows anywhere.
    const mine: Row[] = myMatches
      .filter((p) => p.imageUrl)
      .map((p) => ({
        barcode: p.barcode,
        product: { barcode: p.barcode, name: p.name, brand: p.brand, imageUrl: p.imageUrl, nutrition: {}, source: "openfoodfacts" } as ProductInfo,
        mine: true,
      }));
    const found: Row[] = results
      .filter((r) => !mineKeys.has(r.barcode))
      .map((r) => ({ barcode: r.barcode, product: r.product, mine: false }));
    // Diet chips check the ingredient list each hit carries.
    const keep = (r: Row) => r.mine ? filters.size === 0 : [...filters].every((f) => passesSearchFilter(f, r.product));
    return { mine: mine.filter(keep), found: found.filter(keep) };
  })();
  const allRows = [...rows.mine, ...rows.found];

  // Once the list settles, fetch the top results' product records from our shared
  // cache in one query, so the one tapped usually opens straight from memory. No
  // Open Food Facts lookups here: typing must not use up the phone's allowance.
  const topBarcodes = allRows.slice(0, TOP_RESULTS_TO_PRIME).map((r) => r.barcode).join(",");
  useEffect(() => {
    if (!topBarcodes || isLoading || isUpdating) return;
    const t = setTimeout(() => void primeCanonicalFromSharedCache(topBarcodes.split(",")), PRIME_AFTER_MS);
    return () => clearTimeout(t);
  }, [topBarcodes, isLoading, isUpdating]);

  const photoFor = useSearchPhotos(allRows.map((r) => ({ barcode: r.barcode, imageUrl: r.product.imageUrl })));

  // One event per settled search (typing stopped). Searches with no results show which
  // products and words the catalog is missing; first_results_ms is how long the list took.
  const firstResultsMs = useRef<number | null>(null);
  useEffect(() => {
    firstResultsMs.current = null;
  }, [trimmed]);
  useEffect(() => {
    if (firstResultsMs.current === null && !isUpdating && !isLoading && results.length > 0) {
      firstResultsMs.current = Date.now() - typedAt.current;
    }
  }, [results, isUpdating, isLoading]);
  const lastTrackedSearch = useRef<string | null>(null);
  const rowCount = allRows.length;
  useEffect(() => {
    if (!trimmed || isLoading || isUpdating) return;
    const key = `${trimmed.toLowerCase()}|${filterList.slice().sort().join(",")}`;
    if (lastTrackedSearch.current === key) return;
    const t = setTimeout(() => {
      lastTrackedSearch.current = key;
      track("search_performed", {
        query: trimmed.toLowerCase(),
        results: rowCount,
        filters: filterList,
        is_barcode: isBarcode,
        failed: Boolean(error),
        did_you_mean: didYouMean,
        first_results_ms: firstResultsMs.current,
        your_products: myMatches.length,
      });
    }, SETTLED_MS);
    return () => clearTimeout(t);
  }, [trimmed, isLoading, isUpdating, filterList, rowCount, isBarcode, error, didYouMean, myMatches.length]);

  positionOf.current = (barcode: string) => {
    const i = allRows.findIndex((r) => r.barcode === barcode);
    return i < 0 ? null : i + 1;
  };

  // Brand reports (FDA recalls).
  const { hasPaidAccess } = usePaidAccess();
  const teaserReports = useMemo(
    () =>
      getCuratedHomeBrandReports()
        .filter((r) => {
          const c = r.classification.toLowerCase();
          return c.includes("class i") && !c.includes("class ii");
        })
        .slice(0, 3),
    [],
  );
  const { results: brandReportResults, isLoading: brandReportsLoading } = useBrandReportSearchQuery(
    recalls ? trimmed : "",
  );
  const openReport = useCallback(
    (report: BrandReport) => {
      if (!hasPaidAccess) {
        router.push("/paywall");
        return;
      }
      router.push({ pathname: "/recall-detail", params: buildRecallDetailRouteParams(report) });
    },
    [router, hasPaidAccess],
  );

  const bottomPad = { paddingBottom: insets.bottom + rs(32) };

  const renderBody = () => {
    // ── Recalls mode ──
    if (recalls) {
      if (!hasQuery) {
        return (
          <ScrollView
            style={styles.body}
            contentContainerStyle={[styles.content, bottomPad]}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
          >
            <SectionLabel>Serious recalls (Class I)</SectionLabel>
            <View style={styles.reports}>
              {teaserReports.map((report) => (
                <DiscoverBrandReportRow
                  key={report.id}
                  report={report}
                  locked={!hasPaidAccess}
                  onPress={() => openReport(report)}
                />
              ))}
            </View>
            <Text style={styles.hint}>Type a brand or product to search active FDA food recalls.</Text>
          </ScrollView>
        );
      }
      if (brandReportsLoading) {
        return (
          <View style={[styles.body, styles.content]}>
            <Shimmer width={rs(120)} height={rs(12)} />
            {Array.from({ length: 4 }).map((_, i) => (
              <Shimmer key={i} width="100%" height={rs(76)} borderRadius={rs(16)} />
            ))}
          </View>
        );
      }
      if (brandReportResults.length === 0) {
        return (
          <View style={[styles.body, styles.content]}>
            <SearchMessageCard
              icon="shield-checkmark-outline"
              title="No active recalls found"
              body={`No ongoing FDA food recalls match “${trimmed}”.`}
            />
          </View>
        );
      }
      return (
        <FlatList
          style={styles.body}
          contentContainerStyle={[styles.listContent, bottomPad]}
          data={brandReportResults}
          keyExtractor={(item) => item.id + item.recallNumber}
          keyboardDismissMode="on-drag"
          ListHeaderComponentStyle={styles.reportsHead}
          ListHeaderComponent={
            <SectionLabel>
              {brandReportResults.length === 1 ? "1 recall" : `${brandReportResults.length} recalls`}
            </SectionLabel>
          }
          renderItem={({ item }) => (
            <DiscoverBrandReportRow report={item} locked={!hasPaidAccess} onPress={() => openReport(item)} />
          )}
          ItemSeparatorComponent={ReportGap}
        />
      );
    }

    // ── Empty query ──
    if (!hasQuery) {
      return (
        <ScrollView
          style={styles.body}
          contentContainerStyle={[styles.content, styles.sections, bottomPad]}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {recentSearches.length > 0 ? (
            <View style={styles.section}>
              <SectionLabel
                action={
                  <Pressable
                    onPress={() => void clearRecentSearches().then(() => setRecentSearches([]))}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Clear recent searches"
                  >
                    <Text style={styles.labelAction}>Clear</Text>
                  </Pressable>
                }
              >
                Recent
              </SectionLabel>
              <View style={styles.recentWrap}>
                {recentSearches.map((term) => (
                  <View key={term} style={styles.recentChip}>
                    <Pressable
                      style={styles.recentMain}
                      onPress={() => runSearch(term)}
                      accessibilityRole="button"
                      accessibilityLabel={`Search ${term}`}
                    >
                      <Ionicons name="time-outline" size={rs(14)} color={ShelfColors.secondary} />
                      <Text style={styles.recentText} numberOfLines={1}>
                        {term}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        void removeRecentSearch(term).then(() => getRecentSearches().then(setRecentSearches))
                      }
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${term}`}
                    >
                      <Ionicons name="close" size={rs(14)} color={ShelfColors.secondary} />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {recentSearches.length === 0 ? (
            <View style={styles.emptyHint}>
              <View style={styles.emptyIcon}>
                <Ionicons name="search" size={rs(22)} color={ShelfColors.primary} />
              </View>
              <Text style={styles.emptyTitle}>Search any product</Text>
              <Text style={styles.emptyBody}>Type a product or brand to see it, then tap for its score.</Text>
            </View>
          ) : null}
        </ScrollView>
      );
    }

    // ── Products ──
    const didYouMeanRow = didYouMean ? (
      <Pressable
        style={({ pressed }) => [styles.didYouMean, pressed && styles.pressed]}
        onPress={() => {
          track("search_did_you_mean_tapped", { query: trimmed.toLowerCase(), suggestion: didYouMean });
          setInputValue(didYouMean);
          setDebouncedQuery(didYouMean);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Did you mean ${didYouMean}?`}
      >
        <Ionicons name="sparkles-outline" size={rs(15)} color={ShelfColors.primary} />
        <Text style={styles.didYouMeanText}>
          Did you mean <Text style={styles.didYouMeanTerm}>{didYouMean}</Text>?
        </Text>
      </Pressable>
    ) : null;

    if (isLoading && allRows.length === 0) {
      return (
        <View style={[styles.body, styles.content]}>
          <SearchResultsSkeleton />
        </View>
      );
    }
    if (error && allRows.length === 0) {
      return (
        <View style={[styles.body, styles.content]}>
          <SearchMessageCard
            icon="cloud-offline-outline"
            title="Search didn't load"
            body="Check your connection and try again."
            action="Try again"
            onAction={() => void refetch()}
          />
        </View>
      );
    }
    if (results.length === 0 && rows.mine.length === 0 && !isUpdating) {
      return (
        <View style={[styles.body, styles.content]}>
          {didYouMeanRow}
          {!didYouMean ? (
            <SearchMessageCard icon="search-outline" title="No products found" body={`Nothing matches “${trimmed}” yet.`} />
          ) : null}
        </View>
      );
    }

    const filterNames = SEARCH_FILTERS.filter((f) => filters.has(f.id))
      .map((f) => f.label.toLowerCase())
      .join(", ");
    const renderRow = (item: Row, index: number) => {
      const photo = photoFor(item.barcode);
      return (
        <SearchResultRow
          key={item.barcode}
          product={item.product}
          photoUrl={photo.url}
          photoReady={photo.ready}
          index={index}
          onPress={() => openProduct(item.barcode, { ...item.product, imageUrl: photo.url ?? item.product.imageUrl })}
        />
      );
    };
    return (
      <FlatList
        style={styles.body}
        contentContainerStyle={[styles.listContent, bottomPad]}
        data={rows.found}
        keyExtractor={(item) => item.barcode}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={10}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={styles.resultsHead}>
            {isBarcode ? (
              <View style={styles.exactPill}>
                <Ionicons name="barcode-outline" size={rs(13)} color={ShelfColors.primary} />
                <Text style={styles.exactText}>Exact match</Text>
              </View>
            ) : null}
            {didYouMeanRow}
            {rows.mine.length > 0 ? (
              <View style={styles.mineBlock}>
                <SectionLabel>Your products</SectionLabel>
                <View>{rows.mine.map((r, i) => renderRow(r, i))}</View>
              </View>
            ) : null}
            {rows.mine.length > 0 && (rows.found.length > 0 || isLoading || isUpdating) ? (
              <SectionLabel>More results</SectionLabel>
            ) : null}
            {rows.found.length === 0 && (isLoading || isUpdating) ? <SearchResultsSkeleton rows={4} /> : null}
          </View>
        }
        renderItem={({ item, index }) => renderRow(item, index + rows.mine.length)}
        ListEmptyComponent={
          allRows.length === 0 && results.length > 0 ? (
            <SearchMessageCard
              icon="options-outline"
              title="No matches with these filters"
              body={`None of the ${results.length} results are confirmed ${filterNames} by their ingredient list.`}
              action="Clear filters"
              onAction={() => setFilters(new Set())}
            />
          ) : null
        }
        ListFooterComponent={
          isFetchingNextPage ? (
            <ActivityIndicator size="small" color={ShelfColors.primary} style={styles.footerSpinner} />
          ) : null
        }
      />
    );
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <View style={[styles.header, { paddingTop: insets.top + rs(8) }]}>
        <View style={styles.searchRow}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="chevron-back" size={rs(20)} color={ShelfColors.text} />
          </Pressable>
          <View style={styles.field}>
            <Ionicons
              name={recalls ? "shield-checkmark-outline" : "search"}
              size={rs(18)}
              color={ShelfColors.primary}
            />
            <TextInput
              ref={inputRef}
              style={styles.input}
              value={inputValue}
              onChangeText={setInputValue}
              onSubmitEditing={() => rememberSearch(inputValue)}
              placeholder={recalls ? "Search a brand for recalls" : "Try “granola no added sugar”"}
              placeholderTextColor="#8A9A8D"
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="never"
              accessibilityLabel={recalls ? "Search recalls" : "Search products and brands"}
            />
            {inputValue.length > 0 ? (
              <Pressable
                onPress={clearQuery}
                style={styles.clear}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close" size={rs(14)} color={ShelfColors.text} />
              </Pressable>
            ) : null}
          </View>
        </View>
        <SearchFilterChips
          active={filters}
          onToggle={toggleFilter}
          recalls={recalls}
          onToggleRecalls={() => setRecalls((r) => !r)}
        />
      </View>
      {renderBody()}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  pressed: { opacity: 0.6 },
  header: { paddingHorizontal: rs(20), paddingBottom: rs(14), gap: rs(14), backgroundColor: BG },
  searchRow: { flexDirection: "row", alignItems: "center", gap: rs(10) },
  back: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    backgroundColor: "#FFFFFF",
    shadowColor: "#1F2A22",
    shadowOpacity: 0.07,
    shadowRadius: rs(12),
    shadowOffset: { width: 0, height: rs(3) },
    elevation: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  field: {
    flex: 1,
    height: rs(50),
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    paddingLeft: rs(16),
    paddingRight: rs(11),
    borderRadius: rs(25),
    backgroundColor: "#FFFFFF",
    shadowColor: "#1F2A22",
    shadowOpacity: 0.07,
    shadowRadius: rs(12),
    shadowOffset: { width: 0, height: rs(3) },
    elevation: 2,
  },
  input: {
    flex: 1,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: ShelfColors.text,
    paddingVertical: 0,
  },
  clear: {
    width: rs(28),
    height: rs(28),
    borderRadius: rs(14),
    backgroundColor: ShelfColors.divider,
    alignItems: "center",
    justifyContent: "center",
  },

  body: { flex: 1 },
  content: { paddingHorizontal: rs(20), paddingTop: rs(6), gap: rs(12) },
  // FlatList cells are siblings, so no `gap` here — it would split the results card.
  listContent: { paddingHorizontal: rs(20), paddingTop: rs(6) },
  reportsHead: { marginBottom: rs(12) },
  reportGap: { height: rs(8) },
  sections: { gap: rs(26) },
  section: { gap: rs(12) },
  labelAction: { fontFamily: Fonts.cardTitle, fontSize: rf(13), color: ShelfColors.primary },

  recentWrap: { flexDirection: "row", flexWrap: "wrap", gap: rs(8) },
  recentChip: {
    height: rs(36),
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    paddingHorizontal: rs(12),
    borderRadius: rp(999),
    borderWidth: 1,
    borderColor: ShelfColors.border,
    backgroundColor: "#FFFFFF",
  },
  recentMain: { flexDirection: "row", alignItems: "center", gap: rs(6), flexShrink: 1 },
  recentText: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ShelfColors.text, flexShrink: 1 },

  emptyHint: { alignItems: "center", paddingTop: rs(48), paddingHorizontal: rs(24), gap: rs(10) },
  emptyIcon: {
    width: rs(56),
    height: rs(56),
    borderRadius: rs(28),
    backgroundColor: ShelfColors.goodBg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: rs(4),
  },
  emptyTitle: { fontFamily: Fonts.pageTitle, fontSize: rf(18), color: ShelfColors.text, textAlign: "center" },
  emptyBody: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    lineHeight: rf(20),
    color: ShelfColors.secondary,
    textAlign: "center",
  },

  reports: { gap: rs(8) },
  hint: { fontFamily: Fonts.body, fontSize: rf(12), color: ShelfColors.secondary, textAlign: "center" },

  didYouMean: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    paddingVertical: rs(10),
    paddingHorizontal: rs(14),
    borderRadius: rs(14),
    backgroundColor: "#FFFFFF",
    marginBottom: rs(10),
  },
  didYouMeanText: { fontFamily: Fonts.body, fontSize: rf(14), color: ShelfColors.text },
  didYouMeanTerm: { fontFamily: Fonts.cardTitle, color: ShelfColors.primary },
  mineBlock: { gap: rs(12) },
  resultsHead: { gap: rs(12), marginBottom: rs(12) },
  exactPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(5),
    alignSelf: "flex-start",
    backgroundColor: ShelfColors.goodBg,
    paddingHorizontal: rs(10),
    paddingVertical: rs(4),
    borderRadius: rp(999),
  },
  exactText: { fontFamily: Fonts.cardTitle, fontSize: rf(12), color: ShelfColors.primary },
  footerSpinner: { paddingVertical: rs(20) },
});
